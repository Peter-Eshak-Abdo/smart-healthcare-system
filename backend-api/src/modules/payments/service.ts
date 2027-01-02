import type {
  CashUpResponse,
  GatewayChannel,
  PayeeType,
  PaymentDto,
  PaymentMethod,
  PaymentSubjectType,
  ReceiptDto,
} from '@smarthealth/contracts';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import type { AppDeps } from '../../app-deps.js';
import { fresh } from '../../firebase/cached-firestore.js';
import { enqueueOutboxNotification, requireDb } from '../../firebase/firestore-helpers.js';
import {
  COLLECTIONS,
  type AppointmentDoc,
  type ClinicSettingsDoc,
  type PractitionerDoc,
  type QueueEntryDoc,
  type StaffMemberDoc,
} from '../../firebase/firestore-types.js';
import type { AuthLocals } from '../../security/auth-context.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { addDays, cairoDate } from '../../shared/cairo-time.js';
import { AppError } from '../../shared/errors.js';
import * as engine from './engine.js';
import {
  isSettled,
  keptPt,
  remainingPt,
  toEgp,
  type Actor,
  type BreakdownLine,
  type Change,
  type PaymentDoc,
} from './engine.js';
import { createProvider, type PaymentProvider, type WebhookEvent } from './gateway.js';

export interface LedgerDoc {
  id: string;
  payment_id: string;
  payer_id: string | null;
  payee_key: string;
  day: string;
  seq: number;
  at: string;
  type: engine.LedgerType;
  actor_id: string | null;
  actor_role: string;
  from_status: PaymentDoc['status'] | null;
  to_status: PaymentDoc['status'];
  amount_pt: number;
  kind: engine.MoneyKind | null;
  method: PaymentMethod;
  reference: string | null;
  receipt_url: string | null;
  reason: string | null;
  idempotency_key: string | null;
  prev_hash: string;
  hash: string;
}
export interface CreditDoc {
  id: string;
  patient_id: string;
  payee_type: PayeeType;
  payee_id: string;
  payee_name: string;
  balance_pt: number;
  updated_at: string;
}
interface PaymentConfigDoc {
  instapay_available: boolean;
  note: string | null;
  changed_at: string;
}

/** What is being paid for, always read from the database and never taken from the request. */
export interface Subject {
  type: PaymentSubjectType;
  id: string;
  payer_id: string | null;
  payer_name: string;
  payee_type: PayeeType;
  payee_id: string;
  payee_name: string;
  due_pt: number;
  breakdown: BreakdownLine[];
  payment_id: string | null;
  cancelled: boolean;
  starts_at: string | null;
}
export interface PayeeAccount {
  ipa: string | null;
  phone: string | null;
  link: string | null;
}

const SUBJECT_COLLECTION: Record<PaymentSubjectType, string> = {
  appointment: COLLECTIONS.appointments,
  walk_in: COLLECTIONS.queueEntries,
  pharmacy_order: COLLECTIONS.pharmacyOrders,
};
const VISIT_LABEL = {
  new: { ar: 'كشف', en: 'Consultation' },
  follow_up: { ar: 'استشارة', en: 'Follow-up visit' },
  rep: { ar: 'زيارة مندوب', en: 'Representative visit' },
};
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const GENESIS_HASH = '0'.repeat(64);
const KEYS_KEPT = 30;
const SNAPSHOT_SECONDS = 90 * 86_400;
export const SYSTEM: Actor = { id: null, role: 'system' };
export const actorOf = (auth: Pick<AuthLocals, 'userId' | 'role'>): Actor => ({ id: auth.userId, role: auth.role });
export const payeeKey = (type: PayeeType, id: string): string => `${type}:${id}`;
const isQuotaError = (err: unknown): boolean => (err as { code?: unknown } | null)?.code === 8;

export function newReference(): string {
  let out = 'SH-PAY-';
  for (let i = 0; i < 6; i += 1) out += CROCKFORD[randomInt(0, CROCKFORD.length)];
  return out;
}
export const referenceKey = (reference: string): string => createHash('sha256').update(`ref:${reference}`).digest('hex');

export function ledgerHash(prev: string, d: Omit<LedgerDoc, 'hash' | 'prev_hash'>): string {
  const { payment_id, seq, at, type, actor_id, actor_role, from_status, to_status, amount_pt, kind, reference, reason } = d;
  return createHash('sha256')
    .update(JSON.stringify([prev, payment_id, seq, at, type, actor_id, actor_role, from_status, to_status, amount_pt, kind, reference, reason]))
    .digest('hex');
}

