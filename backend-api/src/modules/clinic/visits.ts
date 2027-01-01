import type { AppointmentStatus, ClinicSettings } from '@smarthealth/contracts';
import { randomUUID } from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import type { AppDeps } from '../../app-deps.js';
import { fresh } from '../../firebase/cached-firestore.js';
import { enqueueOutboxNotification, getActiveDoctorGrant, requireDb } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS, type AccessGrantDoc, type AppointmentDoc, type QueueEntryDoc } from '../../firebase/firestore-types.js';
import { writeAuditLog } from '../../security/audit.js';
import type { AuthLocals } from '../../security/auth-context.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { cairoDate } from '../../shared/cairo-time.js';
import { AppError } from '../../shared/errors.js';
import * as engine from '../payments/engine.js';
import type { PaymentDoc } from '../payments/engine.js';
import { actorOf, paymentService } from '../payments/service.js';
import { waitingLine, type QueueRow } from './queue.js';

const RECORD_ACCESS_MS = 24 * 3_600_000;
export const HOLDS_SLOT: ReadonlySet<AppointmentStatus> = new Set(['booked', 'checked_in', 'in_consultation']);
export type NextStatus = 'checked_in' | 'in_consultation' | 'completed' | 'no_show' | 'cancelled';
export type Source = 'appointment' | 'entry';
type Visit = AppointmentDoc | QueueEntryDoc;

/** Which statuses a visit may move to, and from where. */
export const TRANSITIONS: Record<NextStatus, AppointmentStatus[]> = {
  checked_in: ['booked'],
  in_consultation: ['checked_in'],
  completed: ['in_consultation'],
  no_show: ['booked', 'checked_in'],
  cancelled: ['booked', 'checked_in'],
};
export const collectionFor = (source: Source): string => (source === 'appointment' ? COLLECTIONS.appointments : COLLECTIONS.queueEntries);

export type Visits = ReturnType<typeof createVisits>;

