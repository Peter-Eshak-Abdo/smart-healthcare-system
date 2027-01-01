import type { GatewayChannel, OrderDto, OrderStatus, PaymentMethod, PostalAddress, PrefillCartResponse, QuoteLine, QuoteResponse } from '@smarthealth/contracts';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import type { AppDeps } from '../../app-deps.js';
import { fresh } from '../../firebase/cached-firestore.js';
import { enqueueOutboxNotification, requireDb } from '../../firebase/firestore-helpers.js';
import {
  COLLECTIONS,
  type DispensationDoc,
  type OrderDoc,
  type OrderItemDoc,
  type PatientStandingDoc,
  type PharmacySettingsDoc,
  type PractitionerDoc,
  type PrescriptionDoc,
  type PrescriptionItemDoc,
  type StockDoc,
} from '../../firebase/firestore-types.js';
import { writeAuditLog } from '../../security/audit.js';
import type { AuthLocals } from '../../security/auth-context.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { addDays, cairoDate, cairoTime, weekdayOf } from '../../shared/cairo-time.js';
import { AppError } from '../../shared/errors.js';
import { scheduleDispensedItems } from '../medications/routes.js';
import * as engine from '../payments/engine.js';
import { isCovered, remainingPt, toEgp, toPt, type PaymentDoc } from '../payments/engine.js';
import { actorOf, newReference, paymentService, SYSTEM, type CreditDoc } from '../payments/service.js';
import { isSealIntact } from '../prescriptions/seal.js';
import { displayName, isInterchangeable, isOnMarket } from '../ref/medicines.js';
import { availableOf, drugOf, packsFor, priceOfStock, putBack, stockId, take, unitsPerPack } from './stock.js';

/** After this many refused deliveries a patient pays before the medicine leaves the pharmacy. */
export const COD_REFUSALS_ALLOWED = 3;
const MAX_ATTEMPTS = 3;
/** More packs of one medicine than this, without a prescription, are looked at by the pharmacist. */
const OTC_WITHOUT_QUESTION = 3;
const PICKUP_ETA_MINUTES = 30;

export interface CartItem {
  drug_id: string;
  quantity: number;
  prescription_item_id: string | null;
}
export interface Delivery {
  address: PostalAddress;
  phone: string;
  backup_phone: string | null;
  note: string;
}
export interface Cart {
  pharmacy_id: string;
  fulfilment: 'delivery' | 'pickup';
  district: string | null;
  items: CartItem[];
}
interface Known {
  settings: PharmacySettingsDoc;
  stock: Map<string, StockDoc>;
  rx: Map<string, { item: PrescriptionItemDoc; rx: PrescriptionDoc }>;
  /** Prescription lines that are already in another open order of this patient. */
  ordered: Set<string>;
  refusals: number;
}

const FLOW: Record<OrderStatus, OrderStatus[]> = {
  placed: ['pharmacist_verified', 'cancelled'],
  pharmacist_verified: ['preparing', 'ready_for_pickup', 'cancelled'],
  preparing: ['preparing', 'ready_for_pickup', 'out_for_delivery', 'cancelled'],
  ready_for_pickup: ['delivered', 'cancelled'],
  out_for_delivery: ['delivered', 'delivery_failed', 'cod_refused', 'cancelled'],
  delivery_failed: ['out_for_delivery', 'cancelled'],
  delivered: [],
  cod_refused: [],
  cancelled: [],
};
export const ENDED: ReadonlySet<OrderStatus> = new Set(['delivered', 'cod_refused', 'cancelled']);

export function isOpenAt(s: Pick<PharmacySettingsDoc, 'always_open' | 'hours'>, at: Date): boolean {
  if (s.always_open) return true;
  const day = weekdayOf(cairoDate(at));
  const time = cairoTime(at);
  return s.hours.some((h) => {
    if (h.start < h.end) return h.weekday === day && time >= h.start && time < h.end;
    // Open past midnight: the evening belongs to this day, the hours after midnight to the next one.
    return (h.weekday === day && time >= h.start) || ((h.weekday + 1) % 7 === day && time < h.end);
  });
}

/** The only place where an order gets its price. What the phone sent as a price is never read. */
export function quoteCart(cart: Cart, k: Known, now: Date): QuoteResponse {
  const today = cairoDate(now);
  const wanted = new Map<string, number>();
  const lines = cart.items.map((c): QuoteLine => {
    const d = drugOf(c.drug_id);
    const stock = k.stock.get(c.drug_id);
    const price = d ? priceOfStock(stock, d) : null;
    const source = c.prescription_item_id ? k.rx.get(c.prescription_item_id) : undefined;
    const left = source ? source.item.quantity_prescribed - source.item.quantity_dispensed : 0;
    const packs = source && d ? packsFor(d, left, source.item.quantity_unit, source.item.quantity_prescribed) : null;
    const already = wanted.get(c.drug_id) ?? 0;
    wanted.set(c.drug_id, already + c.quantity);

    let blocked: QuoteLine['blocked'] = null;
    if (!d || !stock || price === null || !isOnMarket(d)) blocked = 'not_sold_here';
    else if (c.prescription_item_id && (!source || !matches(source.item, c.drug_id))) blocked = 'rx_required';
    else if (source && (source.rx.status === 'cancelled' || source.item.status === 'cancelled')) blocked = 'rx_cancelled';
    else if (source && (source.rx.status === 'dispensed' || left <= 0)) blocked = 'rx_dispensed';
    else if (source && (source.rx.status === 'expired' || source.rx.expires_at <= now.toISOString())) blocked = 'rx_expired';
    else if (source && k.ordered.has(source.item.id)) blocked = 'rx_in_other_order';
    else if (!source && d.requiresPrescription) blocked = 'rx_required';
    else if (source && d.isControlled && c.quantity > packs!) blocked = 'controlled_over_limit';
    else if (availableOf(stock, today) < already + c.quantity) blocked = 'out_of_stock';

    return {
      drug_id: c.drug_id, prescription_item_id: c.prescription_item_id, rx_number: source?.rx.rx_number ?? null, name: d ? displayName(d.brandNameEn) : c.drug_id, name_ar: d ? displayName(d.brandNameAr) : c.drug_id,
      strength: d?.strength ?? '', pack_size: d?.packSize || null, quantity: c.quantity, prescribed_packs: packs, unit_price_egp: toEgp(price ?? 0), line_total_egp: toEgp((price ?? 0) * c.quantity),
      available: availableOf(stock, today), requires_prescription: d?.requiresPrescription ?? true, is_controlled: d?.isControlled ?? false,
      needs_approval: packs === null ? c.quantity > OTC_WITHOUT_QUESTION : c.quantity > packs, blocked,
    };
  });
  const area = cart.fulfilment === 'delivery' ? k.settings.areas.find((a) => a.district === cart.district) : undefined;
  const covered = cart.fulfilment === 'pickup' ? k.settings.pickup : k.settings.delivery && area !== undefined;
  const subtotal = lines.filter((l) => !l.blocked).reduce((n, l) => n + toPt(l.line_total_egp), 0);
  const fee = area && covered ? toPt(area.fee_egp) : 0;
  const problem = !k.settings.accepting_orders ? 'not_accepting' : !covered ? 'area_not_covered' : lines.some((l) => l.blocked) ? 'blocked_lines' : !isOpenAt(k.settings, now) ? 'pharmacy_closed' : null;
  return {
    pharmacy: { id: k.settings.id, name: k.settings.name }, lines, subtotal_egp: toEgp(subtotal), delivery_fee_egp: toEgp(fee), total_egp: toEgp(subtotal + fee),
    eta_minutes: cart.fulfilment === 'pickup' ? PICKUP_ETA_MINUTES : (area?.eta_minutes ?? null), can_order: problem === null, problem, cod_allowed: k.refusals < COD_REFUSALS_ALLOWED,
  };
}