/** The clinic or pharmacy whose money this person may handle. */
export function deskOf(auth: AuthLocals): { type: PayeeType; id: string } {
  if (auth.role === 'doctor') return { type: 'doctor', id: auth.userId };
  if (auth.role === 'secretary' && auth.employerId) return { type: 'doctor', id: auth.employerId };
  const pharmacy = auth.employerId ?? auth.facilityIds[0];
  if (!pharmacy) throw new AppError('RBAC_FORBIDDEN', { detail: 'no_desk' });
  return { type: 'pharmacy', id: pharmacy };
}

export type PaymentService = ReturnType<typeof createPaymentService>;
const services = new WeakMap<object, PaymentService>();
/** One service for each server, shared by the modules. */
export function paymentService(deps: AppDeps): PaymentService {
  const known = services.get(deps);
  if (known) return known;
  const made = createPaymentService(deps);
  services.set(deps, made);
  return made;
}

export function createPaymentService(deps: AppDeps, provider: PaymentProvider | null = createProvider(deps)) {
  const db = (): Firestore => requireDb(deps);
  const payments = () => db().collection(COLLECTIONS.payments);
  /** Receipts that were answered from the saved copy while the database had no reads left. */
  const resync = new Set<string>();
  const listeners: Array<(p: PaymentDoc) => Promise<void>> = [];

  const ipaAad = (paymentId: string) => aad('payments', 'ipa_enc', paymentId);

  async function savedRefundIpa(p: Pick<PaymentDoc, 'id' | 'payer_id'>): Promise<string | null> {
    if (!p.payer_id) return null;
    const doc = (await db().collection(COLLECTIONS.userProfiles).doc(p.payer_id).get()).data() as { refund_ipa_enc?: string | null } | undefined;
    if (!doc?.refund_ipa_enc) return null;
    const ipa = deps.fieldCipher.decrypt(doc.refund_ipa_enc, aad('user_profiles', 'refund_ipa_enc', p.payer_id));
    return deps.fieldCipher.encrypt(ipa, ipaAad(p.id));
  }

  function toSubject(type: PaymentSubjectType, id: string, raw: unknown): Subject {
    if (!raw) throw new AppError('RESOURCE_NOT_FOUND');
    if (type === 'pharmacy_order') {
      const o = raw as {
        patient_id: string; patient_name: string; pharmacy_id: string; pharmacy_name: string; subtotal_pt: number; delivery_fee_pt: number; status: string; payment_id: string | null;
      };
      return {
        type, id, payer_id: o.patient_id, payer_name: o.patient_name, payee_type: 'pharmacy', payee_id: o.pharmacy_id, payee_name: o.pharmacy_name,
        due_pt: o.subtotal_pt + o.delivery_fee_pt,
        breakdown: [
          { label: { ar: 'الأدوية', en: 'Medicines' }, amount_pt: o.subtotal_pt },
          ...(o.delivery_fee_pt > 0 ? [{ label: { ar: 'التوصيل', en: 'Delivery' }, amount_pt: o.delivery_fee_pt }] : []),
        ],
        payment_id: o.payment_id, cancelled: o.status === 'cancelled' || o.status === 'cod_refused', starts_at: null,
      };
    }
    if (type === 'walk_in') {
      const e = raw as QueueEntryDoc;
      return {
        type, id, payer_id: null, payer_name: deps.fieldCipher.decrypt(e.name_enc, aad('queue_entries', 'name_enc', id)), payee_type: 'doctor', payee_id: e.doctor_id, payee_name: '',
        due_pt: engine.toPt(e.fee_egp), breakdown: [{ label: VISIT_LABEL[e.kind], amount_pt: engine.toPt(e.fee_egp) }],
        payment_id: e.payment_id, cancelled: e.status === 'cancelled' || e.status === 'no_show', starts_at: e.starts_at,
      };
    }
    const a = raw as AppointmentDoc;
    return {
      type, id, payer_id: a.patient_id, payer_name: a.patient_name, payee_type: 'doctor', payee_id: a.doctor_id, payee_name: a.doctor_name,
      due_pt: engine.toPt(a.fee_egp), breakdown: [{ label: VISIT_LABEL[a.visit_type ?? 'new'], amount_pt: engine.toPt(a.fee_egp) }],
      payment_id: a.payment_id ?? null, cancelled: a.status === 'cancelled' || a.status === 'no_show', starts_at: a.starts_at,
    };
  }
  const subjectRef = (type: PaymentSubjectType, id: string) => db().collection(SUBJECT_COLLECTION[type]).doc(id);
  async function loadSubject(type: PaymentSubjectType, id: string, tx?: Transaction): Promise<Subject> {
    const snap = tx ? await tx.get(subjectRef(type, id)) : await subjectRef(type, id).get();
    return toSubject(type, id, snap.data());
  }

  async function payeeAccount(type: PayeeType, id: string): Promise<PayeeAccount> {
    const name = type === 'doctor' ? COLLECTIONS.clinicSettings : COLLECTIONS.pharmacySettings;
    const s = (await db().collection(name).doc(id).get()).data() as Partial<ClinicSettingsDoc> | undefined;
    return { ipa: s?.instapay_ipa ?? null, phone: s?.instapay_phone ?? null, link: s?.instapay_link ?? null };
  }

  async function config(): Promise<PaymentConfigDoc> {
    const snap = await db().collection(COLLECTIONS.paymentConfig).doc('instapay').get();
    return (snap.data() as PaymentConfigDoc | undefined) ?? { instapay_available: true, note: null, changed_at: '' };
  }

  /** Writes the payment, its ledger lines, the credit and the copy of the status on the visit or order. Writes only. */
  function saveTx(tx: Transaction, before: PaymentDoc | null, change: Change, actor: Actor, key: string | null): PaymentDoc {
    if (change.lines.length === 0 && before && change.payment === before) return before;
    const p: PaymentDoc = { ...change.payment };
    const at = p.updated_at;
    for (const line of change.lines) {
      const seq = p.ledger_seq + 1;
      const prev = p.ledger_hash || GENESIS_HASH;
      const { kind, ...rest } = line;
      const doc: Omit<LedgerDoc, 'hash' | 'prev_hash'> = {
        ...rest,
        kind,
        id: `${p.id}-${String(seq).padStart(4, '0')}`,
        payment_id: p.id,
        payer_id: p.payer_id,
        payee_key: payeeKey(p.payee_type, p.payee_id),
        day: cairoDate(new Date(at)),
        seq,
        at,
        actor_id: actor.id,
        actor_role: actor.role,
        method: p.method,
        idempotency_key: key,
      };
      const hash = ledgerHash(prev, doc);
      // `create` fails when the line exists, so a line can never be written over.
      tx.create(db().collection(COLLECTIONS.paymentLedger).doc(doc.id), { ...doc, prev_hash: prev, hash });
      p.ledger_seq = seq;
      p.ledger_hash = hash;
      if ((line.type === 'CREDIT_GIVEN' || line.type === 'CREDIT_USED') && p.payer_id) {
        const id = `${p.payer_id}_${p.payee_type}_${p.payee_id}`;
        tx.set(
          db().collection(COLLECTIONS.paymentCredits).doc(id),
          { id, patient_id: p.payer_id, payee_type: p.payee_type, payee_id: p.payee_id, payee_name: p.payee_name, balance_pt: FieldValue.increment(-line.amount_pt), updated_at: at },
          { merge: true },
        );
      }
    }
    if (key) p.applied_keys = [...p.applied_keys, key].slice(-KEYS_KEPT);
    tx.set(payments().doc(p.id), p);
    tx.update(subjectRef(p.subject_type, p.subject_id), { payment_id: p.id, payment_status: p.status });
    return p;
  }

  /** The one way to change a payment: read it, apply a rule, save both the payment and its ledger lines. */
  async function apply(
    id: string,
    input: { key: string | null; actor: Actor; expectedVersion?: number | undefined; check?: (p: PaymentDoc) => void },
    rule: (p: PaymentDoc, now: Date, subject: Subject) => Change,
    extra?: { before?: (tx: Transaction, p: PaymentDoc) => Promise<() => void> },
  ): Promise<PaymentDoc> {
    const saved = await db().runTransaction(async (tx) => {
      const snap = await tx.get(payments().doc(id));
      const p = snap.data() as PaymentDoc | undefined;
      if (!p) throw new AppError('RESOURCE_NOT_FOUND');
      input.check?.(p);
      if (input.key && p.applied_keys.includes(input.key)) return { p, before: p };
      if (input.expectedVersion !== undefined && input.expectedVersion !== p.version) throw new AppError('CONFLICT_VERSION');
      const subject = await loadSubject(p.subject_type, p.subject_id, tx);
      const write = await extra?.before?.(tx, p);
      const change = rule(p, new Date(), subject);
      write?.();
      return { p: saveTx(tx, p, change, input.actor, input.key), before: p };
    });
    return afterChange(saved.before, saved.p);
  }

  /** Receipt copy, refund through the payment company and messages. The payment itself is already saved. */
  async function afterChange(before: PaymentDoc | null, p: PaymentDoc): Promise<PaymentDoc> {
    let now = p;
    const open = p.refunds.find((r) => r.status === 'pending' && r.destination === 'gateway');
    if (open && provider) {
      const paid = p.transfers.find((t) => t.kind === 'gateway' && t.status === 'accepted');
      const answer = await provider.refund({ provider_ref: p.gateway?.provider_ref ?? p.id, transaction_ref: paid?.reference ?? null, amount_pt: open.amount_pt });
      if (answer.ok) {
        now = await apply(p.id, { key: `refund:${open.id}`, actor: SYSTEM }, (x, at) => engine.completeRefund(x, { refund_id: open.id, reference: answer.reference }, at));
        return now;
      }
    }
    if (now.receipt_no) await saveSnapshot(now).catch(() => undefined);
    if (before?.status !== now.status) for (const tell of listeners) await tell(now).catch(() => undefined);
    if (before?.status !== now.status) await announce(now).catch((err: unknown) => deps.logger.warn({ err: err instanceof Error ? err.message : 'unknown' }, 'payment notification failed'));
    return now;
  }

  async function deskPeople(type: PayeeType, id: string): Promise<string[]> {
    const staff = await db().collection(COLLECTIONS.staffMembers).where('employer_id', '==', id).get();
    const people = staff.docs
      .map((d) => d.data() as StaffMemberDoc)
      .filter((s) => s.active && s.permissions.some((x) => x === 'payments' || x === 'cash'))
      .map((s) => s.id);
    if (type === 'doctor') return [id, ...people].slice(0, 6);
    const licensed = await db().collection(COLLECTIONS.practitioners).where('facility_ids', 'array-contains', id).limit(5).get();
    return [...licensed.docs.map((d) => (d.data() as PractitionerDoc).id), ...people].slice(0, 6);
  }

  async function announce(p: PaymentDoc): Promise<void> {
    const toPayer: Partial<Record<PaymentDoc['status'], string>> = {
      CONFIRMED: 'payment_confirmed',
      PARTIALLY_PAID: 'payment_partial',
      FAILED: 'payment_failed',
      EXPIRED: 'payment_expired',
      REFUND_PENDING: 'refund_started',
      REFUNDED: 'refund_done',
      PARTIALLY_REFUNDED: 'refund_done',
    };
    const toDesk: Partial<Record<PaymentDoc['status'], string>> = {
      AWAITING_VERIFICATION: 'payment_to_verify',
      PENDING_RECONCILIATION: 'payment_to_verify',
      DISPUTED: 'payment_disputed',
    };
    const payload = { payment_id: p.id };
    const messages = [];
    const payer = toPayer[p.status];
    if (payer && p.payer_id) messages.push({ user_id: p.payer_id, channel: 'push' as const, template: payer, payload });
    const desk = toDesk[p.status];
    if (desk) {
      const template = p.payee_type === 'pharmacy' ? `${desk}_pharmacy` : desk;
      for (const user_id of await deskPeople(p.payee_type, p.payee_id)) messages.push({ user_id, channel: 'push' as const, template, payload });
    }
    if (messages.length > 0) await enqueueOutboxNotification(db(), ...messages);
  }

  async function checkout(p: { id: string; reference: string; amount_pt: number; channel: GatewayChannel | null }): Promise<PaymentDoc['gateway']> {
    const channel = p.channel ?? 'card';
    if (!provider || !provider.channels.includes(channel)) throw new AppError('PAY_METHOD_UNAVAILABLE', { detail: 'gateway_off' });
    try {
      const c = await provider.createCheckout({ payment_id: p.id, reference: p.reference, amount_pt: p.amount_pt, channel, return_url: `${deps.env.PORTAL_URL.replace(/\/+$/, '')}/payment/callback?pid=${p.id}` });
      await db().collection(COLLECTIONS.paymentKeys).doc(`gw_${c.provider_ref}`).set({ payment_id: p.id, at: new Date().toISOString() });
      return { provider: provider.id, is_test: provider.is_test, ...c, unresolved: false, polls: 0, outcome: null };
    } catch (err) {
      if (err instanceof AppError) throw err;
      deps.logger.warn({ err: err instanceof Error ? err.message : 'unknown' }, 'payment company did not answer');
      throw new AppError('PAY_METHOD_UNAVAILABLE', { detail: 'gateway_not_answering' });
    }
  }

  async function assertMethod(method: PaymentMethod, payee: { type: PayeeType; id: string }): Promise<void> {
    if (method !== 'INSTAPAY') return;
    if (!(await config()).instapay_available) throw new AppError('PAY_METHOD_UNAVAILABLE', { detail: 'instapay_outage' });
    if (!(await payeeAccount(payee.type, payee.id)).ipa) throw new AppError('PAY_METHOD_UNAVAILABLE', { detail: 'payee_has_no_ipa' });
  }

  /**
   * Starts a payment, or returns the one that exists. A visit or an order has one payment for its whole life, so a
   * second click, a second tab or a lost answer can never make a second one.
   */
  async function start(
    subject: { type: PaymentSubjectType; id: string },
    input: { method: PaymentMethod; channel: GatewayChannel | null; useCredit: boolean; actor: Actor; key: string | null; expected_pt?: number | undefined },
    allowed: (s: Subject) => boolean,
  ): Promise<PaymentDoc> {
    const first = await loadSubject(subject.type, subject.id);
    if (!allowed(first)) throw new AppError('RESOURCE_NOT_FOUND');
    if (first.cancelled) throw new AppError('PAY_STATE_INVALID', { detail: 'subject_cancelled' });
    if (input.expected_pt !== undefined && input.expected_pt !== first.due_pt) {
      throw new AppError('CONFLICT_VERSION', { detail: 'price_changed', extra: { amount_egp: toEgp(first.due_pt) } });
    }
    await assertMethod(input.method, { type: first.payee_type, id: first.payee_id });
    const id = randomUUID();
    const reference = newReference();
    const gateway = input.method === 'FALLBACK_GATEWAY' && !first.payment_id ? await checkout({ id, reference, amount_pt: first.due_pt, channel: input.channel }) : null;

    const out = await db().runTransaction(async (tx) => {
      const s = await loadSubject(subject.type, subject.id, tx);
      if (s.payment_id) {
        const existing = (await tx.get(payments().doc(s.payment_id))).data() as PaymentDoc | undefined;
        if (existing) return { payment: existing, made: false };
      }
      const creditRef = db().collection(COLLECTIONS.paymentCredits).doc(`${s.payer_id}_${s.payee_type}_${s.payee_id}`);
      const credit = input.useCredit && s.payer_id ? (((await tx.get(creditRef)).data() as CreditDoc | undefined)?.balance_pt ?? 0) : 0;
      return { payment: createTx(tx, s, { ...input, id, reference, gateway, credit_pt: credit }), made: true };
    });
    if (out.made) return afterChange(null, out.payment);
    const p = out.payment;
    if (p.method === input.method && p.channel === input.channel) return p;
    return p.closed || remainingPt(p) === 0 || p.gateway?.unresolved ? p : switchTo(p.id, input);
  }

  /** For modules that make the visit or order in the same transaction. The credit must have been read before. */
  function createTx(
    tx: Transaction,
    s: Subject,
    input: { id: string; reference: string; method: PaymentMethod; channel: GatewayChannel | null; gateway: PaymentDoc['gateway']; credit_pt: number; actor: Actor; key: string | null },
  ): PaymentDoc {
    const now = new Date();
    let change = engine.create(
      {
        id: input.id, reference: input.reference, subject_type: s.type, subject_id: s.id, payer_id: s.payer_id, payer_name: s.payer_name, payee_type: s.payee_type,
        payee_id: s.payee_id, payee_name: s.payee_name, method: input.method, channel: input.channel, breakdown: s.breakdown, due_pt: s.due_pt, gateway: input.gateway,
      },
      now,
    );
    const credit = Math.min(Math.max(0, input.credit_pt), s.due_pt);
    if (credit > 0) {
      change = engine.andThen(change, (p) => engine.receive(p, { kind: 'credit', amount_pt: credit, reference: null, actor: input.actor }, now));
    }
    return saveTx(tx, null, change, input.actor, input.key);
  }

  async function switchTo(id: string, input: { method: PaymentMethod; channel: GatewayChannel | null; actor: Actor; key: string | null }): Promise<PaymentDoc> {
    const p = (await payments().doc(id).get()).data() as PaymentDoc | undefined;
    if (!p) throw new AppError('RESOURCE_NOT_FOUND');
    if (input.key && p.applied_keys.includes(input.key)) return p;
    await assertMethod(input.method, { type: p.payee_type, id: p.payee_id });
    if (p.gateway?.unresolved) throw new AppError('PAY_GATEWAY_UNRESOLVED');
    const gateway = input.method === 'FALLBACK_GATEWAY' ? await checkout({ id, reference: p.reference, amount_pt: remainingPt(p), channel: input.channel }) : null;
    return apply(id, input, (x, now) => engine.switchMethod(x, { method: input.method, channel: input.method === 'FALLBACK_GATEWAY' ? (input.channel ?? 'card') : null, gateway }, now));
  }

  /** Money that arrives for a visit or order that was cancelled in the meantime goes straight back. */
  const backIfCancelled = (change: Change, subject: Subject, ipa: string | null, now: Date): Change =>
    subject.cancelled && !change.payment.closed && change.payment.paid_pt > 0
      ? engine.andThen(change, (p) => engine.close(p, { share: 1, reason: 'paid_after_cancel', refund_ipa_enc: ipa }, now))
      : change;

  /** One message or answer of the payment company. The same message twice changes nothing. */
  async function gatewayEvent(e: WebhookEvent): Promise<{ duplicate: boolean; payment: PaymentDoc | null }> {
    const link = (await db().collection(COLLECTIONS.paymentKeys).doc(`gw_${e.provider_ref}`).get()).data() as { payment_id: string } | undefined;
    if (!link) return { duplicate: false, payment: null };
    const key = `event:${e.event_id}`;
    const current = (await fresh(db()).collection(COLLECTIONS.payments).doc(link.payment_id).get()).data() as PaymentDoc | undefined;
    if (!current) return { duplicate: false, payment: null };
    if (current.applied_keys.includes(key)) return { duplicate: true, payment: current };
    const ipa = await savedRefundIpa(current);
    const payment = await apply(current.id, { key, actor: { id: null, role: 'gateway' } }, (p, now, subject) =>
      e.status === 'paid'
        ? backIfCancelled(engine.receive(p, { kind: 'gateway', amount_pt: e.amount_pt, reference: e.transaction_ref, actor: SYSTEM }, now), subject, ipa, now)
        : engine.gatewayFailed(p, 'refused_by_provider', now),
    );
    return { duplicate: false, payment };
  }

  /** Asks the company what happened, before anybody may try again. */
  async function pollGateway(p: PaymentDoc): Promise<PaymentDoc> {
    if (p.status !== 'PROCESSING_GATEWAY' || !p.gateway || !provider) return p;
    const { state: answer, event: told } = await provider.status(p.gateway);
    if (answer === 'pending') return p;
    if (answer === 'unknown') {
      return apply(p.id, { key: null, actor: SYSTEM }, (x, now) => engine.gatewayUnclear(x, { polls: (x.gateway?.polls ?? 0) + 1 }, now));
    }
    // What the company told is the same event as its message, so the money counts once whichever comes first.
    const event: WebhookEvent = told ?? {
      event_id: `poll_${p.gateway.provider_ref}_${answer}`, provider_ref: p.gateway.provider_ref, status: answer, amount_pt: remainingPt(p),
      transaction_ref: p.gateway.is_test ? `TEST-${p.gateway.provider_ref.slice(4, 14).toUpperCase()}` : p.gateway.provider_ref,
    };
    return (await gatewayEvent(event)).payment ?? p;
  }

  /** The clock: payments whose time has run out. Also called for a payment that somebody is looking at. */
  async function tick(p: PaymentDoc): Promise<PaymentDoc> {
    if (p.open_until === null || p.open_until > new Date().toISOString()) return p;
    if (p.status === 'PROCESSING_GATEWAY' && p.gateway) {
      const polled = await pollGateway(p);
      if (polled.status !== 'PROCESSING_GATEWAY' || polled.gateway?.unresolved) return polled;
    }
    const after = await apply(p.id, { key: null, actor: SYSTEM }, (x, now) => engine.onTime(x, now) ?? { payment: x, lines: [] });
    if (after.status === 'EXPIRED' && after.subject_type === 'appointment') await releaseUnpaid(after);
    return after;
  }

  /** Only clinics that ask for payment in advance take the time back; elsewhere the patient can pay at the desk. */
  async function releaseUnpaid(p: PaymentDoc): Promise<void> {
    const s = (await db().collection(COLLECTIONS.clinicSettings).doc(p.payee_id).get()).data() as ClinicSettingsDoc | undefined;
    if (!s?.prepay_required) return;
    await db().runTransaction(async (tx) => {
      const ref = subjectRef('appointment', p.subject_id);
      const a = (await tx.get(ref)).data() as AppointmentDoc | undefined;
      if (a?.status === 'booked' && a.payment_status === 'EXPIRED') {
        tx.update(ref, { status: 'cancelled', cancelled_by: 'patient', updated_at: new Date().toISOString() });
      }
    });
  }

  async function sweep(limit = 40): Promise<number> {
    // The question is the same each time, so the cache answers it as long as no payment has changed.
    const open = await payments().where('open_until', '>', '').limit(500).get();
    const now = new Date().toISOString();
    const due = open.docs.filter((d) => (d.data() as PaymentDoc).open_until! <= now).slice(0, limit);
    for (const d of due) {
      await tick(d.data() as PaymentDoc).catch((err: unknown) => deps.logger.error({ err: err instanceof Error ? err.message : 'unknown', payment_id: d.id }, 'payment check failed'));
    }
    for (const id of [...resync]) {
      const p = (await payments().doc(id).get()).data() as PaymentDoc | undefined;
      if (p) await saveSnapshot(p);
      resync.delete(id);
    }
    return due.length;
  }

  // ── Answers ────────────────────────────────────────────────────────────────────────────────

  async function toDto(p: PaymentDoc): Promise<PaymentDto> {
    const account = p.method === 'INSTAPAY' ? await payeeAccount(p.payee_type, p.payee_id) : null;
    const now = new Date().toISOString();
    return {
      id: p.id, reference: p.reference, subject_type: p.subject_type, subject_id: p.subject_id, status: p.status, method: p.method, channel: p.channel,
      payer_name: p.payer_name,
      payee: { type: p.payee_type, id: p.payee_id, name: p.payee_name },
      breakdown: p.breakdown.map((b) => ({ label: b.label, amount_egp: toEgp(b.amount_pt) })),
      due_egp: toEgp(p.due_pt), paid_egp: toEgp(p.paid_pt), refunded_egp: toEgp(p.refunded_pt), remaining_egp: toEgp(remainingPt(p)),
      pay_to: account ? { ...account, name: p.payee_name } : null,
      gateway: p.gateway
        ? { provider: p.gateway.provider, is_test: p.gateway.is_test, fawry_code: p.gateway.fawry_code, checkout_url: p.gateway.checkout_url, unresolved: p.gateway.unresolved }
        : null,
      transfers: p.transfers.map((t) => ({
        id: t.id, kind: t.kind, status: t.status, reference: t.reference, claimed_egp: toEgp(t.claimed_pt), received_egp: t.received_pt === null ? null : toEgp(t.received_pt),
        has_image: t.has_image, late: t.late, submitted_at: t.submitted_at, decided_at: t.decided_at, reason: t.reason,
      })),
      refunds: p.refunds.map((r) => ({
        id: r.id, kind: r.kind, amount_egp: toEgp(r.amount_pt), destination: r.destination, ipa: r.ipa_enc ? deps.fieldCipher.decrypt(r.ipa_enc, ipaAad(p.id)) : null,
        status: r.status, reference: r.reference, reason: r.reason, requested_at: r.requested_at, done_at: r.done_at,
      })),
      dispute: p.dispute
        ? {
            id: p.dispute.id, category: p.dispute.category as never, reason: p.dispute.reason, opened_at: p.dispute.opened_at, status: p.dispute.status,
            resolution: p.dispute.resolution, resolved_at: p.dispute.resolved_at,
          }
        : null,
      expires_at: p.status === 'AWAITING_PROOF' || p.status === 'PROCESSING_GATEWAY' ? p.expires_at : null,
      dispute_until: p.dispute_until, receipt_no: p.receipt_no, is_test: p.is_test,
      claimed_by: p.claimed_by && p.claimed_by.until > now ? { id: p.claimed_by.id, name: p.claimed_by.name } : null,
      version: p.version, created_at: p.created_at, updated_at: p.updated_at,
    };
  }

  const receiptMac = (id: string): string => deps.fieldCipher.blindIndex(`receipt:${id}`, 'payment_receipt').toString('hex').slice(0, 24);
  function receiptOf(p: PaymentDoc): ReceiptDto {
    if (!p.receipt_no) throw new AppError('PAY_STATE_INVALID', { detail: 'no_receipt_yet' });
    const paid = p.transfers.filter((t) => t.status === 'accepted');
    return {
      receipt_no: p.receipt_no, payment_reference: p.reference, payment_id: p.id, status: p.status, issued_at: paid[0]?.decided_at ?? p.updated_at, payer_name: p.payer_name,
      payee_name: p.payee_name, payee_type: p.payee_type, lines: p.breakdown.map((b) => ({ label: b.label, amount_egp: toEgp(b.amount_pt) })), total_egp: toEgp(p.due_pt),
      paid_egp: toEgp(p.paid_pt), refunded_egp: toEgp(p.refunded_pt), method: p.method, channel: p.channel,
      transfer_references: paid.flatMap((t) => t.reference ?? []), is_test: p.is_test,
      verify_url: `${deps.env.PORTAL_URL}/receipt/${p.id}.${receiptMac(p.id)}`,
    };
  }
  const snapshotAad = (id: string) => aad('payments', 'receipt_snapshot', id);
  async function saveSnapshot(p: PaymentDoc): Promise<void> {
    if (!p.receipt_no) return;
    const text = JSON.stringify({ payer_id: p.payer_id, payee_id: p.payee_id, receipt: receiptOf(p) });
    await deps.redis.set(`receipt:${p.id}`, deps.fieldCipher.encrypt(text, snapshotAad(p.id)), 'EX', SNAPSHOT_SECONDS);
  }
  /** When the database has no reads left today, the last saved copy answers and a refresh is queued. */
  async function receipt(id: string, mayRead: (p: { payer_id: string | null; payee_id: string }) => boolean): Promise<{ receipt: ReceiptDto; from_snapshot: boolean }> {
    try {
      const p = (await payments().doc(id).get()).data() as PaymentDoc | undefined;
      if (!p || !mayRead(p)) throw new AppError('RESOURCE_NOT_FOUND');
      return { receipt: receiptOf(p), from_snapshot: false };
    } catch (err) {
      if (!isQuotaError(err)) throw err;
      const saved = await deps.redis.get(`receipt:${id}`);
      if (!saved) throw err;
      const copy = JSON.parse(deps.fieldCipher.decrypt(saved, snapshotAad(id))) as { payer_id: string | null; payee_id: string; receipt: ReceiptDto };
      if (!mayRead(copy)) throw new AppError('RESOURCE_NOT_FOUND', { cause: err });
      resync.add(id);
      return { receipt: copy.receipt, from_snapshot: true };
    }
  }

  async function cashUp(type: PayeeType | null, id: string, from: string, to: string): Promise<CashUpResponse> {
    const days: string[] = [];
    for (let d = from; d <= to && days.length < 92; d = addDays(d, 1)) days.push(d);
    const rows: LedgerDoc[] = [];
    // Firestore takes at most 30 values in one `in`.
    for (let i = 0; i < days.length; i += 30) {
      let q = db().collection(COLLECTIONS.paymentLedger).where('day', 'in', days.slice(i, i + 30));
      if (type) q = q.where('payee_key', '==', payeeKey(type, id));
      rows.push(...(await q.get()).docs.map((d) => d.data() as LedgerDoc));
    }
    return summarize(rows, from, to);
  }

  return {
    provider, apply, start, createTx, checkout, switchTo, gatewayEvent, pollGateway, tick, sweep, toDto, receipt, receiptOf, receiptMac, cashUp, loadSubject, subjectRef, payeeAccount, config,
    savedRefundIpa, assertMethod, afterChange, backIfCancelled, saveTx, ipaAad, toSubject, deskPeople,
    onChange: (tell: (p: PaymentDoc) => Promise<void>) => void listeners.push(tell),
    ref: (id: string) => payments().doc(id),
    query: () => payments(),
  };
}

