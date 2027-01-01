import { z } from 'zod';
import { ClockTimeSchema } from './appointments.js';
import { DateSchema, DocIdSchema, TimestampSchema } from './common.js';

const DoseTimesSchema = z
  .array(ClockTimeSchema)
  .min(1)
  .max(8)
  .refine((t) => new Set(t).size === t.length, 'Each time may appear once');

export const CreateMedicationScheduleRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    dose: z.string().trim().min(1).max(120),
    times: DoseTimesSchema,
    /** 1 = every day, 7 = once a week. */
    every_days: z.union([z.literal(1), z.literal(7)]).default(1),
    start_date: DateSchema.optional(),
    end_date: DateSchema.nullable().default(null),
  })
  .strict()
  .refine((v) => !v.end_date || !v.start_date || v.end_date >= v.start_date, {
    message: 'end_date must not be before start_date',
    path: ['end_date'],
  });

export const PatchMedicationScheduleRequestSchema = z
  .object({
    times: DoseTimesSchema,
    active: z.boolean(),
    /** Off: the medicine stays in the list and nobody is reminded. */
    remind: z.boolean(),
    snooze_minutes: z.number().int().min(5).max(120),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to change');

export const MedicationScheduleIdParamSchema = z.object({ scheduleId: DocIdSchema }).strict();

export const MedicationScheduleDtoSchema = z
  .object({
    id: DocIdSchema,
    name: z.string(),
    dose: z.string(),
    times: z.array(ClockTimeSchema),
    every_days: z.number().int(),
    start_date: DateSchema,
    end_date: DateSchema.nullable(),
    active: z.boolean(),
    from_prescription: z.boolean(),
    remind: z.boolean(),
    snooze_minutes: z.number().int(),
  })
  .strict();
export type MedicationScheduleDto = z.infer<typeof MedicationScheduleDtoSchema>;

export const MedicationSchedulesResponseSchema = z
  .object({ data: z.array(MedicationScheduleDtoSchema) })
  .strict();

export const DosesQuerySchema = z.object({ date: DateSchema.optional() }).strict();

export const DoseStatusSchema = z.enum(['due', 'taken', 'skipped', 'missed']);

export const DoseDtoSchema = z
  .object({
    schedule_id: DocIdSchema,
    name: z.string(),
    dose: z.string(),
    due_at: TimestampSchema,
    status: DoseStatusSchema,
    /** When the patient asked to be reminded again. */
    snoozed_until: TimestampSchema.nullable(),
  })
  .strict();
export type DoseDto = z.infer<typeof DoseDtoSchema>;

export const DosesResponseSchema = z.object({ date: DateSchema, data: z.array(DoseDtoSchema) }).strict();

export const RecordDoseRequestSchema = z
  .object({
    schedule_id: DocIdSchema,
    due_at: TimestampSchema,
    /** null takes back an earlier answer. */
    status: z.enum(['taken', 'skipped']).nullable(),
  })
  .strict();

export const SnoozeDoseRequestSchema = z
  .object({ schedule_id: DocIdSchema, due_at: TimestampSchema, minutes: z.number().int().min(5).max(120).optional() })
  .strict();
export const SnoozeDoseResponseSchema = z.object({ snoozed_until: TimestampSchema }).strict();

export const AdherenceResponseSchema = z
  .object({
    /** Oldest first, today last. `planned` counts only doses whose time has come. */
    days: z.array(
      z.object({ date: DateSchema, planned: z.number().int(), taken: z.number().int(), skipped: z.number().int() }).strict(),
    ),
    /** Full days in a row without a missed dose, today not counted against the patient. */
    streak: z.number().int(),
  })
  .strict();
export type AdherenceDto = z.infer<typeof AdherenceResponseSchema>;
