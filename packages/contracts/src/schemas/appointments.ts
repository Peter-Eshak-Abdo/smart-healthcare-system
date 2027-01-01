import { z } from 'zod';
import { DateSchema, DocIdSchema, LocalizedTextSchema, TimestampSchema } from './common.js';

export const AppointmentStatusSchema = z.enum([
  'booked',
  'checked_in',
  'in_consultation',
  'completed',
  'cancelled',
  'no_show',
]);
export type AppointmentStatus = z.infer<typeof AppointmentStatusSchema>;

/** `HH:MM` on the clinic's wall clock (Africa/Cairo). */
export const ClockTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM');

export const ScheduleWindowSchema = z
  .object({
    /** 0 = Sunday … 6 = Saturday. */
    weekday: z.number().int().min(0).max(6),
    start: ClockTimeSchema,
    end: ClockTimeSchema,
  })
  .strict()
  .refine((w) => w.start < w.end, { message: 'end must be after start', path: ['end'] });
export type ScheduleWindow = z.infer<typeof ScheduleWindowSchema>;

export const DoctorScheduleInputSchema = z
  .object({
    facility_id: DocIdSchema,
    accepting_bookings: z.boolean(),
    slot_minutes: z.number().int().min(10).max(60).multipleOf(5),
    fee_egp: z.number().int().min(0).max(10_000),
    weekly: z.array(ScheduleWindowSchema).max(21),
    closed_dates: z.array(DateSchema).max(60).default([]),
  })
  .strict()
  .refine(
    ({ weekly }) =>
      weekly.every((a, i) =>
        weekly.every((b, j) => i >= j || a.weekday !== b.weekday || a.end <= b.start || b.end <= a.start),
      ),
    { message: 'Working hours on the same day overlap', path: ['weekly'] },
  );
export type DoctorScheduleInput = z.infer<typeof DoctorScheduleInputSchema>;

export const DoctorScheduleResponseSchema = z
  .object({
    schedule: DoctorScheduleInputSchema.nullable(),
    facilities: z.array(z.object({ id: DocIdSchema, name: z.string() }).strict()),
    /** Bookings that already exist but fall outside these hours; the doctor has to handle them. */
    conflicting_appointments: z.number().int().nonnegative(),
  })
  .strict();

