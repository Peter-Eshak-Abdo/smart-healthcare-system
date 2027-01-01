import type { AdherenceDto, DoseDto, MedicationScheduleDto } from '@smarthealth/contracts';
import {
  CreateMedicationScheduleRequestSchema,
  DosesQuerySchema,
  MedicationScheduleIdParamSchema,
  PatchMedicationScheduleRequestSchema,
  RecordDoseRequestSchema,
  SnoozeDoseRequestSchema,
} from '@smarthealth/contracts';
import { Router } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import { randomUUID } from 'node:crypto';
import type { AppDeps } from '../../app-deps.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import {
  COLLECTIONS,
  type DoseLogDoc,
  type MedicationScheduleDoc,
  type PrescriptionItemDoc,
} from '../../firebase/firestore-types.js';
import { requirePermission } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { addDays, cairoDate } from '../../shared/cairo-time.js';
import { AppError } from '../../shared/errors.js';
import { adherence, DEFAULT_SNOOZE_MINUTES, dosesOn, nextDose, nextReminder, timesFor } from './schedule.js';

const MAX_SCHEDULES = 40;
const MISSED_AFTER_MS = 4 * 3_600_000;
const EARLY_MS = 4 * 3_600_000;
const ADHERENCE_DAYS = 7;

type Cipher = AppDeps['fieldCipher'];

function buildSchedule(
  cipher: Cipher,
  input: Pick<MedicationScheduleDoc, 'id' | 'patient_id' | 'times' | 'every_days' | 'start_date' | 'end_date' | 'prescription_item_id'> & {
    name: string;
    dose: string;
    /** Length of a prescribed course, counted from now. */
    course_days?: number;
  },
): MedicationScheduleDoc {
  const { name, dose, course_days, ...plan } = input;
  const now = new Date();
  const doc = {
    ...plan,
    times: [...plan.times].sort(),
    starts_at: now.toISOString(),
    ends_at: course_days ? new Date(now.getTime() + course_days * 86_400_000).toISOString() : null,
  };
  return {
    ...doc,
    name_enc: cipher.encrypt(name, aad('medication_schedules', 'name_enc', input.id)),
    dose_enc: cipher.encrypt(dose, aad('medication_schedules', 'dose_enc', input.id)),
    active: true,
    next_due_at: nextDose(doc, now),
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
  };
}

/**
 * Turns freshly dispensed prescription items into reminder schedules. Ids derive from the item, so a
 * second partial dispensing neither duplicates a schedule nor overwrites times the patient changed.
 */
export async function scheduleDispensedItems(
  db: Firestore,
  cipher: Cipher,
  patientId: string,
  items: Array<PrescriptionItemDoc & { dispensed_name: string }>,
): Promise<number> {
  let created = 0;
  const today = cairoDate();
  for (const item of items) {
    const times = timesFor(item);
    if (!times || item.patient_id !== patientId) continue;
    const id = `rx_${item.id}`;
    const ref = db.collection(COLLECTIONS.medicationSchedules).doc(id);
    if ((await ref.get()).exists) continue;
    await ref.set(
      buildSchedule(cipher, {
        id,
        patient_id: patientId,
        name: item.dispensed_name,
        dose: item.dose,
        times,
        every_days: item.frequency === 'weekly' ? 7 : 1,
        start_date: today,
        end_date: addDays(today, item.duration_days),
        course_days: item.duration_days,
        prescription_item_id: item.id,
      }),
    );
    created += 1;
  }
  return created;
}

