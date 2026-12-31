import type {
  AppointmentDto,
  AppointmentStatus,
  DoctorAppointmentDto,
  DoctorListing,
  DoctorScheduleInput,
  LocalizedText,
} from '@smarthealth/contracts';
import {
  AppointmentIdParamSchema,
  BookAppointmentRequestSchema,
  DoctorDayQuerySchema,
  DoctorIdParamSchema,
  DoctorScheduleInputSchema,
  DoctorSearchQuerySchema,
  DoctorSlotsQuerySchema,
  RescheduleAppointmentRequestSchema,
  SetAppointmentStatusRequestSchema,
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
  type AccessGrantDoc,
  type AppointmentDoc,
  type DoctorScheduleDoc,
  type FacilityDoc,
  type PractitionerDoc,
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
import { overlaps, slotsOn } from './slots.js';

const BOOKING_HORIZON_DAYS = 60;
/** Three hundred documents: kept in Redis too, because the free server forgets everything whenever it sleeps. */
const DIRECTORY_KEY = 'doctors:directory:v1';
const DIRECTORY_SECONDS = 6 * 3600;
const MIN_NOTICE_MS = 30 * 60_000;
const MAX_ACTIVE_BOOKINGS = 5;
const REMINDER_BEFORE_MS = 2 * 3_600_000;
const RECORD_ACCESS_MS = 24 * 3_600_000;

const HOLDS_SLOT: ReadonlySet<AppointmentStatus> = new Set(['booked', 'checked_in', 'in_consultation']);

/** Which statuses each side may move an appointment to, and from where. */
const TRANSITIONS: Record<'checked_in' | 'in_consultation' | 'completed' | 'no_show' | 'cancelled', AppointmentStatus[]> = {
  checked_in: ['booked'],
  in_consultation: ['checked_in'],
  completed: ['in_consultation'],
  no_show: ['booked', 'checked_in'],
  cancelled: ['booked', 'checked_in'],
};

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
  function resolveSlot(schedule: DoctorScheduleDoc, startsAt: string) {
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
    const [doctorDay, mine] = await Promise.all([
      tx.get(appointments.where('doctor_id', '==', who.doctorId).where('date', '==', slot.date)),
      tx.get(appointments.where('patient_id', '==', who.patientId).where('status', 'in', [...HOLDS_SLOT])),
    ]);
    const active = (rows: typeof doctorDay) =>
      rows.docs
        .map((d) => d.data() as AppointmentDoc)
        .filter((a) => HOLDS_SLOT.has(a.status) && a.id !== who.ignoreId);

    if (active(doctorDay).some((a) => overlaps(a, slot))) throw new AppError('APPT_SLOT_TAKEN');
    const upcoming = active(mine).filter((a) => a.ends_at > new Date().toISOString());
    if (upcoming.some((a) => overlaps(a, slot))) throw new AppError('APPT_PATIENT_CONFLICT');
    if (upcoming.length >= MAX_ACTIVE_BOOKINGS) throw new AppError('APPT_LIMIT_REACHED');
    const at = new Date().toISOString();
    return () => lockRefs.forEach((ref) => tx.set(ref, { updated_at: at }));
  }

  async function toDto(db: Firestore, a: AppointmentDoc): Promise<AppointmentDto> {
    let ahead: number | null = null;
    if (a.status === 'checked_in' && a.date === cairoDate()) {
      const day = await db
        .collection(COLLECTIONS.appointments)
        .where('doctor_id', '==', a.doctor_id)
        .where('date', '==', a.date)
        .get();
      ahead = day.docs
        .map((d) => d.data() as AppointmentDoc)
        .filter(
          (o) =>
            o.status === 'in_consultation' ||
            (o.status === 'checked_in' && (o.queue_number ?? 0) < (a.queue_number ?? 0)),
        ).length;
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
    };
  }

  /** Moves one appointment to `next` for the patient or doctor it belongs to. */
  async function changeStatus(db: Firestore, auth: AuthLocals, id: string, next: keyof typeof TRANSITIONS) {
    const side = auth.role === 'doctor' ? 'doctor' : 'patient';
    const ref = db.collection(COLLECTIONS.appointments).doc(id);
    const updated = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const a = snap.data() as AppointmentDoc | undefined;
      // The same answer for "does not exist" and "not yours", so ids cannot be probed.
      if (!a || a[`${side}_id`] !== auth.userId) throw new AppError('RESOURCE_NOT_FOUND');
      if (!TRANSITIONS[next].includes(a.status)) {
        throw new AppError('APPT_STATE_INVALID', { detail: `${a.status}_to_${next}` });
      }
      const today = cairoDate();
      if (next !== 'cancelled' && next !== 'completed' && a.date !== today) {
        throw new AppError('APPT_STATE_INVALID', { detail: 'not_today' });
      }
      if (next === 'no_show' && a.starts_at > new Date().toISOString()) {
        throw new AppError('APPT_STATE_INVALID', { detail: 'not_started_yet' });
      }

      const patch: Partial<AppointmentDoc> = { status: next, updated_at: new Date().toISOString() };
      if (next === 'checked_in') {
        const lock = db.collection(COLLECTIONS.bookingLocks).doc(`d_${a.doctor_id}_${a.date}`);
        await tx.get(lock);
        const day = await tx.get(
          db.collection(COLLECTIONS.appointments).where('doctor_id', '==', a.doctor_id).where('date', '==', a.date),
        );
        patch.queue_number =
          Math.max(0, ...day.docs.map((d) => (d.data() as AppointmentDoc).queue_number ?? 0)) + 1;
        tx.set(lock, { updated_at: patch.updated_at });
      }
      if (next === 'cancelled') patch.cancelled_by = side;
      tx.update(ref, patch);
      return { ...a, ...patch };
    });
    await writeAuditLog(db, auth, {
      action: next === 'cancelled' ? 'APPOINTMENT_CANCELLED' : 'APPOINTMENT_STATUS_CHANGED',
      resourceType: 'appointment',
      resourceId: id,
      patientId: updated.patient_id,
      metadata: { status: next },
    });
    return updated;
  }

  /** The patient agreed to this at booking time; access starts only now and ends by itself. */
  async function openRecord(db: Firestore, auth: AuthLocals, a: AppointmentDoc): Promise<void> {
    const existing = await getActiveDoctorGrant(fresh(db), a.patient_id, auth.userId);
    if (existing?.scope === 'read_write') return;
    const now = Date.now();
    const grant: AccessGrantDoc = {
      id: randomUUID(),
      patient_id: a.patient_id,
      doctor_id: auth.userId,
      doctor_name: auth.fullName,
      facility_name: a.facility_name,
      grant_type: 'encounter',
      scope: 'read_write',
      status: 'active',
      granted_at: new Date(now).toISOString(),
      expires_at: new Date(now + RECORD_ACCESS_MS).toISOString(),
    };
    await db.collection(COLLECTIONS.accessGrants).doc(grant.id).set(grant);
    await writeAuditLog(db, auth, {
      action: 'ACCESS_GRANT_CREATED',
      resourceType: 'access_grant',
      resourceId: grant.id,
      patientId: a.patient_id,
      metadata: { grant_type: 'encounter', appointment_id: a.id, scope: 'read_write' },
    });
    await enqueueOutboxNotification(db, {
      user_id: a.patient_id,
      channel: 'push',
      template: 'access_grant_created',
      payload: { grant_id: grant.id },
    });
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
              .filter((s) => s.getTime() >= earliest)
              .map((s) => ({
                starts_at: s.toISOString(),
                ends_at: new Date(s.getTime() + length).toISOString(),
              }))
              .filter((s) => !taken.some((a) => overlaps(a, s)))
              .map((s) => s.starts_at),
          })),
        });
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
        };
        const db = requireDb(deps);
        const schedule = await loadBookable(fresh(db), body.doctor_id);
        const slot = resolveSlot(schedule, body.starts_at);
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
          fee_egp: schedule.fee_egp,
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
          const writeLocks = await assertFree(db, tx, { doctorId: schedule.id, patientId: auth.userId }, slot);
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
        const slot = resolveSlot(schedule, starts_at);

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
            fee_egp: schedule.fee_egp,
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
          const a = await changeStatus(db, res.locals.auth!, appointmentId, status);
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
        const { status } = res.locals.validated!.body as { status: keyof typeof TRANSITIONS };
        const db = requireDb(deps);
        const a = await changeStatus(db, auth, appointmentId, status);
        if (status === 'in_consultation' && a.share_record) await openRecord(db, auth, a);
        if (status === 'cancelled') {
          await enqueueOutboxNotification(db, {
            user_id: a.patient_id,
            channel: 'push',
            template: 'appointment_cancelled_by_clinic',
            payload: { appointment_id: a.id },
          });
        }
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