/** Everything that changes a visit, for the patient, the doctor and the secretary alike. */
export function createVisits(deps: AppDeps) {
  const payments = paymentService(deps);

  const dayLock = (db: Firestore, doctorId: string, date: string) => db.collection(COLLECTIONS.bookingLocks).doc(`d_${doctorId}_${date}`);

  /** The whole clinic day. In a transaction the lock is read too, so two changes of one day cannot pass each other. */
  async function readDay(db: Firestore, doctorId: string, date: string, tx?: Transaction) {
    const q = (name: string) => db.collection(name).where('doctor_id', '==', doctorId).where('date', '==', date);
    if (tx) await tx.get(dayLock(db, doctorId, date));
    const [a, e] = await Promise.all(
      [COLLECTIONS.appointments, COLLECTIONS.queueEntries].map((name) => (tx ? tx.get(q(name)) : q(name).get())),
    );
    return { appointments: a!.docs.map((d) => d.data() as AppointmentDoc), entries: e!.docs.map((d) => d.data() as QueueEntryDoc) };
  }

  const text = (id: string, column: string, value: string) => deps.fieldCipher.decrypt(value, aad('queue_entries', column, id));
  const paymentOf = (v: Visit): QueueRow['payment'] => (v.payment_id && v.payment_status ? { id: v.payment_id, status: v.payment_status } : null);
  function toRows(day: Awaited<ReturnType<typeof readDay>>): QueueRow[] {
    return [
      ...day.appointments.map((a): QueueRow => ({
        source: 'appointment', id: a.id, kind: a.visit_type ?? 'new', status: a.status, name: a.patient_name, company: null, product: null, starts_at: a.starts_at, arrived_at: a.updated_at,
        queue_number: a.queue_number, queue_order: a.queue_order ?? null, priority_reason: a.priority_reason ?? null, must_move: a.must_move ?? false, fee_egp: a.fee_egp,
        payment: paymentOf(a), started_at: a.started_at ?? null,
      })),
      ...day.entries.map((e): QueueRow => ({
        source: 'entry', id: e.id, kind: e.kind, status: e.status, name: text(e.id, 'name_enc', e.name_enc), company: e.company, product: e.product, starts_at: e.starts_at,
        arrived_at: e.created_at, queue_number: e.queue_number, queue_order: e.queue_order, priority_reason: e.priority_reason, must_move: false, fee_egp: e.fee_egp,
        payment: paymentOf(e), started_at: e.started_at,
      })),
    ];
  }
  const nextNumber = (day: Awaited<ReturnType<typeof readDay>>): number =>
    Math.max(0, ...[...day.appointments, ...day.entries].map((v) => v.queue_number ?? 0)) + 1;

  /** Reads the payment now and returns the step that closes it, because a transaction reads before it writes. */
  async function prepareClose(tx: Transaction, v: Visit, share: number, reason: string, auth: AuthLocals) {
    if (!v.payment_id) return null;
    const p = (await tx.get(payments.ref(v.payment_id))).data() as PaymentDoc | undefined;
    if (!p || p.closed) return null;
    const ipa = await payments.savedRefundIpa(p);
    const change = engine.close(p, { share, reason, refund_ipa_enc: ipa }, new Date());
    return () => ({ before: p, after: payments.saveTx(tx, p, change, actorOf(auth), null) });
  }

  async function setStatus(
    auth: AuthLocals,
    target: { source: Source; id: string },
    next: NextStatus,
    side: { kind: 'patient'; id: string } | { kind: 'doctor'; id: string },
  ): Promise<Visit> {
    const db = requireDb(deps);
    const ref = db.collection(collectionFor(target.source)).doc(target.id);
    let money: { before: PaymentDoc; after: PaymentDoc } | null = null;
    const updated = await db.runTransaction(async (tx) => {
      const v = (await tx.get(ref)).data() as Visit | undefined;
      const owner = v && (side.kind === 'doctor' ? v.doctor_id : 'patient_id' in v ? v.patient_id : null);
      // The same answer for "does not exist" and "not yours", so ids cannot be probed.
      if (!v || owner !== side.id) throw new AppError('RESOURCE_NOT_FOUND');
      if (!TRANSITIONS[next].includes(v.status)) throw new AppError('APPT_STATE_INVALID', { detail: `${v.status}_to_${next}` });
      if (next !== 'cancelled' && next !== 'completed' && v.date !== cairoDate()) throw new AppError('APPT_STATE_INVALID', { detail: 'not_today' });
      const now = new Date();
      if (next === 'no_show' && (v.starts_at ?? '') > now.toISOString()) throw new AppError('APPT_STATE_INVALID', { detail: 'not_started_yet' });

      const patch: Record<string, unknown> = { status: next, updated_at: now.toISOString() };
      let lock = false;
      if (next === 'checked_in') {
        patch.queue_number = nextNumber(await readDay(db, v.doctor_id, v.date, tx));
        lock = true;
      }
      if (next === 'in_consultation') patch.started_at = now.toISOString();
      if (next === 'completed') patch.completed_at = now.toISOString();
      let close: Awaited<ReturnType<typeof prepareClose>> = null;
      if (next === 'cancelled') {
        if (target.source === 'appointment') patch.cancelled_by = side.kind;
        const moved = 'must_move' in v && v.must_move === true;
        const share = side.kind === 'doctor' || moved ? 1 : engine.visitRefundShare(v.starts_at ?? now.toISOString(), now);
        close = await prepareClose(tx, v, share, side.kind === 'doctor' ? 'cancelled_by_clinic' : 'cancelled_by_patient', auth);
      }
      if (lock) tx.set(dayLock(db, v.doctor_id, v.date), { updated_at: now.toISOString() });
      tx.update(ref, patch);
      money = close?.() ?? null;
      const paid = money as { after: PaymentDoc } | null;
      return { ...v, ...patch, ...(paid ? { payment_status: paid.after.status } : {}) } as Visit;
    });
    const m = money as { before: PaymentDoc; after: PaymentDoc } | null;
    if (m) await payments.afterChange(m.before, m.after);
    await writeAuditLog(db, auth, {
      action: next === 'cancelled' ? 'APPOINTMENT_CANCELLED' : 'APPOINTMENT_STATUS_CHANGED',
      resourceType: target.source === 'appointment' ? 'appointment' : 'queue_entry',
      resourceId: target.id,
      ...('patient_id' in updated ? { patientId: updated.patient_id } : {}),
      metadata: { status: next },
    });
    return updated;
  }

  /** The patient agreed to this at booking time; access starts only now and ends by itself. It is always the doctor's. */
  async function openRecord(auth: AuthLocals, a: AppointmentDoc): Promise<void> {
    const db = requireDb(deps);
    const existing = await getActiveDoctorGrant(fresh(db), a.patient_id, a.doctor_id);
    if (existing?.scope === 'read_write') return;
    const now = Date.now();
    const grant: AccessGrantDoc = {
      id: randomUUID(),
      patient_id: a.patient_id,
      doctor_id: a.doctor_id,
      doctor_name: a.doctor_name,
      facility_name: a.facility_name,
      grant_type: 'encounter',
      scope: 'read_write',
      status: 'active',
      granted_at: new Date(now).toISOString(),
      expires_at: new Date(now + RECORD_ACCESS_MS).toISOString(),
    };
    await db.collection(COLLECTIONS.accessGrants).doc(grant.id).set(grant);
    await writeAuditLog(db, auth, {
      action: 'ACCESS_GRANT_CREATED', resourceType: 'access_grant', resourceId: grant.id, patientId: a.patient_id,
      metadata: { grant_type: 'encounter', appointment_id: a.id, scope: 'read_write' },
    });
    await enqueueOutboxNotification(db, { user_id: a.patient_id, channel: 'push', template: 'access_grant_created', payload: { grant_id: grant.id } });
  }

  /** What has to happen after the clinic changed a visit. */
  async function afterClinicChange(auth: AuthLocals, source: Source, v: Visit): Promise<void> {
    if (source !== 'appointment') return;
    const a = v as AppointmentDoc;
    if (a.status === 'in_consultation' && a.share_record) await openRecord(auth, a);
    if (a.status === 'cancelled') {
      await enqueueOutboxNotification(requireDb(deps), {
        user_id: a.patient_id, channel: 'push', template: 'appointment_cancelled_by_clinic', payload: { appointment_id: a.id },
      });
    }
  }

  /** Ends the visit that is going on and calls the next person. Two people pressing together call one person. */
  async function callNext(auth: AuthLocals, doctorId: string, settings: ClinicSettings): Promise<void> {
    const db = requireDb(deps);
    const date = cairoDate();
    const called = await db.runTransaction(async (tx) => {
      const day = await readDay(db, doctorId, date, tx);
      const rows = toRows(day);
      const at = new Date().toISOString();
      const ended = rows.filter((r) => r.status === 'in_consultation').map((r) => ({ ...r, status: 'completed' as const }));
      const next = waitingLine([...rows.filter((r) => r.status !== 'in_consultation'), ...ended], settings)[0];
      if (!next && ended.length === 0) throw new AppError('APPT_STATE_INVALID', { detail: 'nobody_waiting' });
      tx.set(dayLock(db, doctorId, date), { updated_at: at });
      for (const r of ended) tx.update(db.collection(collectionFor(r.source)).doc(r.id), { status: 'completed', completed_at: at, updated_at: at });
      if (!next) return null;
      tx.update(db.collection(collectionFor(next.source)).doc(next.id), { status: 'in_consultation', started_at: at, updated_at: at });
      const doc = next.source === 'appointment' ? day.appointments.find((a) => a.id === next.id)! : day.entries.find((e) => e.id === next.id)!;
      return { source: next.source, visit: { ...doc, status: 'in_consultation', started_at: at } as Visit };
    });
    if (!called) return;
    await writeAuditLog(db, auth, {
      action: 'QUEUE_NEXT_CALLED', resourceType: called.source === 'appointment' ? 'appointment' : 'queue_entry', resourceId: called.visit.id,
      ...('patient_id' in called.visit ? { patientId: called.visit.patient_id } : {}),
    });
    await afterClinicChange(auth, called.source, called.visit);
  }

  return { readDay, toRows, nextNumber, dayLock, setStatus, openRecord, afterClinicChange, callNext, prepareClose, payments };
}