export const DoctorSearchQuerySchema = z
  .object({
    query: z.string().trim().min(2).max(80).optional(),
    specialty: z.string().trim().max(64).optional(),
    governorate: z.string().trim().max(64).optional(),
    max_fee_egp: z.coerce.number().int().min(0).max(10_000).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const DoctorListingSchema = z
  .object({
    id: DocIdSchema,
    full_name: z.string(),
    specialty: z.object({ code: z.string(), name: LocalizedTextSchema }).strict().nullable(),
    facility: z.object({ id: DocIdSchema, name: z.string(), address: z.string().nullable() }).strict(),
    governorate: z.string().nullable(),
    fee_egp: z.number().int().nonnegative(),
    slot_minutes: z.number().int().positive(),
  })
  .strict();
export type DoctorListing = z.infer<typeof DoctorListingSchema>;

export const DoctorSearchResponseSchema = z
  .object({
    data: z.array(DoctorListingSchema),
    /** Values that currently have at least one bookable doctor, for the filter menus. */
    facets: z
      .object({
        specialties: z.array(z.object({ code: z.string(), name: LocalizedTextSchema }).strict()),
        governorates: z.array(z.string()),
      })
      .strict(),
  })
  .strict();

export const DoctorIdParamSchema = z.object({ doctorId: DocIdSchema }).strict();

export const DoctorSlotsQuerySchema = z
  .object({ from: DateSchema.optional(), days: z.coerce.number().int().min(1).max(14).default(7) })
  .strict();

/** Whether this patient may book a follow-up (استشارة) with one doctor, and if not, why. */
export const FollowUpEligibilitySchema = z
  .object({
    eligible: z.boolean(),
    reason: z.enum(['no_exam', 'exam_not_completed', 'expired', 'already_used', 'not_offered']).nullable(),
    lastExamDate: DateSchema.nullable(),
    /** The last day for a follow-up visit. */
    validUntil: DateSchema.nullable(),
    remainingDays: z.number().int().nonnegative(),
    alreadyUsed: z.boolean(),
    windowDays: z.number().int(),
  })
  .strict();
export type FollowUpEligibility = z.infer<typeof FollowUpEligibilitySchema>;
export const FollowUpQuerySchema = z.object({ doctorId: DocIdSchema }).strict();

export const DoctorSlotsResponseSchema = z
  .object({
    doctor: DoctorListingSchema,
    days: z.array(z.object({ date: DateSchema, slots: z.array(TimestampSchema) }).strict()),
    visit_types: z.array(
      z.object({ type: z.enum(['new', 'follow_up']), fee_egp: z.number(), minutes: z.number().int(), available: z.boolean() }).strict(),
    ),
    follow_up: FollowUpEligibilitySchema,
  })
  .strict();

export const BookAppointmentRequestSchema = z
  .object({
    doctor_id: DocIdSchema,
    starts_at: TimestampSchema,
    reason: z.string().trim().max(500).optional(),
    /** Lets this doctor open the record for 24 hours, starting when the consultation starts. */
    share_record: z.boolean().default(false),
    visit_type: z.enum(['new', 'follow_up']).default('new'),
  })
  .strict();

export const RescheduleAppointmentRequestSchema = z.object({ starts_at: TimestampSchema }).strict();
export const SetVisitTypeRequestSchema = z.object({ visit_type: z.enum(['new', 'follow_up']) }).strict();

export const AppointmentIdParamSchema = z.object({ appointmentId: DocIdSchema }).strict();

export const AppointmentDtoSchema = z
  .object({
    id: DocIdSchema,
    status: AppointmentStatusSchema,
    starts_at: TimestampSchema,
    ends_at: TimestampSchema,
    doctor: z.object({ id: DocIdSchema, full_name: z.string(), specialty_code: z.string().nullable() }).strict(),
    facility: z.object({ name: z.string(), address: z.string().nullable() }).strict(),
    fee_egp: z.number().int().nonnegative(),
    reason: z.string().nullable(),
    share_record: z.boolean(),
    queue_number: z.number().int().positive().nullable(),
    /** People who will be seen first. Null unless the patient has checked in and is waiting. */
    ahead_of_you: z.number().int().nonnegative().nullable(),
    cancelled_by: z.enum(['patient', 'doctor']).nullable(),
    visit_type: z.enum(['new', 'follow_up']),
    payment: z.object({ id: DocIdSchema, status: z.string() }).strict().nullable(),
    /** The clinic closed this day: the patient has to choose another time or cancel for a full refund. */
    must_move: z.boolean(),
  })
  .strict();
export type AppointmentDto = z.infer<typeof AppointmentDtoSchema>;

export const MyAppointmentsResponseSchema = z.object({ data: z.array(AppointmentDtoSchema) }).strict();

export const DoctorDayQuerySchema = z.object({ date: DateSchema.optional() }).strict();

export const DoctorAppointmentDtoSchema = AppointmentDtoSchema.pick({
  id: true,
  status: true,
  starts_at: true,
  ends_at: true,
  reason: true,
  share_record: true,
  queue_number: true,
  cancelled_by: true,
})
  .extend({
    patient: z.object({ id: DocIdSchema, full_name: z.string() }).strict(),
    /** The doctor may open the patient's record right now. */
    record_open: z.boolean(),
  })
  .strict();
export type DoctorAppointmentDto = z.infer<typeof DoctorAppointmentDtoSchema>;

export const DoctorDayResponseSchema = z
  .object({ date: DateSchema, data: z.array(DoctorAppointmentDtoSchema) })
  .strict();

export const SetAppointmentStatusRequestSchema = z
  .object({ status: z.enum(['checked_in', 'in_consultation', 'completed', 'no_show', 'cancelled']) })
  .strict();

export const AppointmentStatusResponseSchema = z
  .object({
    id: DocIdSchema,
    status: AppointmentStatusSchema,
    queue_number: z.number().int().positive().nullable(),
  })
  .strict();