export function summarize(rows: LedgerDoc[], from: string, to: string): CashUpResponse {
  const t = { cash: 0, instapay: 0, gateway: 0, credit: 0, refunds: 0, voids: 0 };
  const byDay = new Map<string, { cash: number; instapay: number; gateway: number }>();
  const byPerson = new Map<string, { role: string; cash: number; instapay: number; count: number }>();
  const paid = new Set<string>();
  for (const r of rows) {
    if (r.amount_pt === 0) continue;
    if (r.type === 'REFUND_PAID') t.refunds -= r.amount_pt;
    if (r.type === 'VOID') t.voids -= r.amount_pt;
    if (r.type === 'CREDIT_USED') t.credit += r.amount_pt;
    if (r.type !== 'PAYMENT_IN' && r.type !== 'VOID' && r.type !== 'ADJUSTMENT') continue;
    const kind = r.kind === 'instapay' || r.kind === 'gateway' ? r.kind : 'cash';
    t[kind] += r.amount_pt;
    const day = byDay.get(r.day) ?? { cash: 0, instapay: 0, gateway: 0 };
    day[kind] += r.amount_pt;
    byDay.set(r.day, day);
    paid.add(r.payment_id);
    if (r.actor_id) {
      const who = byPerson.get(r.actor_id) ?? { role: r.actor_role, cash: 0, instapay: 0, count: 0 };
      if (kind !== 'gateway') who[kind] += r.amount_pt;
      who.count += 1;
      byPerson.set(r.actor_id, who);
    }
  }
  return {
    from,
    to,
    totals: {
      cash_egp: toEgp(t.cash), instapay_egp: toEgp(t.instapay), gateway_egp: toEgp(t.gateway), credit_used_egp: toEgp(t.credit), refunds_egp: toEgp(t.refunds), voids_egp: toEgp(t.voids),
      net_egp: toEgp(t.cash + t.instapay + t.gateway - t.refunds), payments: paid.size,
    },
    by_day: [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([date, d]) => ({ date, cash_egp: toEgp(d.cash), instapay_egp: toEgp(d.instapay), gateway_egp: toEgp(d.gateway) })),
    by_person: [...byPerson].map(([id, w]) => ({ id, role: w.role, cash_egp: toEgp(w.cash), instapay_egp: toEgp(w.instapay), count: w.count })),
  };
}
export { isSettled, keptPt };
