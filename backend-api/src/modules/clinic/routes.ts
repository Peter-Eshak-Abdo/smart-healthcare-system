import {
  AddRepRequestSchema,
  AddWalkInRequestSchema,
  AppointmentIdParamSchema,
  ClinicDateQuerySchema,
  ClinicSettingsInputSchema,
  CreateSecretaryRequestSchema,
  LeaveIdParamSchema,
  LeaveInputSchema,
  MoveInQueueRequestSchema,
  QueueItemParamSchema,
  ResolveLeaveRequestSchema,
  SetPriorityRequestSchema,
  SetQueueStatusRequestSchema,
  StaffIdParamSchema,
  UpdateStaffRequestSchema,
  type ClinicQueueResponse,
  type ClinicSettings,
  type StaffPermission,
  type VisitType,
} from '@smarthealth/contracts';
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import type { AppDeps } from '../../app-deps.js';
import { fresh } from '../../firebase/cached-firestore.js';
import { enqueueOutboxNotification, requireDb } from '../../firebase/firestore-helpers.js';
import {
  COLLECTIONS,
  type AppointmentDoc,
  type ClinicLeaveDoc,
  type DoctorScheduleDoc,
  type QueueEntryDoc,
  type UserDoc,
} from '../../firebase/firestore-types.js';
import { requirePermission } from '../../middleware/authorize.js';
import { idempotencyMiddleware } from '../../middleware/idempotency.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { addDays, cairoDate, cairoTime } from '../../shared/cairo-time.js';
import { AppError } from '../../shared/errors.js';
import { overlaps, slotsOn } from '../appointments/slots.js';
import type { PaymentDoc } from '../payments/engine.js';
import { addMember, listTeam, toMember, updateMember } from '../team/service.js';
import { buildQueue, sortKey, waitingLine } from './queue.js';
import { activeLeaves, clinicOf, clinicSettings, leaveAt } from './settings.js';
import { collectionFor, createVisits, HOLDS_SLOT, type NextStatus, type Source } from './visits.js';

const SECRETARY_MAY: readonly StaffPermission[] = ['queue', 'leave', 'payments'];