export function medicationRoutes(deps: AppDeps): Router {
  const router = Router();
  const self = requirePermission('medication:manage:self');

  const readText = (s: MedicationScheduleDoc) => ({
    name: deps.fieldCipher.decrypt(s.name_enc, aad('medication_schedules', 'name_enc', s.id)),
    dose: deps.fieldCipher.decrypt(s.dose_enc, aad('medication_schedules', 'dose_enc', s.id)),
  });
  const toDto = (s: MedicationScheduleDoc): MedicationScheduleDto => ({
    id: s.id,
    ...readText(s),
    times: s.times,
    every_days: s.every_days,
    start_date: s.start_date,
    end_date: s.end_date,
    active: s.active,
    from_prescription: s.prescription_item_id !== null,
    remind: s.remind !== false,
    snooze_minutes: s.snooze_minutes ?? DEFAULT_SNOOZE_MINUTES,
  });
  const listMine = async (db: Firestore, patientId: string) =>
    (
      await db.collection(COLLECTIONS.medicationSchedules).where('patient_id', '==', patientId).limit(200).get()
    ).docs.map((d) => d.data() as MedicationScheduleDoc);

  async function requireMine(db: Firestore, id: string, patientId: string) {
    const ref = db.collection(COLLECTIONS.medicationSchedules).doc(id);
    const doc = (await ref.get()).data() as MedicationScheduleDoc | undefined;
    if (!doc || doc.patient_id !== patientId) throw new AppError('RESOURCE_NOT_FOUND');
    return { ref, doc };
  }

  router.get('/patients/me/medication-schedules', self, async (_req, res, next) => {
    try {
      const rows = await listMine(requireDb(deps), res.locals.auth!.userId);
      res.status(200).json({
        data: rows.sort((a, b) => Number(b.active) - Number(a.active) || b.created_at.localeCompare(a.created_at)).map(toDto),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/patients/me/medication-schedules',
    self,
    validate({ body: CreateMedicationScheduleRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const body = res.locals.validated!.body as {
          name: string;
          dose: string;
          times: string[];
          every_days: 1 | 7;
          start_date?: string;
          end_date: string | null;
        };
        const db = requireDb(deps);
        const start_date = body.start_date ?? cairoDate();
        if (body.end_date && body.end_date < start_date) {
          throw new AppError('VALIDATION_FAILED', { detail: 'end_date_before_start' });
        }
        if ((await listMine(db, auth.userId)).filter((s) => s.active).length >= MAX_SCHEDULES) {
          throw new AppError('VALIDATION_FAILED', { detail: 'too_many_schedules' });
        }
        const doc = buildSchedule(deps.fieldCipher, {
          ...body,
          id: randomUUID(),
          patient_id: auth.userId,
          start_date,
          prescription_item_id: null,
        });
        await db.collection(COLLECTIONS.medicationSchedules).doc(doc.id).set(doc);
        await writeAuditLog(db, auth, {
          action: 'MEDICATION_SCHEDULE_CREATED',
          resourceType: 'medication_schedule',
          resourceId: doc.id,
          patientId: auth.userId,
        });
        res.status(201).json(toDto(doc));
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/patients/me/medication-schedules/:scheduleId',
    self,
    validate({ params: MedicationScheduleIdParamSchema, body: PatchMedicationScheduleRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { scheduleId } = res.locals.validated!.params as { scheduleId: string };
        const body = res.locals.validated!.body as {
          times?: string[];
          active?: boolean;
          remind?: boolean;
          snooze_minutes?: number;
        };
        const db = requireDb(deps);
        const { ref, doc } = await requireMine(db, scheduleId, auth.userId);
        const merged = { ...doc, ...body, ...(body.times ? { times: [...body.times].sort() } : {}) };
        const patch = {
          times: merged.times,
          active: merged.active,
          remind: merged.remind !== false,
          snooze_minutes: merged.snooze_minutes ?? DEFAULT_SNOOZE_MINUTES,
          snoozed: null,
          next_due_at: nextReminder({ ...merged, snoozed: null }, new Date()),
          updated_at: new Date().toISOString(),
        };
        await ref.update(patch);
        await writeAuditLog(db, auth, {
          action: 'MEDICATION_SCHEDULE_UPDATED',
          resourceType: 'medication_schedule',
          resourceId: scheduleId,
          patientId: auth.userId,
          metadata: { fields: Object.keys(body) },
        });
        res.status(200).json(toDto({ ...doc, ...patch }));
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/patients/me/medication-schedules/:scheduleId',
    self,
    validate({ params: MedicationScheduleIdParamSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { scheduleId } = res.locals.validated!.params as { scheduleId: string };
        const db = requireDb(deps);
        const { ref } = await requireMine(db, scheduleId, auth.userId);
        await ref.delete();
        await writeAuditLog(db, auth, {
          action: 'MEDICATION_SCHEDULE_DELETED',
          resourceType: 'medication_schedule',
          resourceId: scheduleId,
          patientId: auth.userId,
        });
        res.status(204).end();
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/patients/me/doses', self, validate({ query: DosesQuerySchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { date = cairoDate() } = res.locals.validated!.query as { date?: string };
      const db = requireDb(deps);
      const [schedules, logs] = await Promise.all([
        listMine(db, auth.userId),
        db.collection(COLLECTIONS.doseLogs).where('patient_id', '==', auth.userId).where('date', '==', date).get(),
      ]);
      const answers = new Map(
        logs.docs.map((d) => {
          const l = d.data() as DoseLogDoc;
          return [`${l.schedule_id} ${l.due_at}`, l.status] as const;
        }),
      );
      const now = Date.now();
      const data: DoseDto[] = schedules
        .filter((s) => s.active)
        .flatMap((s) => {
          const text = readText(s);
          return dosesOn(s, date).map((due_at) => ({
            schedule_id: s.id,
            ...text,
            due_at,
            snoozed_until: s.snoozed?.due_at === due_at && Date.parse(s.snoozed.until) > now ? s.snoozed.until : null,
            status:
              answers.get(`${s.id} ${due_at}`) ??
              (Date.parse(due_at) + MISSED_AFTER_MS < now ? ('missed' as const) : ('due' as const)),
          }));
        })
        .sort((a, b) => a.due_at.localeCompare(b.due_at));
      res.status(200).json({ date, data });
    } catch (err) {
      next(err);
    }
  });

  router.put('/patients/me/doses', self, validate({ body: RecordDoseRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const body = res.locals.validated!.body as {
        schedule_id: string;
        due_at: string;
        status: 'taken' | 'skipped' | null;
      };
      const db = requireDb(deps);
      const { ref: mine, doc } = await requireMine(db, body.schedule_id, auth.userId);
      const due = new Date(body.due_at);
      const date = cairoDate(due);
      if (!dosesOn(doc, date).includes(due.toISOString())) {
        throw new AppError('VALIDATION_FAILED', { detail: 'no_such_dose' });
      }
      if (due.getTime() > Date.now() + EARLY_MS) {
        throw new AppError('VALIDATION_FAILED', { detail: 'dose_not_due_yet' });
      }
      const id = `${doc.id}_${due.getTime()}`;
      const ref = db.collection(COLLECTIONS.doseLogs).doc(id);
      if (body.status === null) {
        await ref.delete();
      } else {
        await ref.set({
          id,
          patient_id: auth.userId,
          schedule_id: doc.id,
          date,
          due_at: due.toISOString(),
          status: body.status,
          recorded_at: new Date().toISOString(),
        } satisfies DoseLogDoc);
      }
      // An answered dose must not ring again.
      if (doc.snoozed?.due_at === due.toISOString()) {
        await mine.update({ snoozed: null, next_due_at: nextReminder({ ...doc, snoozed: null }, new Date()) });
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/patients/me/doses/snooze',
    self,
    validate({ body: SnoozeDoseRequestSchema }),
    async (_req, res, next) => {
      try {
        const body = res.locals.validated!.body as { schedule_id: string; due_at: string; minutes?: number };
        const { ref, doc } = await requireMine(requireDb(deps), body.schedule_id, res.locals.auth!.userId);
        const due = new Date(body.due_at);
        if (!doc.active || !dosesOn(doc, cairoDate(due)).includes(due.toISOString())) {
          throw new AppError('VALIDATION_FAILED', { detail: 'no_such_dose' });
        }
        const now = new Date();
        if (due.getTime() > now.getTime() + EARLY_MS) {
          throw new AppError('VALIDATION_FAILED', { detail: 'dose_not_due_yet' });
        }
        const minutes = body.minutes ?? doc.snooze_minutes ?? DEFAULT_SNOOZE_MINUTES;
        const snoozed = { due_at: due.toISOString(), until: new Date(now.getTime() + minutes * 60_000).toISOString() };
        // Asking to be reminded again means a reminder, also when they are switched off for this medicine.
        await ref.update({ snoozed, next_due_at: nextReminder({ ...doc, snoozed }, now) });
        res.status(200).json({ snoozed_until: snoozed.until });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/patients/me/adherence', self, async (_req, res, next) => {
    try {
      const db = requireDb(deps);
      const patientId = res.locals.auth!.userId;
      const today = cairoDate();
      const dates = Array.from({ length: ADHERENCE_DAYS }, (_, i) => addDays(today, i - ADHERENCE_DAYS + 1));
      const [schedules, logs] = await Promise.all([
        listMine(db, patientId),
        db.collection(COLLECTIONS.doseLogs).where('patient_id', '==', patientId).where('date', 'in', dates).get(),
      ]);
      const answer: AdherenceDto = adherence(
        schedules.filter((s) => s.active),
        logs.docs.map((d) => d.data() as DoseLogDoc),
        dates,
        new Date(),
      );
      res.status(200).json(answer);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
