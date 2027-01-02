import type {
  AppointmentDto,
  DoctorAppointmentDto,
  DoctorListing,
  DoctorScheduleInput,
  LocalizedText,
  VisitType,
} from '@smarthealth/contracts';
import {
  AppointmentIdParamSchema,
  BookAppointmentRequestSchema,
  DoctorDayQuerySchema,
  DoctorIdParamSchema,
  DoctorScheduleInputSchema,
  DoctorSearchQuerySchema,
  DoctorSlotsQuerySchema,
  FollowUpQuerySchema,
  RescheduleAppointmentRequestSchema,
  SetAppointmentStatusRequestSchema,
  SetVisitTypeRequestSchema,
} from '@smarthealth/contracts';
import { Router } from 'express';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { randomUUID } from 'node:crypto';
import type { AppDeps } from '../../app-deps.js';
import { fresh } from '../../firebase/cached-firestore.js';
import {
  enqueueOutboxNotification,
  getActiveDoctorGrant,
  requireDb,
} from '../../firebase/firestore-helpers.js';
import {
  COLLECTIONS,
  type AppointmentDoc,
  type DoctorScheduleDoc,
  type FacilityDoc,
  type ClinicLeaveDoc,
  type PractitionerDoc,
  type QueueEntryDoc,
  type UserDoc,
} from '../../firebase/firestore-types.js';
import { requirePermission } from '../../middleware/authorize.js';
import { idempotencyMiddleware } from '../../middleware/idempotency.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import type { AuthLocals } from '../../security/auth-context.js';
import { requireFacilityMembership } from '../../security/facility-membership.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { addDays, cairoDate } from '../../shared/cairo-time.js';
import { AppError } from '../../shared/errors.js';
import { activeLeaves, clinicOf, clinicSettings, leaveAt } from '../clinic/settings.js';
import { waitingLine } from '../clinic/queue.js';
import { createVisits, HOLDS_SLOT, type NextStatus } from '../clinic/visits.js';
import * as engine from '../payments/engine.js';
import type { PaymentDoc } from '../payments/engine.js';
import { actorOf } from '../payments/service.js';
import { assertFollowUp, followUpOf } from './follow-up.js';
import { overlaps, slotsOn } from './slots.js';

const BOOKING_HORIZON_DAYS = 60;
/** Three hundred documents: kept in Redis too, because the free server forgets everything whenever it sleeps. */
const DIRECTORY_KEY = 'doctors:directory:v1';
const DIRECTORY_SECONDS = 6 * 3600;
const MIN_NOTICE_MS = 30 * 60_000;
const MAX_ACTIVE_BOOKINGS = 5;
const REMINDER_BEFORE_MS = 2 * 3_600_000;

/** Ignores letter variants people type interchangeably (أ/ا, ة/ه, ى/ي), diacritics and "د.". */
function foldName(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u064B-\u0652\u0300-\u036f\u0654\u0655]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/(^|\s)(د|dr)\.?\s*(?=\S)/g, '$1')
    .trim();
}

