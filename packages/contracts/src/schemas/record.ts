import { z } from 'zod';
import { DateSchema, DocIdSchema, PrescriptionStatusSchema, TimestampSchema, UuidSchema } from './common.js';

/** What a person measures at home. Blood pressure is the only one with two numbers: `value` over `value2`. */
export const VitalKindSchema = z.enum(['bp', 'sugar', 'heart_rate', 'spo2', 'weight']);
export type VitalKind = z.infer<typeof VitalKindSchema>;
/** Only for sugar, because the same number means something else after a meal. */
export const SugarTimeSchema = z.enum(['fasting', 'after_meal', 'random']);
/** General limits for adults. Null: no limit applies (weight, or a person under 18). */
export const VitalLevelSchema = z.enum(['low', 'ok', 'high', 'urgent']);

const LIMITS: Record<VitalKind, [min: number, max: number]> = { bp: [50, 280], sugar: [20, 900], heart_rate: [20, 260], spo2: [40, 100], weight: [1, 400] };
export const AddVitalRequestSchema = z
  .object({
    kind: VitalKindSchema,
    value: z.number().finite(),
    value2: z.number().finite().min(30).max(180).nullable().default(null),
    sugar_time: SugarTimeSchema.nullable().default(null),
    /** When it was measured; now if left out. */
    at: TimestampSchema.optional(),
    note: z.string().trim().max(200).nullable().default(null),
  })
  .strict()
  .superRefine((v, ctx) => {
    const [min, max] = LIMITS[v.kind];
    if (v.value < min || v.value > max) ctx.addIssue({ code: 'custom', path: ['value'], message: `Between ${min} and ${max}` });
    if ((v.kind === 'bp') !== (v.value2 !== null)) ctx.addIssue({ code: 'custom', path: ['value2'], message: 'Blood pressure has two numbers, the others one' });
    else if (v.value2 !== null && v.value2 >= v.value) ctx.addIssue({ code: 'custom', path: ['value2'], message: 'The second number is the lower one' });
    if (v.kind !== 'sugar' && v.sugar_time !== null) ctx.addIssue({ code: 'custom', path: ['sugar_time'], message: 'Only for sugar' });
  });
export type AddVitalRequest = z.infer<typeof AddVitalRequestSchema>;

export const VitalDtoSchema = z
  .object({
    id: UuidSchema,
    kind: VitalKindSchema,
    value: z.number(),
    value2: z.number().nullable(),
    sugar_time: SugarTimeSchema.nullable(),
    at: TimestampSchema,
    note: z.string().nullable(),
    level: VitalLevelSchema.nullable(),
  })
  .strict();
export type VitalDto = z.infer<typeof VitalDtoSchema>;
export const VitalsQuerySchema = z.object({ days: z.coerce.number().int().min(7).max(365).default(90) }).strict();
/** Newest first. */
export const VitalsResponseSchema = z.object({ data: z.array(VitalDtoSchema) }).strict();
export const VitalIdParamSchema = z.object({ vitalId: UuidSchema }).strict();

export const LabFileTypeSchema = z.enum(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
export const LabExplanationSchema = z
  .object({
    summary: z.string(),
    abnormal_values: z.array(z.object({ test_name: z.string(), value: z.string(), status: z.enum(['high', 'low', 'critical', 'normal']), meaning: z.string() }).strict()),
    recommended_specialty_code: z.string(),
    next_steps: z.array(z.string()),
    /** False when no AI service could read the file, and the text is only general advice. */
    by_ai: z.boolean(),
    locale: z.enum(['ar', 'en']),
    at: TimestampSchema,
  })
  .strict();
export const LabReportDtoSchema = z
  .object({
    id: UuidSchema,
    title: z.string(),
    /** The day of the test, on the patient's word. */
    date: DateSchema,
    type: LabFileTypeSchema,
    size: z.number().int(),
    created_at: TimestampSchema,
    explanation: LabExplanationSchema.nullable(),
  })
  .strict();
export type LabReportDto = z.infer<typeof LabReportDtoSchema>;
/** The form beside the file (`file`, multipart). */
export const AddLabReportFormSchema = z.object({ title: z.string().trim().min(2).max(80), date: DateSchema }).strict();
export const LabReportsResponseSchema = z.object({ data: z.array(LabReportDtoSchema) }).strict();
export const LabReportIdParamSchema = z.object({ reportId: UuidSchema }).strict();
export const DoctorLabFileParamSchema = z.object({ patientId: DocIdSchema, reportId: UuidSchema }).strict();
export const ExplainLabReportRequestSchema = z.object({ locale: z.enum(['ar', 'en']).default('ar') }).strict();

/** What anybody who scans a printed prescription may know: no patient, no medicine, no diagnosis. */
export const RxCodeParamSchema = z.object({ code: z.string().regex(/^[A-Za-z0-9-]{1,128}_[a-f0-9]{24}$/) }).strict();
export const PublicRxResponseSchema = z
  .object({
    /** The code was made by us. */
    valid: z.boolean(),
    /** The prescription is exactly what the doctor signed (Ed25519). */
    signature_intact: z.boolean().nullable(),
    rx_number: z.string().nullable(),
    doctor_name: z.string().nullable(),
    specialty: z.string().nullable(),
    licence_number: z.string().nullable(),
    facility: z.string().nullable(),
    issued_at: TimestampSchema.nullable(),
    expires_at: TimestampSchema.nullable(),
    status: PrescriptionStatusSchema.nullable(),
    medicines: z.number().int().nullable(),
  })
  .strict();

/** One place where the account is signed in. */
export const SignInDtoSchema = z
  .object({ id: z.string(), device: z.string(), client: z.enum(['web', 'app']), signed_in_at: TimestampSchema, last_seen_at: TimestampSchema, current: z.boolean() })
  .strict();
export const SignInsResponseSchema = z.object({ data: z.array(SignInDtoSchema) }).strict();
export const SignInIdParamSchema = z.object({ signInId: z.string().regex(/^[a-f0-9]{32}$/) }).strict();