/** The prescribed medicine itself, or the same ingredient, strength and form when the doctor allows a swap. */
function matches(item: PrescriptionItemDoc, drugId: string): boolean {
  if (item.drug_id === drugId) return true;
  const [a, b] = [drugOf(item.drug_id), drugOf(drugId)];
  return item.substitution_allowed && a !== undefined && b !== undefined && isInterchangeable(a, b);
}

export type OrderService = ReturnType<typeof createOrderService>;

export function createOrderService(deps: AppDeps, onEvent: (event: 'order.created' | 'order.status_changed', order: OrderDoc) => Promise<void> = async () => undefined) {
  const payments = paymentService(deps);
  const orders = (db: Firestore) => db.collection(COLLECTIONS.pharmacyOrders);
  const standingRef = (db: Firestore, patientId: string) => db.collection(COLLECTIONS.patientStanding).doc(patientId);
  const deliveryAad = (id: string) => aad('pharmacy_orders', 'delivery_enc', id);
  const noteAad = (id: string) => aad('pharmacy_orders', 'note_enc', id);

  /** Everything a price depends on. Inside a transaction the same rows are read again before anything is written. */
  async function know(db: Firestore, patientId: string, cart: Cart, tx?: Transaction, ignoreOrder?: string): Promise<Known> {
    const get = async <T>(name: string, id: string): Promise<T | undefined> => {
      const ref = db.collection(name).doc(id);
      return (tx ? await tx.get(ref) : await ref.get()).data() as T | undefined;
    };
    const settings = await get<PharmacySettingsDoc>(COLLECTIONS.pharmacySettings, cart.pharmacy_id);
    if (!settings) throw new AppError('RESOURCE_NOT_FOUND', { detail: 'pharmacy_not_found' });
    const standing = await get<PatientStandingDoc>(COLLECTIONS.patientStanding, patientId);
    const openQuery = orders(db).where('patient_id', '==', patientId).where('open', '==', true);
    const open = (tx ? await tx.get(openQuery) : await openQuery.get()).docs.map((d) => d.data() as OrderDoc).filter((o) => o.id !== ignoreOrder);
    const stock = new Map<string, StockDoc>();
    const rx: Known['rx'] = new Map();
    for (const id of new Set(cart.items.map((i) => i.drug_id))) {
      const s = await get<StockDoc>(COLLECTIONS.pharmacyStock, stockId(cart.pharmacy_id, id));
      if (s) stock.set(id, s);
    }
    const prescriptions = new Map<string, PrescriptionDoc | undefined>();
    for (const c of cart.items) {
      if (!c.prescription_item_id) continue;
      const item = await get<PrescriptionItemDoc>(COLLECTIONS.prescriptionItems, c.prescription_item_id);
      // Somebody else's prescription looks exactly like one that does not exist.
      if (!item || item.patient_id !== patientId) continue;
      if (!prescriptions.has(item.prescription_id)) prescriptions.set(item.prescription_id, await get<PrescriptionDoc>(COLLECTIONS.prescriptions, item.prescription_id));
      const p = prescriptions.get(item.prescription_id);
      if (p) rx.set(item.id, { item, rx: p });
    }
    return { settings, stock, rx, ordered: new Set(open.flatMap((o) => o.items.flatMap((i) => i.prescription_item_id ?? []))), refusals: standing?.cod_refusals ?? 0 };
  }

  function assertOrderable(q: QuoteResponse): void {
    if (q.can_order) return;
    const lines = q.lines.filter((l) => l.blocked);
    const out = lines.length > 0 && lines.every((l) => l.blocked === 'out_of_stock');
    throw new AppError(out ? 'ORDER_OUT_OF_STOCK' : 'ORDER_NOT_AVAILABLE', {
      detail: lines[0]?.blocked ?? q.problem ?? 'not_available',
      errors: q.lines.flatMap((l, i) => (l.blocked ? [{ path: `items[${i}]`, code: l.blocked, message: l.name }] : [])),
    });
  }

  const toItems = (q: QuoteResponse, k: Known): OrderItemDoc[] =>
    q.lines.map((l, i) => ({
      key: `${i}-${l.drug_id}`.slice(0, 80), drug_id: l.drug_id, prescription_id: l.prescription_item_id ? k.rx.get(l.prescription_item_id)!.rx.id : null, prescription_item_id: l.prescription_item_id, rx_number: l.rx_number,
      name: l.name, name_ar: l.name_ar, strength: l.strength, quantity: l.quantity, packed: null, taken: [], unit_price_pt: toPt(l.unit_price_egp), requires_prescription: l.requires_prescription,
      is_controlled: l.is_controlled, needs_approval: l.needs_approval, substitute: null,
    }));

  /** Changes how many packs are promised to orders, one document for each medicine. */
  function reserve(tx: Transaction, db: Firestore, stock: Map<string, StockDoc>, change: ReadonlyMap<string, number>, at: string): void {
    for (const [drug, n] of change) {
      const s = stock.get(drug);
      if (s && n !== 0) tx.update(db.collection(COLLECTIONS.pharmacyStock).doc(s.id), { reserved: Math.max(0, s.reserved + n), updated_at: at });
    }
  }
  const byDrug = (items: readonly { drug_id: string; quantity: number }[], sign: 1 | -1, into = new Map<string, number>()) => {
    for (const i of items) into.set(i.drug_id, (into.get(i.drug_id) ?? 0) + sign * i.quantity);
    return into;
  };

  async function quote(patientId: string, cart: Cart): Promise<QuoteResponse> {
    return quoteCart(cart, await know(requireDb(deps), patientId, cart), new Date());
  }

  async function prefill(patientId: string, pharmacyId: string | null): Promise<PrefillCartResponse> {
    const db = requireDb(deps);
    const [rxSnap, itemSnap, openSnap] = await Promise.all([
      db.collection(COLLECTIONS.prescriptions).where('patient_id', '==', patientId).get(),
      db.collection(COLLECTIONS.prescriptionItems).where('patient_id', '==', patientId).get(),
      orders(db).where('patient_id', '==', patientId).where('open', '==', true).get(),
    ]);
    const now = new Date().toISOString();
    const active = new Map(rxSnap.docs.map((d) => d.data() as PrescriptionDoc).filter((p) => ['pending', 'partially_dispensed'].includes(p.status) && p.expires_at > now).map((p) => [p.id, p]));
    const ordered = new Set(openSnap.docs.flatMap((d) => (d.data() as OrderDoc).items.flatMap((i) => i.prescription_item_id ?? [])));
    const rows = itemSnap.docs.map((d) => d.data() as PrescriptionItemDoc).filter((i) => active.has(i.prescription_id) && i.status !== 'cancelled' && i.quantity_dispensed < i.quantity_prescribed && !ordered.has(i.id));
    const items = await Promise.all(
      rows.map(async (i) => {
        const p = active.get(i.prescription_id)!;
        const d = drugOf(i.drug_id);
        const s = pharmacyId ? ((await db.collection(COLLECTIONS.pharmacyStock).doc(stockId(pharmacyId, i.drug_id)).get()).data() as StockDoc | undefined) : undefined;
        const left = Number((i.quantity_prescribed - i.quantity_dispensed).toFixed(2));
        const price = d ? priceOfStock(s, d) : null;
        return {
          prescription_item_id: i.id, prescription_id: p.id, rx_number: p.rx_number, doctor_name: p.prescriber_name, expires_at: p.expires_at, drug_id: i.drug_id, name: d ? displayName(d.brandNameEn) : i.drug_brand_name,
          name_ar: d ? displayName(d.brandNameAr) : i.drug_brand_name, strength: i.drug_strength, packs: d ? packsFor(d, left, i.quantity_unit, i.quantity_prescribed) : 1, remaining_units: left, unit: i.quantity_unit,
          is_controlled: i.drug_is_controlled, price_egp: price === null ? null : toEgp(price),
        };
      }),
    );
    return { items: items.sort((a, b) => a.expires_at.localeCompare(b.expires_at)) };
  }

  const orderNumber = () => `SH-ORD-${randomInt(100_000, 1_000_000)}`;
  /** The same request always gives the same id, so a repeated one finds the order that it made the first time. */
  function idFor(patientId: string, key: string): string {
    const h = createHash('sha256').update(`order:${patientId}:${key}`).digest('hex');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
  }

  async function place(
    auth: AuthLocals,
    input: Cart & { delivery: Delivery | null; method: PaymentMethod; channel: GatewayChannel | null; use_credit: boolean; expected_pt?: number | undefined; note: string },
    key: string | null,
  ): Promise<{ order: OrderDoc; payment: PaymentDoc }> {
    const db = requireDb(deps);
    const id = key ? idFor(auth.userId, key) : randomUUID();
    const before = (await orders(fresh(db)).doc(id).get()).data() as OrderDoc | undefined;
    if (before?.payment_id) return { order: before, payment: (await payments.ref(before.payment_id).get()).data() as PaymentDoc };
    if (input.fulfilment === 'delivery') {
      if (!input.delivery) throw new AppError('VALIDATION_FAILED', { detail: 'delivery_address_required' });
      // The fee follows the address that the courier gets, not the district that was chosen for the quote.
      input = { ...input, district: input.delivery.address.district };
    }
    await payments.assertMethod(input.method, { type: 'pharmacy', id: input.pharmacy_id });
    const paymentId = randomUUID();
    const reference = newReference();
    const early = quoteCart(input, await know(fresh(db), auth.userId, input), new Date());
    assertOrderable(early);
    const gateway = input.method === 'FALLBACK_GATEWAY' ? await payments.checkout({ id: paymentId, reference, amount_pt: toPt(early.total_egp), channel: input.channel }) : null;

    const out = await db.runTransaction(async (tx) => {
      const k = await know(db, auth.userId, input, tx);
      const now = new Date();
      const q = quoteCart(input, k, now);
      assertOrderable(q);
      if (input.expected_pt !== undefined && input.expected_pt !== toPt(q.total_egp)) {
        throw new AppError('CONFLICT_VERSION', { detail: 'price_changed', extra: { total_egp: q.total_egp } });
      }
      if (input.method === 'CASH' && !q.cod_allowed) throw new AppError('ORDER_COD_BLOCKED');
      const credit = input.use_credit
        ? (((await tx.get(db.collection(COLLECTIONS.paymentCredits).doc(`${auth.userId}_pharmacy_${input.pharmacy_id}`))).data() as CreditDoc | undefined)?.balance_pt ?? 0)
        : 0;
      const at = now.toISOString();
      const order: OrderDoc = {
        id, number: orderNumber(), patient_id: auth.userId, patient_name: auth.fullName, pharmacy_id: k.settings.id, pharmacy_name: k.settings.name, pharmacy_phone: k.settings.phone, status: 'placed', open: true,
        fulfilment: input.fulfilment, district: input.district, items: toItems(q, k), subtotal_pt: toPt(q.subtotal_egp), delivery_fee_pt: toPt(q.delivery_fee_egp), payment_id: null, payment_status: null,
        delivery_enc: input.delivery && input.fulfilment === 'delivery' ? deps.fieldCipher.encrypt(JSON.stringify(input.delivery), deliveryAad(id)) : null,
        note_enc: input.note ? deps.fieldCipher.encrypt(input.note, noteAad(id)) : null, courier: null, eta: q.eta_minutes === null ? null : new Date(now.getTime() + q.eta_minutes * 60_000).toISOString(),
        attempts: 0, next_attempt_at: null, timeline: [{ status: 'placed', at, by: 'patient', note: null }], signature_ok: null, partial_dispensed: false, dispensation_ids: [], version: 1, created_at: at, updated_at: at,
      };
      tx.create(orders(db).doc(id), order);
      reserve(tx, db, k.stock, byDrug(order.items, 1), at);
      // Written by every order of this patient, so two orders at the same moment cannot both take one prescription.
      tx.set(standingRef(db, auth.userId), { id: auth.userId, cod_refusals: k.refusals, updated_at: at } satisfies PatientStandingDoc);
      const payment = payments.createTx(tx, payments.toSubject('pharmacy_order', id, order), {
        id: paymentId, reference, method: input.method, channel: input.method === 'FALLBACK_GATEWAY' ? (input.channel ?? 'card') : null, gateway, credit_pt: credit, actor: actorOf(auth), key,
      });
      return { order: { ...order, payment_id: payment.id, payment_status: payment.status }, payment };
    });
    await payments.afterChange(null, out.payment);
    await writeAuditLog(db, auth, {
      action: 'PHARMACY_ORDER_PLACED', resourceType: 'pharmacy_order', resourceId: id, patientId: auth.userId, metadata: { pharmacy_id: input.pharmacy_id, items: out.order.items.length, method: input.method },
    });
    for (const user_id of await payments.deskPeople('pharmacy', input.pharmacy_id)) {
      await enqueueOutboxNotification(db, { user_id, channel: 'push', template: 'order_new', payload: { order_id: id } });
    }
    await onEvent('order.created', out.order);
    return out;
  }

  // ── Changes of an order ────────────────────────────────────────────────────────────────────

  interface Step {
    order: OrderDoc;
    payment: PaymentDoc | null;
    now: Date;
    at: string;
  }
  interface Result {
    order: OrderDoc;
    money?: engine.Change | null;
    write?: () => void;
  }

  /** One transaction for every step: read order, payment and whatever the step needs, then write everything together. */
  async function change(
    id: string,
    who: { auth: AuthLocals | null; by: string; check: (o: OrderDoc) => void; version?: number | undefined; key?: string | null },
    step: (tx: Transaction, s: Step, db: Firestore) => Promise<Result>,
  ): Promise<OrderDoc> {
    const db = requireDb(deps);
    const done = await db.runTransaction(async (tx) => {
      const order = (await tx.get(orders(db).doc(id))).data() as OrderDoc | undefined;
      if (!order) throw new AppError('RESOURCE_NOT_FOUND');
      who.check(order);
      if (who.version !== undefined && who.version !== order.version) throw new AppError('CONFLICT_VERSION', { detail: 'order_changed' });
      const payment = order.payment_id ? (((await tx.get(payments.ref(order.payment_id))).data() as PaymentDoc | undefined) ?? null) : null;
      const now = new Date();
      const r = await step(tx, { order, payment, now, at: now.toISOString() }, db);
      if (r.order === order) return { before: order, after: order, payBefore: payment, pay: payment };
      const after: OrderDoc = { ...r.order, open: !ENDED.has(r.order.status), version: order.version + 1, updated_at: now.toISOString() };
      tx.set(orders(db).doc(id), after);
      r.write?.();
      let pay = payment;
      if (payment && r.money) {
        pay = payments.saveTx(tx, payment, r.money, who.auth ? actorOf(who.auth) : SYSTEM, who.key ?? null);
        after.payment_status = pay.status;
      }
      return { before: order, after, payBefore: payment, pay };
    });
    if (done.pay && done.pay !== done.payBefore) await payments.afterChange(done.payBefore, done.pay);
    if (done.after !== done.before) {
      if (who.auth) {
        await writeAuditLog(db, who.auth, { action: 'PHARMACY_ORDER_CHANGED', resourceType: 'pharmacy_order', resourceId: id, patientId: done.after.patient_id, metadata: { from: done.before.status, to: done.after.status } });
      }
      if (done.after.status !== done.before.status) {
        if (who.by !== 'patient') await enqueueOutboxNotification(db, { user_id: done.after.patient_id, channel: 'push', template: templateFor(done.after.status), payload: { order_id: id } });
        await onEvent('order.status_changed', done.after);
      }
    }
    return done.after;
  }
  const templateFor = (s: OrderStatus): string =>
    s === 'out_for_delivery' ? 'order_on_the_way' : s === 'delivered' ? 'order_delivered' : s === 'delivery_failed' ? 'order_delivery_failed' : s === 'cancelled' || s === 'cod_refused' ? 'order_cancelled' : 'order_progress';

  function moveTo(o: OrderDoc, status: OrderStatus, at: string, by: string, note: string | null = null): OrderDoc {
    if (!FLOW[o.status].includes(status)) throw new AppError('ORDER_STATE_INVALID', { detail: `${o.status}_to_${status}` });
    return { ...o, status, timeline: [...o.timeline, { status, at, by, note }] };
  }
  const breakdown = (o: OrderDoc) => payments.toSubject('pharmacy_order', o.id, o);

  async function readStock(tx: Transaction, db: Firestore, pharmacyId: string, drugs: Iterable<string>): Promise<Map<string, StockDoc>> {
    const out = new Map<string, StockDoc>();
    for (const d of new Set(drugs)) {
      const s = (await tx.get(db.collection(COLLECTIONS.pharmacyStock).doc(stockId(pharmacyId, d)))).data() as StockDoc | undefined;
      if (s) out.set(d, s);
    }
    return out;
  }

  /** The patient changes the cart. Only before the pharmacist has looked at it, and only from the newest version. */
  async function edit(auth: AuthLocals, id: string, input: { version: number; items: CartItem[]; delivery?: Delivery | undefined }, key: string | null): Promise<OrderDoc> {
    const db = requireDb(deps);
    const p = (await orders(db).doc(id).get()).data() as OrderDoc | undefined;
    const ipa = p?.payment_id ? await payments.savedRefundIpa({ id: p.payment_id, payer_id: auth.userId }) : null;
    return change(id, { auth, by: 'patient', check: ownedBy(auth.userId), version: input.version, key }, async (tx, { order, payment, now, at }, dbx) => {
      if (order.status !== 'placed') throw new AppError('ORDER_STATE_INVALID', { detail: `${order.status}_not_editable` });
      const cart: Cart = { pharmacy_id: order.pharmacy_id, fulfilment: order.fulfilment, district: input.delivery && order.fulfilment === 'delivery' ? input.delivery.address.district : order.district, items: input.items };
      const k = await know(dbx, auth.userId, cart, tx, id);
      const old = await readStock(tx, dbx, order.pharmacy_id, order.items.map((i) => i.drug_id));
      // What this order has reserved itself is free for its own new version.
      for (const [drug, n] of byDrug(order.items, 1)) {
        const s = k.stock.get(drug);
        if (s) k.stock.set(drug, { ...s, reserved: Math.max(0, s.reserved - n) });
      }
      const q = quoteCart(cart, k, now);
      assertOrderable(q);
      const next: OrderDoc = {
        ...order, items: toItems(q, k), district: cart.district, subtotal_pt: toPt(q.subtotal_egp), delivery_fee_pt: toPt(q.delivery_fee_egp),
        ...(input.delivery && order.fulfilment === 'delivery' ? { delivery_enc: deps.fieldCipher.encrypt(JSON.stringify(input.delivery), deliveryAad(id)) } : {}),
        timeline: [...order.timeline, { status: 'edited', at, by: 'patient', note: null }],
      };
      const all = new Map([...old, ...[...k.stock].map(([d, s]) => [d, old.get(d) ?? s] as const)]);
      const subject = breakdown(next);
      return {
        order: next,
        write: () => reserve(tx, dbx, all, byDrug(next.items, 1, byDrug(order.items, -1)), at),
        money: payment ? engine.reprice(payment, { due_pt: subject.due_pt, breakdown: subject.breakdown, reason: 'cart_changed', refund_ipa_enc: ipa }, now) : null,
      };
    });
  }

  /** The pharmacist checks each prescription behind the order: the doctor's seal, the dates and what is left. */
  async function verify(auth: AuthLocals, pharmacyId: string, id: string, input: { version: number; approved_keys: string[] }): Promise<OrderDoc> {
    return change(id, { auth, by: auth.role, check: heldBy(pharmacyId), version: input.version }, async (tx, { order, at }, db) => {
      for (const rxId of new Set(order.items.flatMap((i) => i.prescription_id ?? []))) {
        const rx = (await tx.get(db.collection(COLLECTIONS.prescriptions).doc(rxId))).data() as PrescriptionDoc | undefined;
        const items = (await tx.get(db.collection(COLLECTIONS.prescriptionItems).where('prescription_id', '==', rxId))).docs.map((d) => d.data() as PrescriptionItemDoc);
        if (!rx || !isSealIntact(deps, rx, items)) throw new AppError('RX_SIGNATURE_INVALID');
        const doctor = (await tx.get(db.collection(COLLECTIONS.practitioners).doc(rx.doctor_id))).data() as PractitionerDoc | undefined;
        if (!doctor || doctor.license_status === 'revoked') throw new AppError('RX_PRESCRIBER_INVALID');
        assertRxUsable(rx);
      }
      const open = order.items.filter((i) => i.needs_approval && !input.approved_keys.includes(i.key));
      if (open.length > 0) throw new AppError('ORDER_NOT_AVAILABLE', { detail: 'needs_approval', errors: open.map((i) => ({ path: i.key, code: 'needs_approval', message: i.name })) });
      return { order: { ...moveTo(order, 'pharmacist_verified', at, auth.fullName), signature_ok: true, items: order.items.map((i) => ({ ...i, needs_approval: false })) } };
    });
  }
  function assertRxUsable(rx: PrescriptionDoc): void {
    if (rx.status === 'cancelled') throw new AppError('RX_CANCELLED');
    if (rx.status === 'dispensed') throw new AppError('RX_ALREADY_DISPENSED');
    if (rx.status === 'expired' || rx.expires_at <= new Date().toISOString()) throw new AppError('RX_EXPIRED');
  }

  async function offerSubstitute(auth: AuthLocals, pharmacyId: string, id: string, input: { key: string; drug_id: string }): Promise<OrderDoc> {
    return change(id, { auth, by: auth.role, check: heldBy(pharmacyId) }, async (tx, { order, at }, db) => {
      if (!['placed', 'pharmacist_verified', 'preparing'].includes(order.status) || order.items.some((i) => i.packed !== null)) throw new AppError('ORDER_STATE_INVALID', { detail: `${order.status}_no_substitute` });
      const item = order.items.find((i) => i.key === input.key);
      const [a, b] = [item ? drugOf(item.drug_id) : undefined, drugOf(input.drug_id)];
      if (!item || !a || !b) throw new AppError('RESOURCE_NOT_FOUND');
      if (!isOnMarket(b) || !isInterchangeable(a, b)) throw new AppError('VALIDATION_FAILED', { detail: 'substitution_not_bioequivalent' });
      if (item.prescription_item_id) {
        const rxItem = (await tx.get(db.collection(COLLECTIONS.prescriptionItems).doc(item.prescription_item_id))).data() as PrescriptionItemDoc | undefined;
        if (!rxItem?.substitution_allowed) throw new AppError('VALIDATION_FAILED', { detail: 'substitution_not_allowed' });
      }
      const s = (await readStock(tx, db, pharmacyId, [input.drug_id])).get(input.drug_id);
      const price = priceOfStock(s, b);
      if (price === null || availableOf(s) < item.quantity) throw new AppError('ORDER_OUT_OF_STOCK', { detail: input.drug_id });
      const substitute = { drug_id: b.id, name: displayName(b.brandNameEn), name_ar: displayName(b.brandNameAr), unit_price_pt: price, approved: null };
      return { order: { ...order, items: order.items.map((i) => (i.key === item.key ? { ...i, substitute } : i)), timeline: [...order.timeline, { status: 'substitute_offered', at, by: auth.fullName, note: substitute.name }] } };
    }).then(async (o) => {
      await enqueueOutboxNotification(requireDb(deps), { user_id: o.patient_id, channel: 'push', template: 'order_substitute', payload: { order_id: id } });
      return o;
    });
  }

  async function answerSubstitute(auth: AuthLocals, id: string, input: { key: string; approve: boolean }, key: string | null): Promise<OrderDoc> {
    const ipa = await ipaOf(id, auth.userId);
    return change(id, { auth, by: 'patient', check: ownedBy(auth.userId), key }, async (tx, { order, payment, now, at }, db) => {
      const item = order.items.find((i) => i.key === input.key);
      if (!item?.substitute || item.substitute.approved !== null || item.packed !== null) throw new AppError('ORDER_STATE_INVALID', { detail: 'no_open_question' });
      const sub = item.substitute;
      if (!input.approve) {
        return { order: { ...order, items: order.items.map((i) => (i === item ? { ...i, substitute: { ...sub, approved: false } } : i)), timeline: [...order.timeline, { status: 'substitute_refused', at, by: 'patient', note: sub.name }] } };
      }
      const stock = await readStock(tx, db, order.pharmacy_id, [item.drug_id, sub.drug_id]);
      if (availableOf(stock.get(sub.drug_id)) < item.quantity) throw new AppError('ORDER_OUT_OF_STOCK', { detail: sub.drug_id });
      const d = drugOf(sub.drug_id)!;
      const items = order.items.map((i) => (i === item ? { ...i, drug_id: sub.drug_id, name: sub.name, name_ar: sub.name_ar, strength: d.strength, unit_price_pt: sub.unit_price_pt, substitute: { ...sub, approved: true } } : i));
      const next = { ...order, items, subtotal_pt: totalOf(items), timeline: [...order.timeline, { status: 'substitute_approved', at, by: 'patient', note: sub.name }] };
      const subject = breakdown(next);
      return {
        order: next,
        write: () => reserve(tx, db, stock, new Map([[item.drug_id, -item.quantity], [sub.drug_id, item.quantity]]), at),
        money: payment ? engine.reprice(payment, { due_pt: subject.due_pt, breakdown: subject.breakdown, reason: 'substitute', refund_ipa_enc: ipa }, now) : null,
      };
    });
  }
  const totalOf = (items: readonly OrderItemDoc[]) => items.reduce((n, i) => n + i.unit_price_pt * (i.packed ?? i.quantity), 0);
  async function ipaOf(orderId: string, patientId: string | null): Promise<string | null> {
    const o = (await orders(requireDb(deps)).doc(orderId).get()).data() as OrderDoc | undefined;
    return o?.payment_id ? payments.savedRefundIpa({ id: o.payment_id, payer_id: patientId ?? o.patient_id }) : null;
  }

  /**
   * The medicines leave the shelf. In the same transaction the prescription is marked as dispensed, so no other
   * pharmacy can dispense it, and a medicine that is missing takes its price off the payment.
   */
  async function pack(auth: AuthLocals, pharmacyId: string, id: string, input: { version: number; packed: Array<{ key: string; quantity: number }> }, key: string | null): Promise<OrderDoc> {
    const ipa = await ipaOf(id, null);
    return change(id, { auth, by: auth.role, check: heldBy(pharmacyId), version: input.version, key }, async (tx, { order, payment, now, at }, db) => {
      if (!['pharmacist_verified', 'preparing'].includes(order.status) || order.items.some((i) => i.packed !== null)) throw new AppError('ORDER_STATE_INVALID', { detail: `${order.status}_not_packable` });
      // Nothing is opened for an order that nobody has paid, unless it is paid in cash on arrival.
      if (!payment || (payment.method !== 'CASH' && !isCovered(payment))) throw new AppError('ORDER_STATE_INVALID', { detail: 'not_paid_yet' });
      const wanted = new Map(input.packed.map((p) => [p.key, p.quantity]));
      const packedOf = (i: OrderItemDoc) => Math.min(wanted.get(i.key) ?? i.quantity, i.quantity);
      if (order.items.every((i) => packedOf(i) === 0)) throw new AppError('ORDER_NOT_AVAILABLE', { detail: 'nothing_packed' });

      const stock = await readStock(tx, db, pharmacyId, order.items.map((i) => i.drug_id));
      const rxs = new Map<string, { rx: PrescriptionDoc; items: PrescriptionItemDoc[] }>();
      for (const rxId of new Set(order.items.filter((i) => packedOf(i) > 0).flatMap((i) => i.prescription_id ?? []))) {
        const rx = (await tx.get(db.collection(COLLECTIONS.prescriptions).doc(rxId))).data() as PrescriptionDoc;
        const items = (await tx.get(db.collection(COLLECTIONS.prescriptionItems).where('prescription_id', '==', rxId))).docs.map((d) => d.data() as PrescriptionItemDoc);
        assertRxUsable(rx);
        rxs.set(rxId, { rx, items });
      }

      const writes: Array<() => void> = [];
      const items = order.items.map((i): OrderItemDoc => {
        const n = packedOf(i);
        const s = stock.get(i.drug_id);
        if (!s) throw new AppError('ORDER_OUT_OF_STOCK', { detail: i.drug_id });
        const { stock: after, taken } = take(s, n);
        stock.set(i.drug_id, { ...after, reserved: Math.max(0, after.reserved - i.quantity) });
        return { ...i, packed: n, taken };
      });
      for (const s of stock.values()) writes.push(() => tx.set(db.collection(COLLECTIONS.pharmacyStock).doc(s.id), { ...s, updated_at: at }));

      const dispensations: string[] = [];
      for (const [rxId, { rx, items: rxItems }] of rxs) {
        const lines: DispensationDoc['items'] = [];
        for (const i of items.filter((x) => x.prescription_id === rxId && x.packed! > 0)) {
          const r = rxItems.find((x) => x.id === i.prescription_item_id)!;
          const left = Number((r.quantity_prescribed - r.quantity_dispensed).toFixed(2));
          if (left <= 0 || r.status === 'cancelled') throw new AppError('RX_ALREADY_DISPENSED');
          const per = unitsPerPack(drugOf(i.drug_id)!, r.quantity_unit, r.quantity_prescribed);
          const units = per === null ? left : Math.min(left, per * i.packed!);
          r.quantity_dispensed = Number((r.quantity_dispensed + units).toFixed(2));
          r.status = r.quantity_dispensed >= r.quantity_prescribed ? 'dispensed' : 'partially_dispensed';
          writes.push(() => tx.update(db.collection(COLLECTIONS.prescriptionItems).doc(r.id), { quantity_dispensed: r.quantity_dispensed, status: r.status }));
          lines.push({ prescription_item_id: r.id, quantity: units, substituted_drug_id: i.drug_id === r.drug_id ? null : i.drug_id, batch_number: i.taken[0]?.batch ?? null, expiry_date: i.taken[0]?.expires ?? null });
        }
        const done = rxItems.every((x) => x.status === 'dispensed' || x.status === 'cancelled');
        const dispId = randomUUID();
        dispensations.push(dispId);
        const doc: DispensationDoc = {
          id: dispId, prescription_id: rxId, rx_number: rx.rx_number, patient_id: rx.patient_id, pharmacy_id: pharmacyId, pharmacy_name: order.pharmacy_name, pharmacist_id: auth.userId, dispensed_at: at,
          counselling_given: false, notes_enc: null, items: lines, order_id: id, reversed_at: null,
        };
        writes.push(() => {
          tx.create(db.collection(COLLECTIONS.dispensations).doc(dispId), doc);
          tx.update(db.collection(COLLECTIONS.prescriptions).doc(rxId), { status: done ? 'dispensed' : 'partially_dispensed', version: rx.version + 1 });
        });
      }

      const short = items.some((i) => i.packed! < i.quantity);
      const next: OrderDoc = {
        ...moveTo(order, order.fulfilment === 'pickup' ? 'ready_for_pickup' : 'preparing', at, auth.fullName, short ? 'partial' : 'packed'), items, subtotal_pt: totalOf(items), partial_dispensed: short, dispensation_ids: dispensations,
      };
      const subject = breakdown(next);
      return {
        order: next,
        write: () => writes.forEach((w) => w()),
        money: short ? engine.reprice(payment, { due_pt: subject.due_pt, breakdown: subject.breakdown, reason: 'partial_dispensed', refund_ipa_enc: ipa }, now) : null,
      };
    });
  }

  async function dispatch(auth: AuthLocals, pharmacyId: string, id: string, courier: { name: string; phone: string | null }): Promise<OrderDoc> {
    return change(id, { auth, by: auth.role, check: heldBy(pharmacyId) }, async (_tx, { order, at }) => {
      if (order.items.some((i) => i.packed === null)) throw new AppError('ORDER_STATE_INVALID', { detail: 'not_packed' });
      return { order: { ...moveTo(order, 'out_for_delivery', at, auth.fullName, courier.name), courier, next_attempt_at: null } };
    });
  }

  /** Puts everything back as it was: shelf, prescription and reservation. Reads first, returns the writes. */
  async function prepareReturn(tx: Transaction, db: Firestore, order: OrderDoc, at: string, reason: string): Promise<() => void> {
    const stock = await readStock(tx, db, order.pharmacy_id, order.items.map((i) => i.drug_id));
    const packed = order.items.some((i) => i.packed !== null);
    const writes: Array<() => void> = [];
    if (!packed) writes.push(() => reserve(tx, db, stock, byDrug(order.items, -1), at));
    else {
      for (const i of order.items) {
        const s = stock.get(i.drug_id);
        if (s) stock.set(i.drug_id, putBack(s, i.taken));
      }
      for (const s of stock.values()) writes.push(() => tx.set(db.collection(COLLECTIONS.pharmacyStock).doc(s.id), { ...s, updated_at: at }));
      for (const dispId of order.dispensation_ids) {
        const d = (await tx.get(db.collection(COLLECTIONS.dispensations).doc(dispId))).data() as DispensationDoc | undefined;
        if (!d || d.reversed_at) continue;
        const rx = (await tx.get(db.collection(COLLECTIONS.prescriptions).doc(d.prescription_id))).data() as PrescriptionDoc;
        const items = (await tx.get(db.collection(COLLECTIONS.prescriptionItems).where('prescription_id', '==', d.prescription_id))).docs.map((x) => x.data() as PrescriptionItemDoc);
        for (const line of d.items) {
          const r = items.find((x) => x.id === line.prescription_item_id);
          if (!r) continue;
          r.quantity_dispensed = Math.max(0, Number((r.quantity_dispensed - line.quantity).toFixed(2)));
          r.status = r.quantity_dispensed === 0 ? 'pending' : 'partially_dispensed';
          writes.push(() => tx.update(db.collection(COLLECTIONS.prescriptionItems).doc(r.id), { quantity_dispensed: r.quantity_dispensed, status: r.status }));
        }
        const none = items.every((x) => x.quantity_dispensed === 0);
        // The line in the dispensing ledger stays and says that the medicines came back.
        writes.push(() => {
          tx.update(db.collection(COLLECTIONS.dispensations).doc(dispId), { reversed_at: at, reversal_reason: reason });
          if (rx.status !== 'cancelled') tx.update(db.collection(COLLECTIONS.prescriptions).doc(rx.id), { status: none ? 'pending' : 'partially_dispensed', version: rx.version + 1 });
        });
      }
    }
    return () => writes.forEach((w) => w());
  }

  async function finishDelivery(
    auth: AuthLocals,
    pharmacyId: string,
    id: string,
    input: { result: 'delivered' | 'cod_refused' | 'unreachable' | 'returned'; cash_pt?: number | undefined; note?: string | undefined; retry_at?: string | undefined },
    key: string | null,
  ): Promise<OrderDoc> {
    const ipa = await ipaOf(id, null);
    const out = await change(id, { auth, by: auth.role, check: heldBy(pharmacyId), key }, async (tx, { order, payment, now, at }, db) => {
      if (!payment) throw new AppError('ORDER_STATE_INVALID', { detail: 'no_payment' });
      const note = input.note ?? null;
      if (input.result === 'delivered') {
        const next = { ...moveTo(order, 'delivered', at, auth.fullName, note), next_attempt_at: null };
        const due = remainingPt(payment);
        if (due === 0) return { order: next };
        if (input.cash_pt === undefined || input.cash_pt !== due) throw new AppError('VALIDATION_FAILED', { detail: 'cash_must_match', extra: { amount_egp: toEgp(due) } });
        return { order: next, money: engine.receive(payment, { kind: 'cash', amount_pt: input.cash_pt, reference: null, actor: actorOf(auth) }, now) };
      }
      if (input.result === 'unreachable') {
        if (order.attempts + 1 >= MAX_ATTEMPTS) throw new AppError('ORDER_STATE_INVALID', { detail: 'no_more_attempts' });
        return { order: { ...moveTo(order, 'delivery_failed', at, auth.fullName, note), attempts: order.attempts + 1, next_attempt_at: input.retry_at ?? new Date(now.getTime() + 2 * 3_600_000).toISOString() } };
      }
      const refused = input.result === 'cod_refused';
      if (refused && payment.method !== 'CASH') throw new AppError('ORDER_STATE_INVALID', { detail: 'not_cash_on_delivery' });
      const standing = refused ? ((await tx.get(standingRef(db, order.patient_id))).data() as PatientStandingDoc | undefined) : undefined;
      const back = await prepareReturn(tx, db, order, at, input.result);
      // The courier drove for nothing: what was paid comes back without the delivery fee.
      const share = payment.due_pt > 0 ? (payment.due_pt - order.delivery_fee_pt) / payment.due_pt : 1;
      return {
        order: { ...moveTo(order, refused ? 'cod_refused' : 'cancelled', at, auth.fullName, note ?? input.result), next_attempt_at: null },
        write: () => {
          back();
          if (refused) tx.set(standingRef(db, order.patient_id), { id: order.patient_id, cod_refusals: (standing?.cod_refusals ?? 0) + 1, updated_at: at } satisfies PatientStandingDoc);
        },
        money: engine.close(payment, { share, reason: input.result, refund_ipa_enc: ipa }, now),
      };
    });
    if (out.status === 'delivered') await remind(out);
    return out;
  }

  /** Reminders start when the medicine has arrived. A problem here must not undo the delivery. */
  async function remind(order: OrderDoc): Promise<void> {
    const db = requireDb(deps);
    try {
      const given = order.items.filter((i) => i.prescription_item_id && (i.packed ?? 0) > 0);
      const items = await Promise.all(given.map(async (i) => ({ ...((await db.collection(COLLECTIONS.prescriptionItems).doc(i.prescription_item_id!).get()).data() as PrescriptionItemDoc), dispensed_name: i.name })));
      await scheduleDispensedItems(db, deps.fieldCipher, order.patient_id, items);
    } catch (err) {
      deps.logger.error({ err: err instanceof Error ? err.message : 'unknown' }, 'Could not create medicine reminders');
    }
  }

  async function cancel(auth: AuthLocals, id: string, side: { kind: 'patient' } | { kind: 'pharmacy'; id: string }, reason: string, key: string | null): Promise<OrderDoc> {
    const ipa = await ipaOf(id, null);
    const patient = side.kind === 'patient';
    return change(id, { auth, by: patient ? 'patient' : auth.role, check: patient ? ownedBy(auth.userId) : heldBy(side.id), key }, async (tx, { order, payment, now, at }, db) => {
      if (order.status === 'cancelled') return { order };
      if (patient && !['placed', 'pharmacist_verified'].includes(order.status)) throw new AppError('ORDER_STATE_INVALID', { detail: 'ask_the_pharmacy' });
      if (payment?.gateway?.unresolved) throw new AppError('PAY_GATEWAY_UNRESOLVED');
      const back = await prepareReturn(tx, db, order, at, 'order_cancelled');
      return {
        order: { ...moveTo(order, 'cancelled', at, patient ? 'patient' : auth.fullName, reason || null), next_attempt_at: null },
        write: back,
        money: payment ? engine.close(payment, { share: 1, reason: patient ? 'cancelled_by_patient' : 'cancelled_by_pharmacy', refund_ipa_enc: ipa }, now) : null,
      };
    });
  }

  /** A till may say that work has begun or that the bag is ready. It cannot check a prescription. */
  async function setByPos(pharmacyId: string, id: string, status: 'preparing' | 'ready_for_pickup', version: number | undefined): Promise<OrderDoc> {
    return change(id, { auth: null, by: 'pos', check: heldBy(pharmacyId), version }, async (_tx, { order, at }) => {
      if (order.status === status) return { order };
      if (status === 'ready_for_pickup' && order.items.some((i) => i.packed === null)) throw new AppError('ORDER_STATE_INVALID', { detail: 'not_packed' });
      return { order: moveTo(order, status, at, 'pos') };
    });
  }

  const ownedBy = (patientId: string) => (o: OrderDoc) => {
    if (o.patient_id !== patientId) throw new AppError('RESOURCE_NOT_FOUND');
  };
  const heldBy = (pharmacyId: string) => (o: OrderDoc) => {
    if (o.pharmacy_id !== pharmacyId) throw new AppError('RESOURCE_NOT_FOUND');
  };

  async function toDto(o: OrderDoc): Promise<OrderDto> {
    const p = o.payment_id ? ((await payments.ref(o.payment_id).get()).data() as PaymentDoc | undefined) : undefined;
    const d = o.delivery_enc ? (JSON.parse(deps.fieldCipher.decrypt(o.delivery_enc, deliveryAad(o.id))) as Delivery) : null;
    return {
      id: o.id, number: o.number, status: o.status, partial_dispensed: o.partial_dispensed, fulfilment: o.fulfilment, pharmacy: { id: o.pharmacy_id, name: o.pharmacy_name, phone: o.pharmacy_phone }, patient_name: o.patient_name,
      items: o.items.map((i) => ({
        key: i.key, drug_id: i.drug_id, prescription_item_id: i.prescription_item_id, rx_number: i.rx_number, name: i.name, name_ar: i.name_ar, strength: i.strength, quantity: i.quantity, packed: i.packed,
        unit_price_egp: toEgp(i.unit_price_pt), requires_prescription: i.requires_prescription, is_controlled: i.is_controlled, needs_approval: i.needs_approval,
        substitute: i.substitute ? { drug_id: i.substitute.drug_id, name: i.substitute.name, unit_price_egp: toEgp(i.substitute.unit_price_pt), approved: i.substitute.approved } : null,
      })),
      subtotal_egp: toEgp(o.subtotal_pt), delivery_fee_egp: toEgp(o.delivery_fee_pt), total_egp: toEgp(o.subtotal_pt + o.delivery_fee_pt), payment: p ? { id: p.id, status: p.status, method: p.method } : null,
      delivery: d ? { address: d.address, phone: d.phone, backup_phone: d.backup_phone, note: d.note } : null, courier: o.courier, eta: o.eta, attempts: o.attempts, next_attempt_at: o.next_attempt_at, timeline: o.timeline,
      note: o.note_enc ? deps.fieldCipher.decrypt(o.note_enc, noteAad(o.id)) : '', signature_ok: o.signature_ok, version: o.version, created_at: o.created_at, updated_at: o.updated_at,
    };
  }

  /** Orders whose InstaPay or card window closed without any payment give the packs back after a day. */
  async function releaseUnpaid(limit = 40): Promise<number> {
    const db = requireDb(deps);
    const since = `${addDays(cairoDate(), -1)}T00:00:00.000Z`;
    const rows = await orders(db).where('status', '==', 'placed').where('payment_status', 'in', ['EXPIRED', 'FAILED']).limit(limit).get();
    let n = 0;
    for (const d of rows.docs) {
      const o = d.data() as OrderDoc;
      if (o.updated_at > since) continue;
      await change(o.id, { auth: null, by: 'system', check: () => undefined }, async (tx, { order, payment, now, at }, dbx) => {
        if (order.status !== 'placed' || (payment && payment.paid_pt > 0)) return { order };
        const back = await prepareReturn(tx, dbx, order, at, 'not_paid');
        return { order: moveTo(order, 'cancelled', at, 'system', 'not_paid'), write: back, money: payment ? engine.close(payment, { share: 1, reason: 'not_paid', refund_ipa_enc: null }, now) : null };
      });
      n += 1;
    }
    return n;
  }

  return { quote, prefill, place, edit, verify, offerSubstitute, answerSubstitute, pack, dispatch, finishDelivery, cancel, setByPos, toDto, releaseUnpaid, payments };
}