export function appointmentRoutes(deps: AppDeps): Router {
  const router = Router();
  const visits = createVisits(deps);
  let directory: { until: number; rows: DoctorListing[] } | null = null;
  let directoryVersion = 0;

  const reasonAad = (id: string) => aad('appointments', 'reason_enc', id);
  const readReason = (a: AppointmentDoc) =>
    a.reason_enc ? deps.fieldCipher.decrypt(a.reason_enc, reasonAad(a.id)) : null;

  async function specialtyNames(db: Firestore): Promise<Map<string, LocalizedText>> {
    const snap = await db.collection(COLLECTIONS.specialtiesReference).get();
    return new Map(
      snap.docs.map((d) => {
        const s = d.data() as { name_en: string; name_ar: string };
        return [d.id, { en: s.name_en, ar: s.name_ar }];
      }),
    );
  }

  const toListing = (s: DoctorScheduleDoc, names: Map<string, LocalizedText>): DoctorListing => ({
    id: s.id,
    full_name: s.doctor_name,
    specialty: s.specialty_code
      ? {
          code: s.specialty_code,
          name: names.get(s.specialty_code) ?? { en: s.specialty_code, ar: s.specialty_code },
        }
      : null,
    facility: { id: s.facility_id, name: s.facility_name, address: s.facility_address },
    governorate: s.governorate,
    fee_egp: s.fee_egp,
    slot_minutes: s.slot_minutes,
  });

  async function loadDirectory(db: Firestore): Promise<DoctorListing[]> {
    if (directory && directory.until > Date.now()) return directory.rows;
    const version = directoryVersion;
    const keep = (rows: DoctorListing[]) => {
      if (version === directoryVersion) directory = { until: Date.now() + DIRECTORY_SECONDS * 1000, rows };
      return rows;
    };
    const stored = await deps.redis.get(DIRECTORY_KEY).catch(() => null);
    if (stored) return keep(JSON.parse(stored) as DoctorListing[]);
    const [snap, names] = await Promise.all([
      db.collection(COLLECTIONS.doctorSchedules).where('accepting_bookings', '==', true).limit(1000).get(),
      specialtyNames(db),
    ]);
    const rows = snap.docs
      .map((d) => toListing(d.data() as DoctorScheduleDoc, names))
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'));
    if (version === directoryVersion) {
      await deps.redis.set(DIRECTORY_KEY, JSON.stringify(rows), 'EX', DIRECTORY_SECONDS).catch(() => undefined);
    }
    return keep(rows);
  }

  /** A licence can be suspended after the doctor published their hours. */
  async function mayPractise(db: Firestore, doctorId: string): Promise<boolean> {
    const [u, p] = await Promise.all([
      db.collection(COLLECTIONS.users).doc(doctorId).get(),
      db.collection(COLLECTIONS.practitioners).doc(doctorId).get(),
    ]);
    const user = u.data() as UserDoc | undefined;
    const practitioner = p.data() as PractitionerDoc | undefined;
    return (
      user?.status === 'active' &&
      practitioner?.practitioner_type === 'doctor' &&
      practitioner.license_status === 'verified' &&
      practitioner.license_expires_at.slice(0, 10) >= cairoDate()
    );
  }

  async function loadBookable(db: Firestore, doctorId: string): Promise<DoctorScheduleDoc> {
    const snap = await db.collection(COLLECTIONS.doctorSchedules).doc(doctorId).get();
    const schedule = snap.data() as DoctorScheduleDoc | undefined;
    if (!schedule?.accepting_bookings || !(await mayPractise(db, doctorId))) {
      throw new AppError('RESOURCE_NOT_FOUND', { detail: 'doctor_not_bookable' });
    }
    return schedule;
  }

  /** The requested instant must be exactly one of the doctor's slots, soon enough and not too soon. */
  function resolveSlot(schedule: DoctorScheduleDoc, startsAt: string, leaves: readonly ClinicLeaveDoc[]) {
    const at = new Date(startsAt);
    const date = cairoDate(at);
    const now = Date.now();
    if (at.getTime() < now + MIN_NOTICE_MS) throw new AppError('APPT_NOT_AVAILABLE', { detail: 'too_soon' });
    if (date > addDays(cairoDate(), BOOKING_HORIZON_DAYS)) {
      throw new AppError('APPT_NOT_AVAILABLE', { detail: 'too_far_ahead' });
    }
    if (!slotsOn(schedule, date).some((s) => s.getTime() === at.getTime())) {
      throw new AppError('APPT_NOT_AVAILABLE', { detail: 'outside_working_hours' });
    }
    if (leaveAt(leaves, at)) throw new AppError('APPT_NOT_AVAILABLE', { detail: 'clinic_closed' });
    return {
      date,
      starts_at: at.toISOString(),
      ends_at: new Date(at.getTime() + schedule.slot_minutes * 60_000).toISOString(),
      reminder_at: new Date(Math.max(now, at.getTime() - REMINDER_BEFORE_MS)).toISOString(),
    };
  }

  /**
   * Reads everything that could clash with `slot`. Both lock documents are read here and written by
   * `writeLocks`, so two people taking the same slot, or one person taking two overlapping ones,
   * collide in Firestore: one transaction wins and the other re-runs and sees the winner.
   */
  async function assertFree(
    db: Firestore,
    tx: Transaction,
    who: { doctorId: string; patientId: string; ignoreId?: string },
    slot: ReturnType<typeof resolveSlot>,
  ) {
    const lockRefs = [`d_${who.doctorId}_${slot.date}`, `p_${who.patientId}`].map((id) =>
      db.collection(COLLECTIONS.bookingLocks).doc(id),
    );
    for (const ref of lockRefs) await tx.get(ref);
    const appointments = db.collection(COLLECTIONS.appointments);
    const [doctorDay, walkIns, mine] = await Promise.all([
      tx.get(appointments.where('doctor_id', '==', who.doctorId).where('date', '==', slot.date)),
      tx.get(db.collection(COLLECTIONS.queueEntries).where('doctor_id', '==', who.doctorId).where('date', '==', slot.date)),
      tx.get(appointments.where('patient_id', '==', who.patientId).where('status', 'in', [...HOLDS_SLOT])),
    ]);
    const active = (rows: typeof doctorDay) =>
      rows.docs
        .map((d) => d.data() as AppointmentDoc)
        .filter((a) => HOLDS_SLOT.has(a.status) && a.id !== who.ignoreId);

    const seated = walkIns.docs
      .map((d) => d.data() as QueueEntryDoc)
      .flatMap((e) => (HOLDS_SLOT.has(e.status) && e.starts_at && e.ends_at ? [{ starts_at: e.starts_at, ends_at: e.ends_at }] : []));
    if ([...active(doctorDay), ...seated].some((a) => overlaps(a, slot))) throw new AppError('APPT_SLOT_TAKEN');
    const upcoming = active(mine).filter((a) => a.ends_at > new Date().toISOString());
    if (upcoming.some((a) => overlaps(a, slot))) throw new AppError('APPT_PATIENT_CONFLICT');
    if (upcoming.length >= MAX_ACTIVE_BOOKINGS) throw new AppError('APPT_LIMIT_REACHED');
    const at = new Date().toISOString();
    return () => lockRefs.forEach((ref) => tx.set(ref, { updated_at: at }));
  }

  async function toDto(db: Firestore, a: AppointmentDoc): Promise<AppointmentDto> {
    let ahead: number | null = null;
    if (a.status === 'checked_in' && a.date === cairoDate()) {
      const [day, settings] = await Promise.all([visits.readDay(db, a.doctor_id, a.date), clinicSettings(db, a.doctor_id)]);
      const rows = visits.toRows(day);
      ahead = rows.filter((r) => r.status === 'in_consultation').length + Math.max(0, waitingLine(rows, settings).findIndex((r) => r.id === a.id));
    }
    return {
      id: a.id,
      status: a.status,
      starts_at: a.starts_at,
      ends_at: a.ends_at,
      doctor: { id: a.doctor_id, full_name: a.doctor_name, specialty_code: a.specialty_code },
      facility: { name: a.facility_name, address: a.facility_address },
      fee_egp: a.fee_egp,
      reason: readReason(a),
      share_record: a.share_record,
      queue_number: a.queue_number,
      ahead_of_you: ahead,
      cancelled_by: a.cancelled_by,
      visit_type: a.visit_type ?? 'new',
      payment: a.payment_id && a.payment_status ? { id: a.payment_id, status: a.payment_status } : null,
      must_move: a.must_move ?? false,
    };
  }

  /** The price of a visit, and whether this patient may book it. */
  async function visitPrice(db: Firestore, schedule: DoctorScheduleDoc, patientId: string, type: VisitType, date: string, ignoreId?: string): Promise<number> {
    if (type === 'new') return schedule.fee_egp;
    const settings = await clinicSettings(db, schedule.id);
    assertFollowUp(await followUpOf(fresh(db), { doctorId: schedule.id, patientId, ignoreId }, settings), date);
    return settings.follow_up_fee_egp;
  }

  router.get(
    '/doctors',
    requirePermission('appointment:manage:self'),
    validate({ query: DoctorSearchQuerySchema }),
    async (_req, res, next) => {
      try {
        const q = res.locals.validated!.query as {
          query?: string;
          specialty?: string;
          governorate?: string;
          max_fee_egp?: number;
          limit: number;
        };
        const db = requireDb(deps);
        const all = await loadDirectory(db);
        const words = q.query ? foldName(q.query).split(/\s+/) : [];
        const matches = all.filter((d) => {
          if (q.specialty && d.specialty?.code !== q.specialty) return false;
          if (q.governorate && d.governorate !== q.governorate) return false;
          if (q.max_fee_egp !== undefined && d.fee_egp > q.max_fee_egp) return false;
          const text = foldName(
            [d.full_name, d.facility.name, d.specialty?.name.ar, d.specialty?.name.en].join(' '),
          );
          return words.every((w) => text.includes(w));
        });
        const page: DoctorListing[] = [];
        for (let i = 0; i < matches.length && page.length < q.limit; i += q.limit) {
          const batch = matches.slice(i, i + q.limit);
          const ok = await Promise.all(batch.map((d) => mayPractise(db, d.id)));
          page.push(...batch.filter((_, n) => ok[n]));
        }
        const specialties = new Map(all.flatMap((d) => (d.specialty ? [[d.specialty.code, d.specialty] as const] : [])));
        res.status(200).json({
          data: page.slice(0, q.limit),
          facets: {
            specialties: [...specialties.values()],
            governorates: [...new Set(all.flatMap((d) => d.governorate ?? []))].sort((a, b) => a.localeCompare(b, 'ar')),
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/doctors/:doctorId/slots',
    requirePermission('appointment:manage:self'),
    validate({ params: DoctorIdParamSchema, query: DoctorSlotsQuerySchema }),
    async (_req, res, next) => {
      try {
        const { doctorId } = res.locals.validated!.params as { doctorId: string };
        const q = res.locals.validated!.query as { from?: string; days: number };
        const db = requireDb(deps);
        const schedule = await loadBookable(db, doctorId);
        const today = cairoDate();
        const from = q.from && q.from > today ? q.from : today;
        const last = addDays(today, BOOKING_HORIZON_DAYS);
        const dates = Array.from({ length: q.days }, (_, i) => addDays(from, i)).filter((d) => d <= last);

        const auth = res.locals.auth!;
        const [leaves, settings, entries] = await Promise.all([
          activeLeaves(db, doctorId),
          clinicSettings(db, doctorId),
          dates.length ? db.collection(COLLECTIONS.queueEntries).where('doctor_id', '==', doctorId).where('date', 'in', dates).get() : null,
        ]);
        const seated = (entries?.docs ?? [])
          .map((d) => d.data() as QueueEntryDoc)
          .flatMap((e) => (HOLDS_SLOT.has(e.status) && e.starts_at && e.ends_at ? [{ starts_at: e.starts_at, ends_at: e.ends_at }] : []));
        const followUp = await followUpOf(db, { doctorId, patientId: auth.userId }, settings);
        const taken = dates.length
          ? (
              await db
                .collection(COLLECTIONS.appointments)
                .where('doctor_id', '==', doctorId)
                .where('date', 'in', dates)
                .get()
            ).docs
              .map((d) => d.data() as AppointmentDoc)
              .filter((a) => HOLDS_SLOT.has(a.status))
          : [];
        const earliest = Date.now() + MIN_NOTICE_MS;
        const length = schedule.slot_minutes * 60_000;
        res.status(200).json({
          doctor: toListing(schedule, await specialtyNames(db)),
          days: dates.map((date) => ({
            date,
            slots: slotsOn(schedule, date)
              .filter((s) => s.getTime() >= earliest && !leaveAt(leaves, s))
              .map((s) => ({
                starts_at: s.toISOString(),
                ends_at: new Date(s.getTime() + length).toISOString(),
              }))
              .filter((s) => ![...taken, ...seated].some((a) => overlaps(a, s)))
              .map((s) => s.starts_at),
          })),
          visit_types: [
            { type: 'new', fee_egp: schedule.fee_egp, minutes: settings.minutes.new, available: true },
            { type: 'follow_up', fee_egp: settings.follow_up_fee_egp, minutes: settings.minutes.follow_up, available: followUp.eligible },
          ],
          follow_up: followUp,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/appointments/followup-eligibility',
    requirePermission('appointment:manage:self'),
    validate({ query: FollowUpQuerySchema }),
    async (_req, res, next) => {
      try {
        const { doctorId } = res.locals.validated!.query as { doctorId: string };
        const db = requireDb(deps);
        res.status(200).json(await followUpOf(db, { doctorId, patientId: res.locals.auth!.userId }, await clinicSettings(db, doctorId)));
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/appointments', requirePermission('appointment:manage:self'), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const db = requireDb(deps);
      const snap = await db
        .collection(COLLECTIONS.appointments)
        .where('patient_id', '==', auth.userId)
        .orderBy('starts_at', 'desc')
        .limit(100)
        .get();
      const data = await Promise.all(snap.docs.map((d) => toDto(db, d.data() as AppointmentDoc)));
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/appointments',
    requirePermission('appointment:manage:self'),
    idempotencyMiddleware(deps.redis, { required: true }),
    validate({ body: BookAppointmentRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const body = res.locals.validated!.body as {
          doctor_id: string;
          starts_at: string;
          reason?: string;
          share_record: boolean;
          visit_type: VisitType;
        };
        const db = requireDb(deps);
        const schedule = await loadBookable(fresh(db), body.doctor_id);
        // The right to a follow-up comes before the time and the money.
        const fee = await visitPrice(db, schedule, auth.userId, body.visit_type, cairoDate(new Date(body.starts_at)));
        const slot = resolveSlot(schedule, body.starts_at, await activeLeaves(fresh(db), schedule.id));
        const rules = body.visit_type === 'follow_up' ? await clinicSettings(db, schedule.id) : null;
        const id = randomUUID();
        const now = new Date().toISOString();
        const doc: AppointmentDoc = {
          id,
          patient_id: auth.userId,
          patient_name: auth.fullName,
          doctor_id: schedule.id,
          doctor_name: schedule.doctor_name,
          specialty_code: schedule.specialty_code,
          facility_id: schedule.facility_id,
          facility_name: schedule.facility_name,
          facility_address: schedule.facility_address,
          fee_egp: fee,
          visit_type: body.visit_type,
          ...slot,
          status: 'booked',
          reason_enc: body.reason ? deps.fieldCipher.encrypt(body.reason, reasonAad(id)) : null,
          share_record: body.share_record,
          queue_number: null,
          cancelled_by: null,
          created_at: now,
          updated_at: now,
        };
        await db.runTransaction(async (tx) => {
          const who = { doctorId: schedule.id, patientId: auth.userId };
          const writeLocks = await assertFree(db, tx, who, slot);
          // Again inside the lock: two requests at once must not use one examination twice.
          if (rules) assertFollowUp(await followUpOf(db, who, rules, tx), slot.date);
          writeLocks();
          tx.create(db.collection(COLLECTIONS.appointments).doc(id), doc);
        });
        await writeAuditLog(db, auth, {
          action: 'APPOINTMENT_BOOKED',
          resourceType: 'appointment',
          resourceId: id,
          patientId: auth.userId,
          metadata: { doctor_id: schedule.id, facility_id: schedule.facility_id, share_record: body.share_record },
        });
        await enqueueOutboxNotification(
          db,
          { user_id: auth.userId, channel: 'push', template: 'appointment_booked', payload: { appointment_id: id } },
          { user_id: schedule.id, channel: 'push', template: 'appointment_new', payload: { appointment_id: id } },
        );
        res.status(201).json(await toDto(db, doc));
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/appointments/:appointmentId/reschedule',
    requirePermission('appointment:manage:self'),
    validate({ params: AppointmentIdParamSchema, body: RescheduleAppointmentRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { appointmentId } = res.locals.validated!.params as { appointmentId: string };
        const { starts_at } = res.locals.validated!.body as { starts_at: string };
        const db = requireDb(deps);
        const ref = db.collection(COLLECTIONS.appointments).doc(appointmentId);
        const current = (await ref.get()).data() as AppointmentDoc | undefined;
        if (!current || current.patient_id !== auth.userId) throw new AppError('RESOURCE_NOT_FOUND');
        const schedule = await loadBookable(fresh(db), current.doctor_id);
        const slot = resolveSlot(schedule, starts_at, await activeLeaves(fresh(db), schedule.id));
        // A follow-up stays within its days, unless the clinic gave it or closed the day itself.
        if (current.visit_type === 'follow_up' && !current.follow_up_granted && !current.must_move) {
          await visitPrice(db, schedule, auth.userId, 'follow_up', slot.date, appointmentId);
        }

        const updated = await db.runTransaction(async (tx) => {
          const fresh = (await tx.get(ref)).data() as AppointmentDoc;
          if (fresh.status !== 'booked') {
            throw new AppError('APPT_STATE_INVALID', { detail: `${fresh.status}_to_booked` });
          }
          const writeLocks = await assertFree(
            db,
            tx,
            { doctorId: current.doctor_id, patientId: auth.userId, ignoreId: appointmentId },
            slot,
          );
          const patch = {
            ...slot,
            facility_id: schedule.facility_id,
            facility_name: schedule.facility_name,
            facility_address: schedule.facility_address,
            // The price that was agreed stays when a payment has started, and for a follow-up visit.
            fee_egp: fresh.payment_id || fresh.visit_type === 'follow_up' ? fresh.fee_egp : schedule.fee_egp,
            must_move: false,
            updated_at: new Date().toISOString(),
          };
          writeLocks();
          tx.update(ref, patch);
          return { ...fresh, ...patch };
        });
        await writeAuditLog(db, auth, {
          action: 'APPOINTMENT_RESCHEDULED',
          resourceType: 'appointment',
          resourceId: appointmentId,
          patientId: auth.userId,
          metadata: { from: current.starts_at, to: updated.starts_at },
        });
        await enqueueOutboxNotification(db, {
          user_id: current.doctor_id,
          channel: 'push',
          template: 'appointment_moved',
          payload: { appointment_id: appointmentId },
        });
        res.status(200).json(await toDto(db, updated));
      } catch (err) {
        next(err);
      }
    },
  );

  for (const [path, status] of [
    ['cancel', 'cancelled'],
    ['check-in', 'checked_in'],
  ] as const) {
    router.post(
      `/appointments/:appointmentId/${path}`,
      requirePermission('appointment:manage:self'),
      validate({ params: AppointmentIdParamSchema }),
      async (_req, res, next) => {
        try {
          const { appointmentId } = res.locals.validated!.params as { appointmentId: string };
          const db = requireDb(deps);
          const auth = res.locals.auth!;
          const a = (await visits.setStatus(auth, { source: 'appointment', id: appointmentId }, status, { kind: 'patient', id: auth.userId })) as AppointmentDoc;
          if (status === 'cancelled') {
            await enqueueOutboxNotification(db, {
              user_id: a.doctor_id,
              channel: 'push',
              template: 'appointment_cancelled_by_patient',
              payload: { appointment_id: a.id },
            });
          }
          res.status(200).json(await toDto(db, a));
        } catch (err) {
          next(err);
        }
      },
    );
  }

  /** Changes between an examination and a follow-up visit. A payment that exists follows the new price. */
  router.post(
    '/appointments/:appointmentId/visit-type',
    validate({ params: AppointmentIdParamSchema, body: SetVisitTypeRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const atDesk = auth.permissions.has('clinic:queue');
        if (!atDesk && !auth.permissions.has('appointment:manage:self')) throw new AppError('RBAC_FORBIDDEN');
        const { appointmentId } = res.locals.validated!.params as { appointmentId: string };
        const { visit_type } = res.locals.validated!.body as { visit_type: VisitType };
        const db = requireDb(deps);
        const ref = db.collection(COLLECTIONS.appointments).doc(appointmentId);
        const current = (await ref.get()).data() as AppointmentDoc | undefined;
        if (!current || (atDesk ? current.doctor_id !== clinicOf(auth) : current.patient_id !== auth.userId)) throw new AppError('RESOURCE_NOT_FOUND');
        const schedule = (await db.collection(COLLECTIONS.doctorSchedules).doc(current.doctor_id).get()).data() as DoctorScheduleDoc | undefined;
        if (!schedule) throw new AppError('RESOURCE_NOT_FOUND', { detail: 'doctor_not_bookable' });
        // The clinic may decide for itself; a patient needs a recent examination.
        const fee =
          atDesk && visit_type === 'follow_up'
            ? (await clinicSettings(db, current.doctor_id)).follow_up_fee_egp
            : await visitPrice(db, schedule, current.patient_id, visit_type, current.date, appointmentId);
        const rules = !atDesk && visit_type === 'follow_up' ? await clinicSettings(db, current.doctor_id) : null;
        let money: { before: PaymentDoc; after: PaymentDoc } | null = null;
        const updated = await db.runTransaction(async (tx) => {
          const a = (await tx.get(ref)).data() as AppointmentDoc;
          const lock = db.collection(COLLECTIONS.bookingLocks).doc(`p_${a.patient_id}`);
          if (rules) {
            await tx.get(lock);
            assertFollowUp(await followUpOf(db, { doctorId: a.doctor_id, patientId: a.patient_id, ignoreId: a.id }, rules, tx), a.date);
          }
          if (a.status !== 'booked' && !(atDesk && a.status === 'checked_in')) throw new AppError('APPT_STATE_INVALID', { detail: `${a.status}_type_fixed` });
          const p = a.payment_id ? ((await tx.get(visits.payments.ref(a.payment_id))).data() as PaymentDoc | undefined) : undefined;
          const ipa = p ? await visits.payments.savedRefundIpa(p) : null;
          const patch = { visit_type, follow_up_granted: atDesk && visit_type === 'follow_up', fee_egp: fee, updated_at: new Date().toISOString() };
          const after = { ...a, ...patch };
          tx.update(ref, patch);
          if (rules) tx.set(lock, { updated_at: patch.updated_at });
          if (p) {
            const subject = visits.payments.toSubject('appointment', a.id, after);
            const change = engine.reprice(p, { due_pt: subject.due_pt, breakdown: subject.breakdown, reason: 'visit_type_changed', refund_ipa_enc: ipa }, new Date());
            const saved = visits.payments.saveTx(tx, p, change, actorOf(auth), null);
            money = { before: p, after: saved };
            after.payment_status = saved.status;
          }
          return after;
        });
        const m = money as { before: PaymentDoc; after: PaymentDoc } | null;
        if (m) await visits.payments.afterChange(m.before, m.after);
        await writeAuditLog(db, auth, {
          action: 'APPOINTMENT_TYPE_CHANGED', resourceType: 'appointment', resourceId: appointmentId, patientId: updated.patient_id, metadata: { visit_type, by_clinic: atDesk },
        });
        res.status(200).json(await toDto(db, updated));
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/doctor/appointments',
    requirePermission('appointment:manage:clinic'),
    validate({ query: DoctorDayQuerySchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { date = cairoDate() } = res.locals.validated!.query as { date?: string };
        const db = requireDb(deps);
        const snap = await db
          .collection(COLLECTIONS.appointments)
          .where('doctor_id', '==', auth.userId)
          .where('date', '==', date)
          .get();
        const rows = snap.docs
          .map((d) => d.data() as AppointmentDoc)
          .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
        const data: DoctorAppointmentDto[] = await Promise.all(
          rows.map(async (a) => ({
            id: a.id,
            status: a.status,
            starts_at: a.starts_at,
            ends_at: a.ends_at,
            reason: readReason(a),
            share_record: a.share_record,
            queue_number: a.queue_number,
            cancelled_by: a.cancelled_by,
            patient: { id: a.patient_id, full_name: a.patient_name },
            record_open: (await getActiveDoctorGrant(db, a.patient_id, auth.userId)) !== null,
          })),
        );
        await writeAuditLog(db, auth, {
          action: 'APPOINTMENT_DAY_READ',
          resourceType: 'appointment',
          metadata: { date, count: data.length },
        });
        res.status(200).json({ date, data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/doctor/appointments/:appointmentId/status',
    requirePermission('appointment:manage:clinic'),
    validate({ params: AppointmentIdParamSchema, body: SetAppointmentStatusRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { appointmentId } = res.locals.validated!.params as { appointmentId: string };
        const { status } = res.locals.validated!.body as { status: NextStatus };
        const a = (await visits.setStatus(auth, { source: 'appointment', id: appointmentId }, status, { kind: 'doctor', id: auth.userId })) as AppointmentDoc;
        await visits.afterClinicChange(auth, 'appointment', a);
        res.status(200).json({ id: a.id, status: a.status, queue_number: a.queue_number });
      } catch (err) {
        next(err);
      }
    },
  );

  async function scheduleResponse(db: Firestore, auth: AuthLocals, schedule: DoctorScheduleDoc | undefined) {
    const facilities = await Promise.all(
      auth.facilityIds.map(async (id) => {
        const snap = await db.collection(COLLECTIONS.facilities).doc(id).get();
        return { id, name: (snap.data() as FacilityDoc | undefined)?.name ?? id };
      }),
    );
    let conflicts = 0;
    if (schedule) {
      const booked = await db
        .collection(COLLECTIONS.appointments)
        .where('doctor_id', '==', auth.userId)
        .where('status', '==', 'booked')
        .get();
      const now = new Date().toISOString();
      conflicts = booked.docs
        .map((d) => d.data() as AppointmentDoc)
        .filter(
          (a) => a.starts_at > now && !slotsOn(schedule, a.date).some((s) => s.toISOString() === a.starts_at),
        ).length;
    }
    return {
      schedule: schedule
        ? {
            facility_id: schedule.facility_id,
            accepting_bookings: schedule.accepting_bookings,
            slot_minutes: schedule.slot_minutes,
            fee_egp: schedule.fee_egp,
            weekly: schedule.weekly,
            closed_dates: schedule.closed_dates,
          }
        : null,
      facilities,
      conflicting_appointments: conflicts,
    };
  }

  router.get('/doctor/schedule', requirePermission('appointment:manage:clinic'), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const db = requireDb(deps);
      const snap = await db.collection(COLLECTIONS.doctorSchedules).doc(auth.userId).get();
      res.status(200).json(await scheduleResponse(db, auth, snap.data() as DoctorScheduleDoc | undefined));
    } catch (err) {
      next(err);
    }
  });

  router.put(
    '/doctor/schedule',
    requirePermission('appointment:manage:clinic'),
    validate({ body: DoctorScheduleInputSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const body = res.locals.validated!.body as DoctorScheduleInput;
        requireFacilityMembership(auth, body.facility_id);
        const db = requireDb(deps);
        const facility = (await db.collection(COLLECTIONS.facilities).doc(body.facility_id).get()).data() as
          | (FacilityDoc & { governorate?: string })
          | undefined;
        if (!facility) throw new AppError('RESOURCE_NOT_FOUND', { detail: 'facility_not_found' });
        const doc: DoctorScheduleDoc = {
          ...body,
          id: auth.userId,
          doctor_name: auth.fullName,
          specialty_code: auth.specialtyCode,
          facility_name: facility.name,
          facility_address: facility.address ?? null,
          governorate: facility.governorate ?? null,
          updated_at: new Date().toISOString(),
        };
        await db.collection(COLLECTIONS.doctorSchedules).doc(auth.userId).set(doc);
        directoryVersion += 1;
        directory = null;
        await deps.redis.del(DIRECTORY_KEY).catch(() => undefined);
        await writeAuditLog(db, auth, {
          action: 'DOCTOR_SCHEDULE_UPDATED',
          resourceType: 'doctor_schedule',
          resourceId: auth.userId,
          metadata: { accepting_bookings: body.accepting_bookings, windows: body.weekly.length },
        });
        res.status(200).json(await scheduleResponse(db, auth, doc));
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