export function clinicRoutes(deps: AppDeps): Router {
  const router = Router();
  const visits = createVisits(deps);
  const queueDesk = requirePermission('clinic:queue');
  const leaveDesk = requirePermission('clinic:leave');
  const owner = requirePermission('clinic:manage');
  const once = idempotencyMiddleware(deps.redis, { required: true });

  const scheduleOf = async (db: Firestore, doctorId: string) =>
    (await db.collection(COLLECTIONS.doctorSchedules).doc(doctorId).get()).data() as DoctorScheduleDoc | undefined;

  async function queueOf(db: Firestore, doctorId: string, date: string): Promise<ClinicQueueResponse> {
    const [day, settings, leaves, schedule] = await Promise.all([visits.readDay(db, doctorId, date), clinicSettings(db, doctorId), activeLeaves(db, doctorId), scheduleOf(db, doctorId)]);
    const now = new Date();
    const closed = leaves.find((l) => date >= l.date_from && date <= l.date_to);
    const opens = schedule ? (slotsOn(schedule, date)[0] ?? null) : null;
    return { date, mode: settings.queue_mode, closed: closed ? { part: closed.part, reason: closed.reason } : null, ...buildQueue(visits.toRows(day), settings, now, opens) };
  }

  router.get('/clinic/queue', queueDesk, validate({ query: ClinicDateQuerySchema }), async (_req, res, next) => {
    try {
      const { date = cairoDate() } = res.locals.validated!.query as { date?: string };
      res.status(200).json(await queueOf(requireDb(deps), clinicOf(res.locals.auth!), date));
    } catch (err) {
      next(err);
    }
  });

  router.post('/clinic/queue/next', queueDesk, once, async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const db = requireDb(deps);
      const doctorId = clinicOf(auth);
      await visits.callNext(auth, doctorId, await clinicSettings(db, doctorId));
      res.status(200).json(await queueOf(db, doctorId, cairoDate()));
    } catch (err) {
      next(err);
    }
  });

  async function addEntry(
    db: Firestore,
    doctorId: string,
    createdBy: string,
    input: Pick<QueueEntryDoc, 'kind' | 'company' | 'product' | 'fee_egp' | 'priority_reason'> & { name: string; phone: string | null; starts_at: string | null; minutes: number },
  ): Promise<QueueEntryDoc> {
    const id = randomUUID();
    const date = cairoDate();
    return db.runTransaction(async (tx) => {
      // The same lock and the same rows as a booking in the app, so one time can never have two people.
      const day = await visits.readDay(db, doctorId, date, tx);
      const at = new Date().toISOString();
      const slot = input.starts_at ? { starts_at: new Date(input.starts_at).toISOString(), ends_at: new Date(Date.parse(input.starts_at) + input.minutes * 60_000).toISOString() } : null;
      if (slot) {
        if (cairoDate(new Date(slot.starts_at)) !== date) throw new AppError('APPT_NOT_AVAILABLE', { detail: 'not_today' });
        const taken = [...day.appointments, ...day.entries].some((v) => HOLDS_SLOT.has(v.status) && v.starts_at && v.ends_at && overlaps({ starts_at: v.starts_at, ends_at: v.ends_at }, slot));
        if (taken) throw new AppError('APPT_SLOT_TAKEN');
      }
      const doc: QueueEntryDoc = {
        id, doctor_id: doctorId, date, kind: input.kind, name_enc: deps.fieldCipher.encrypt(input.name, aad('queue_entries', 'name_enc', id)),
        phone_enc: input.phone ? deps.fieldCipher.encrypt(input.phone, aad('queue_entries', 'phone_enc', id)) : null, company: input.company, product: input.product, fee_egp: input.fee_egp,
        starts_at: slot?.starts_at ?? null, ends_at: slot?.ends_at ?? null, status: 'checked_in', queue_number: visits.nextNumber(day), queue_order: null, priority_reason: input.priority_reason,
        payment_id: null, payment_status: null, started_at: null, completed_at: null, created_by: createdBy, created_at: at, updated_at: at,
      };
      tx.set(visits.dayLock(db, doctorId, date), { updated_at: at });
      tx.create(db.collection(COLLECTIONS.queueEntries).doc(id), doc);
      return doc;
    });
  }

  router.post('/clinic/queue/walk-ins', queueDesk, once, validate({ body: AddWalkInRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const body = res.locals.validated!.body as { name: string; phone?: string; visit_type: VisitType; starts_at?: string; priority_reason?: string };
      const db = requireDb(deps);
      const doctorId = clinicOf(auth);
      const [settings, schedule] = await Promise.all([clinicSettings(db, doctorId), scheduleOf(db, doctorId)]);
      const entry = await addEntry(db, doctorId, auth.userId, {
        kind: body.visit_type, name: body.name, phone: body.phone ?? null, company: null, product: null, priority_reason: body.priority_reason ?? null, starts_at: body.starts_at ?? null,
        fee_egp: body.visit_type === 'new' ? (schedule?.fee_egp ?? 0) : settings.follow_up_fee_egp, minutes: schedule?.slot_minutes ?? settings.minutes[body.visit_type],
      });
      await writeAuditLog(db, auth, { action: 'QUEUE_WALK_IN_ADDED', resourceType: 'queue_entry', resourceId: entry.id, metadata: { visit_type: body.visit_type, urgent: Boolean(body.priority_reason) } });
      res.status(201).json(await queueOf(db, doctorId, cairoDate()));
    } catch (err) {
      next(err);
    }
  });

  router.post('/clinic/queue/reps', queueDesk, once, validate({ body: AddRepRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const body = res.locals.validated!.body as { name: string; company?: string; product?: string };
      const db = requireDb(deps);
      const doctorId = clinicOf(auth);
      const entry = await addEntry(db, doctorId, auth.userId, {
        kind: 'rep', name: body.name, phone: null, company: body.company ?? null, product: body.product ?? null, fee_egp: 0, priority_reason: null, starts_at: null, minutes: 0,
      });
      await writeAuditLog(db, auth, { action: 'QUEUE_REP_ADDED', resourceType: 'queue_entry', resourceId: entry.id });
      res.status(201).json(await queueOf(db, doctorId, cairoDate()));
    } catch (err) {
      next(err);
    }
  });

  router.post('/clinic/queue/:source/:id/status', queueDesk, validate({ params: QueueItemParamSchema, body: SetQueueStatusRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const target = res.locals.validated!.params as { source: Source; id: string };
      const { status } = res.locals.validated!.body as { status: NextStatus };
      const doctorId = clinicOf(auth);
      const v = await visits.setStatus(auth, target, status, { kind: 'doctor', id: doctorId });
      await visits.afterClinicChange(auth, target.source, v);
      res.status(200).json(await queueOf(requireDb(deps), doctorId, v.date));
    } catch (err) {
      next(err);
    }
  });

  router.post('/clinic/queue/:source/:id/priority', queueDesk, validate({ params: QueueItemParamSchema, body: SetPriorityRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { source, id } = res.locals.validated!.params as { source: Source; id: string };
      const body = res.locals.validated!.body as { urgent: boolean; reason?: string };
      const db = requireDb(deps);
      const doctorId = clinicOf(auth);
      const ref = db.collection(collectionFor(source)).doc(id);
      const date = await db.runTransaction(async (tx) => {
        const v = (await tx.get(ref)).data() as AppointmentDoc | QueueEntryDoc | undefined;
        if (!v || v.doctor_id !== doctorId) throw new AppError('RESOURCE_NOT_FOUND');
        if (!HOLDS_SLOT.has(v.status) || ('kind' in v && v.kind === 'rep')) throw new AppError('APPT_STATE_INVALID', { detail: 'not_waiting' });
        tx.update(ref, { priority_reason: body.urgent ? body.reason! : null, updated_at: new Date().toISOString() });
        return v.date;
      });
      await writeAuditLog(db, auth, {
        action: 'QUEUE_PRIORITY_CHANGED', resourceType: source === 'appointment' ? 'appointment' : 'queue_entry', resourceId: id, reason: body.reason ?? null, metadata: { urgent: body.urgent },
      });
      res.status(200).json(await queueOf(db, doctorId, date));
    } catch (err) {
      next(err);
    }
  });

  router.post('/clinic/queue/:source/:id/move', queueDesk, validate({ params: QueueItemParamSchema, body: MoveInQueueRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { source, id } = res.locals.validated!.params as { source: Source; id: string };
      const { after } = res.locals.validated!.body as { after: { source: Source; id: string } | null };
      const db = requireDb(deps);
      const doctorId = clinicOf(auth);
      const settings = await clinicSettings(db, doctorId);
      const date = cairoDate();
      await db.runTransaction(async (tx) => {
        const line = waitingLine(visits.toRows(await visits.readDay(db, doctorId, date, tx)), settings);
        const moving = line.find((r) => r.source === source && r.id === id);
        // Representatives follow the spacing rule, and urgent people are already in front.
        if (!moving || moving.kind === 'rep' || moving.priority_reason) throw new AppError('APPT_STATE_INVALID', { detail: 'not_movable' });
        const others = line.filter((r) => r !== moving && r.kind !== 'rep' && !r.priority_reason);
        const at = after ? others.findIndex((r) => r.source === after.source && r.id === after.id) : -1;
        if (after && at < 0) throw new AppError('RESOURCE_NOT_FOUND');
        const key = (i: number) => (others[i] ? sortKey(others[i], settings.queue_mode) : null);
        const [before, behind] = [key(at), key(at + 1)];
        const order = before === null ? (behind ?? 1) - 1 : behind === null ? before + 1 : (before + behind) / 2;
        tx.set(visits.dayLock(db, doctorId, date), { updated_at: new Date().toISOString() });
        tx.update(db.collection(collectionFor(source)).doc(id), { queue_order: order, updated_at: new Date().toISOString() });
      });
      await writeAuditLog(db, auth, { action: 'QUEUE_ORDER_CHANGED', resourceType: source === 'appointment' ? 'appointment' : 'queue_entry', resourceId: id });
      res.status(200).json(await queueOf(db, doctorId, date));
    } catch (err) {
      next(err);
    }
  });

  /** What the patient sees: their own place and time, and nothing about the others. */
  router.get('/appointments/:appointmentId/queue', requirePermission('appointment:manage:self'), validate({ params: AppointmentIdParamSchema }), async (_req, res, next) => {
    try {
      const { appointmentId } = res.locals.validated!.params as { appointmentId: string };
      const db = requireDb(deps);
      const a = (await db.collection(COLLECTIONS.appointments).doc(appointmentId).get()).data() as AppointmentDoc | undefined;
      if (!a || a.patient_id !== res.locals.auth!.userId) throw new AppError('RESOURCE_NOT_FOUND');
      const q = a.date === cairoDate() ? await queueOf(db, a.doctor_id, a.date) : null;
      const me = q?.items.find((i) => i.id === a.id);
      res.status(200).json({
        status: a.status, queue_number: a.queue_number, ahead_of_you: me?.position ? me.position - 1 + (q!.now_serving ? 1 : 0) : null, eta: me?.eta ?? null, wait_minutes: me?.wait_minutes ?? null,
        now_serving_number: q?.now_serving?.queue_number ?? null, must_move: a.must_move ?? false,
      });
    } catch (err) {
      next(err);
    }
  });

  // ── Settings ───────────────────────────────────────────────────────────────────────────────

  async function settingsResponse(db: Firestore, doctorId: string, canEdit: boolean) {
    const [settings, schedule, user] = await Promise.all([clinicSettings(db, doctorId), scheduleOf(db, doctorId), db.collection(COLLECTIONS.users).doc(doctorId).get()]);
    return {
      settings,
      doctor: { id: doctorId, full_name: (user.data() as UserDoc | undefined)?.full_name ?? schedule?.doctor_name ?? '', specialty_code: schedule?.specialty_code ?? null, fee_egp: schedule?.fee_egp ?? null },
      can_edit: canEdit,
    };
  }
  router.get('/clinic/settings', queueDesk, async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      res.status(200).json(await settingsResponse(requireDb(deps), clinicOf(auth), auth.permissions.has('clinic:manage')));
    } catch (err) {
      next(err);
    }
  });
  router.put('/clinic/settings', owner, validate({ body: ClinicSettingsInputSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const body = res.locals.validated!.body as ClinicSettings;
      const db = requireDb(deps);
      await db.collection(COLLECTIONS.clinicSettings).doc(auth.userId).set({ ...body, id: auth.userId, updated_at: new Date().toISOString() });
      await writeAuditLog(db, auth, { action: 'CLINIC_SETTINGS_UPDATED', resourceType: 'clinic_settings', resourceId: auth.userId, metadata: { queue_mode: body.queue_mode, has_ipa: body.instapay_ipa !== null } });
      res.status(200).json(await settingsResponse(db, auth.userId, true));
    } catch (err) {
      next(err);
    }
  });

  // ── Leave ──────────────────────────────────────────────────────────────────────────────────

  /** People who still come on a closed day. Those who were already asked to move are not counted again. */
  async function affectedBy(db: Firestore, leave: ClinicLeaveDoc, which: 'waiting' | 'asked' | 'all' = 'waiting'): Promise<AppointmentDoc[]> {
    const snap = await db.collection(COLLECTIONS.appointments).where('doctor_id', '==', leave.doctor_id).where('status', 'in', ['booked', 'checked_in']).get();
    return snap.docs.map((d) => d.data() as AppointmentDoc).filter((a) => (which === 'all' || (a.must_move === true) === (which === 'asked')) && leaveAt([leave], new Date(a.starts_at)) !== null);
  }
  async function leaveDtos(db: Firestore, doctorId: string) {
    const today = cairoDate();
    const leaves = (await activeLeaves(db, doctorId)).filter((l) => l.date_to >= today).sort((a, b) => a.date_from.localeCompare(b.date_from));
    return Promise.all(
      leaves.map(async (l) => ({
        id: l.id, date_from: l.date_from, date_to: l.date_to, part: l.part, from_time: l.from_time, reason: l.reason, created_by_role: l.created_by_role, created_at: l.created_at,
        affected: (await affectedBy(db, l)).length,
      })),
    );
  }

  router.get('/clinic/leaves', leaveDesk, async (_req, res, next) => {
    try {
      res.status(200).json({ data: await leaveDtos(requireDb(deps), clinicOf(res.locals.auth!)) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/clinic/leaves', leaveDesk, once, validate({ body: LeaveInputSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const body = res.locals.validated!.body as { date_from: string; date_to: string; part: ClinicLeaveDoc['part']; reason?: string };
      const today = cairoDate();
      if (body.date_to < today || body.date_from > addDays(today, 365)) throw new AppError('VALIDATION_FAILED', { detail: 'date_out_of_range' });
      const db = requireDb(deps);
      const leave: ClinicLeaveDoc = {
        id: randomUUID(), doctor_id: clinicOf(auth), date_from: body.date_from, date_to: body.date_to, part: body.part, reason: body.reason ?? null, active: true,
        from_time: body.part === 'emergency' && body.date_from === today ? cairoTime(new Date()) : null, created_by: auth.userId, created_by_role: auth.role, created_at: new Date().toISOString(),
      };
      await db.collection(COLLECTIONS.clinicLeaves).doc(leave.id).set(leave);
      await writeAuditLog(db, auth, { action: 'CLINIC_LEAVE_ADDED', resourceType: 'clinic_leave', resourceId: leave.id, metadata: { part: leave.part, date_from: leave.date_from, date_to: leave.date_to } });
      res.status(201).json({ data: await leaveDtos(db, leave.doctor_id) });
    } catch (err) {
      next(err);
    }
  });

  const loadLeave = async (db: Firestore, id: string, doctorId: string): Promise<ClinicLeaveDoc> => {
    const leave = (await db.collection(COLLECTIONS.clinicLeaves).doc(id).get()).data() as ClinicLeaveDoc | undefined;
    if (!leave?.active || leave.doctor_id !== doctorId) throw new AppError('RESOURCE_NOT_FOUND');
    return leave;
  };

  router.delete('/clinic/leaves/:leaveId', leaveDesk, validate({ params: LeaveIdParamSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { leaveId } = res.locals.validated!.params as { leaveId: string };
      const db = requireDb(deps);
      const leave = await loadLeave(fresh(db), leaveId, clinicOf(auth));
      const batch = db.batch();
      batch.update(db.collection(COLLECTIONS.clinicLeaves).doc(leaveId), { active: false });
      // The doctor comes after all, so these people can keep their time.
      for (const a of (await affectedBy(fresh(db), leave, 'asked')).slice(0, 400)) batch.update(db.collection(COLLECTIONS.appointments).doc(a.id), { must_move: false });
      await batch.commit();
      await writeAuditLog(db, auth, { action: 'CLINIC_LEAVE_REMOVED', resourceType: 'clinic_leave', resourceId: leaveId });
      res.status(200).json({ data: await leaveDtos(db, leave.doctor_id) });
    } catch (err) {
      next(err);
    }
  });

  /** One click for everybody who is booked on the closed days: choose another time, or the money back. */
  router.post('/clinic/leaves/:leaveId/resolve', leaveDesk, once, validate({ params: LeaveIdParamSchema, body: ResolveLeaveRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { leaveId } = res.locals.validated!.params as { leaveId: string };
      const { action } = res.locals.validated!.body as { action: 'reschedule' | 'refund' };
      const db = requireDb(deps);
      const doctorId = clinicOf(auth);
      const leave = await loadLeave(fresh(db), leaveId, doctorId);
      // Somebody who was asked to move and did not can still get the money back.
      const people = await affectedBy(fresh(db), leave, action === 'refund' ? 'all' : 'waiting');
      let refunds = 0;
      for (const a of people) {
        if (action === 'refund') {
          const v = await visits.setStatus(auth, { source: 'appointment', id: a.id }, 'cancelled', { kind: 'doctor', id: doctorId });
          await visits.afterClinicChange(auth, 'appointment', v);
          if (v.payment_status === 'REFUND_PENDING' || v.payment_status === 'REFUNDED') refunds += 1;
          continue;
        }
        await db.collection(COLLECTIONS.appointments).doc(a.id).update({ must_move: true, status: 'booked', queue_number: null, queue_order: null, updated_at: new Date().toISOString() });
        await enqueueOutboxNotification(db, { user_id: a.patient_id, channel: 'push', template: 'appointment_must_move', payload: { appointment_id: a.id } });
      }
      await writeAuditLog(db, auth, { action: 'CLINIC_LEAVE_RESOLVED', resourceType: 'clinic_leave', resourceId: leaveId, metadata: { action, handled: people.length, refunds } });
      res.status(200).json({ handled: people.length, refunds_opened: refunds });
    } catch (err) {
      next(err);
    }
  });

  // ── Team and dashboard ─────────────────────────────────────────────────────────────────────

  router.get('/clinic/team', owner, async (_req, res, next) => {
    try {
      res.status(200).json({ data: (await listTeam(deps, res.locals.auth!.userId, 'secretary')).map(toMember) });
    } catch (err) {
      next(err);
    }
  });
  router.post('/clinic/team', owner, once, validate({ body: CreateSecretaryRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const body = res.locals.validated!.body as { full_name: string; email: string; phone?: string; password: string; permissions: StaffPermission[] };
      const member = await addMember(deps, auth, { role: 'secretary', employerId: auth.userId, facilityId: auth.facilityIds[0] ?? null, ...body });
      res.status(201).json(toMember(member));
    } catch (err) {
      next(err);
    }
  });
  router.patch('/clinic/team/:staffId', owner, validate({ params: StaffIdParamSchema, body: UpdateStaffRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { staffId } = res.locals.validated!.params as { staffId: string };
      const body = res.locals.validated!.body as { active?: boolean; permissions?: StaffPermission[] };
      res.status(200).json(toMember(await updateMember(deps, auth, auth.userId, staffId, body, SECRETARY_MAY)));
    } catch (err) {
      next(err);
    }
  });

  router.get('/clinic/dashboard', owner, async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const db = requireDb(deps);
      const today = cairoDate();
      const [queue, revenue, open, leaves, team, formulary] = await Promise.all([
        queueOf(db, auth.userId, today),
        visits.payments.cashUp('doctor', auth.userId, addDays(today, -6), today),
        visits.payments.query().where('payee_id', '==', auth.userId).where('needs_desk', '==', true).limit(300).get(),
        leaveDtos(db, auth.userId),
        listTeam(deps, auth.userId, 'secretary'),
        db.collection(COLLECTIONS.formularies).doc(auth.userId).get(),
      ]);
      const waiting = open.docs.map((d) => d.data() as PaymentDoc);
      res.status(200).json({
        date: today, counts: queue.counts, revenue, to_verify: waiting.filter((p) => p.transfers.some((t) => t.status === 'pending')).length,
        open_disputes: waiting.filter((p) => p.status === 'DISPUTED').length, refunds_to_send: waiting.filter((p) => p.refunds.some((r) => r.status === 'pending')).length,
        upcoming_leaves: leaves, secretaries: team.filter((s) => s.active).length, formulary_items: ((formulary.data() as { items?: unknown[] } | undefined)?.items ?? []).length,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
