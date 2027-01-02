import { z } from 'zod';
import { ClockTimeSchema, AppointmentStatusSchema } from './appointments.js';
import { DateSchema, DocIdSchema, TimestampSchema } from './common.js';
import { CashUpResponseSchema, InstapayLinkSchema, IpaSchema, PaymentStatusSchema } from './payments.js';
import { EgyptMobileSchema, GeoPointSchema, PostalAddressSchema } from './profile.js';

export const VisitTypeSchema = z.enum(['new', 'follow_up']);
export type VisitType = z.infer<typeof VisitTypeSchema>;
/** What can stand in the clinic's queue. `rep` is a visit of a medical representative. */
export const QueueKindSchema = z.enum(['new', 'follow_up', 'rep']);
export type QueueKind = z.infer<typeof QueueKindSchema>;

export const ClinicSettingsInputSchema = z
  .object({
    queue_mode: z.enum(['fcfs', 'time_slot']),
    minutes: z
      .object({
        new: z.number().int().min(5).max(90),
        follow_up: z.number().int().min(5).max(60),
        rep: z.number().int().min(2).max(30),
      })
      .strict(),
    /** One medical representative after this many patients. */
    rep_every: z.number().int().min(1).max(20),
    follow_up_fee_egp: z.number().int().min(0).max(10_000),
    follow_up_days: z.number().int().min(3).max(30),
    /** Follow-up visits for one examination. 0 means that the clinic offers none. */
    follow_up_limit: z.number().int().min(0).max(5).default(1),
    instapay_ipa: IpaSchema.nullable(),
    instapay_phone: EgyptMobileSchema.nullable(),
    instapay_link: InstapayLinkSchema.nullable().default(null),
    /** An InstaPay booking that stays unpaid gives its time back when the payment window ends. */
    prepay_required: z.boolean(),
    clinic_name: z.string().trim().max(120).nullable(),
    clinic_address: PostalAddressSchema.nullable(),
  })
  .strict();
export const ClinicSettingsSchema = z
  .object({
    queue_mode: z.enum(['fcfs', 'time_slot']),
    minutes: z.object({ new: z.number(), follow_up: z.number(), rep: z.number() }).strict(),
    rep_every: z.number().int(),
    follow_up_fee_egp: z.number(),
    follow_up_days: z.number().int(),
    follow_up_limit: z.number().int(),
    instapay_ipa: z.string().nullable(),
    instapay_phone: z.string().nullable(),
    instapay_link: z.string().nullable(),
    prepay_required: z.boolean(),
    clinic_name: z.string().nullable(),
    clinic_address: z
      .object({
        governorate: z.string(),
        district: z.string(),
        street: z.string(),
        building: z.string(),
        floor: z.string(),
        apartment: z.string(),
        landmark: z.string(),
        geo: GeoPointSchema.nullable(),
      })
      .strict()
      .nullable(),
  })
  .strict();
export type ClinicSettings = z.infer<typeof ClinicSettingsSchema>;
export const ClinicSettingsResponseSchema = z
  .object({
    settings: ClinicSettingsSchema,
    doctor: z.object({ id: DocIdSchema, full_name: z.string(), specialty_code: z.string().nullable(), fee_egp: z.number().nullable() }).strict(),
    can_edit: z.boolean(),
  })
  .strict();

export const QueueItemSchema = z
  .object({
    id: DocIdSchema,
    source: z.enum(['appointment', 'entry']),
    kind: QueueKindSchema,
    status: AppointmentStatusSchema,
    name: z.string(),
    company: z.string().nullable(),
    product: z.string().nullable(),
    starts_at: TimestampSchema.nullable(),
    queue_number: z.number().int().nullable(),
    priority: z.boolean(),
    priority_reason: z.string().nullable(),
    must_move: z.boolean(),
    minutes: z.number().int(),
    fee_egp: z.number(),
    payment: z.object({ id: DocIdSchema, status: PaymentStatusSchema }).strict().nullable(),
    /** Place in the line: 0 is with the doctor now, null is finished or not here. */
    position: z.number().int().nullable(),
    eta: TimestampSchema.nullable(),
    wait_minutes: z.number().int().nullable(),
  })
  .strict();
export type QueueItem = z.infer<typeof QueueItemSchema>;
export const ClinicQueueResponseSchema = z
  .object({
    date: DateSchema,
    mode: z.enum(['fcfs', 'time_slot']),
    /** The clinic is closed today or from now on. */
    closed: z.object({ part: z.string(), reason: z.string().nullable() }).strict().nullable(),
    now_serving: QueueItemSchema.nullable(),
    items: z.array(QueueItemSchema),
    counts: z
      .object({
        waiting: z.number().int(),
        new: z.number().int(),
        follow_up: z.number().int(),
        rep: z.number().int(),
        done: z.number().int(),
        expected: z.number().int(),
      })
      .strict(),
    /** When the doctor is likely to finish with everybody on the list. */
    ends_at: TimestampSchema.nullable(),
  })
  .strict();
export type ClinicQueueResponse = z.infer<typeof ClinicQueueResponseSchema>;
export const ClinicDateQuerySchema = z.object({ date: DateSchema.optional() }).strict();

export const AddWalkInRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    phone: EgyptMobileSchema.optional(),
    visit_type: VisitTypeSchema.default('new'),
    /** Takes this exact time as well, so that nobody can book it in the app. */
    starts_at: TimestampSchema.optional(),
    priority_reason: z.string().trim().min(5).max(200).optional(),
  })
  .strict();
export const AddRepRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    company: z.string().trim().max(120).optional(),
    product: z.string().trim().max(120).optional(),
  })
  .strict();
export const QueueItemParamSchema = z.object({ source: z.enum(['appointment', 'entry']), id: DocIdSchema }).strict();
export const SetQueueStatusRequestSchema = z
  .object({ status: z.enum(['checked_in', 'in_consultation', 'completed', 'no_show', 'cancelled']) })
  .strict();
export const SetPriorityRequestSchema = z
  .object({ urgent: z.boolean(), reason: z.string().trim().min(5).max(200).optional() })
  .strict()
  .refine((v) => !v.urgent || v.reason !== undefined, { message: 'reason required', path: ['reason'] });
export const MoveInQueueRequestSchema = z
  .object({ after: z.object({ source: z.enum(['appointment', 'entry']), id: DocIdSchema }).strict().nullable() })
  .strict();

export const MyQueueResponseSchema = z
  .object({
    status: AppointmentStatusSchema,
    queue_number: z.number().int().nullable(),
    ahead_of_you: z.number().int().nullable(),
    eta: TimestampSchema.nullable(),
    wait_minutes: z.number().int().nullable(),
    now_serving_number: z.number().int().nullable(),
    must_move: z.boolean(),
  })
  .strict();

export const LeaveInputSchema = z
  .object({
    date_from: DateSchema,
    date_to: DateSchema,
    part: z.enum(['full', 'morning', 'evening', 'emergency']),
    reason: z.string().trim().max(200).optional(),
  })
  .strict()
  .refine((v) => v.date_from <= v.date_to, { message: 'End is before start', path: ['date_to'] });
export const LeaveSchema = z
  .object({
    id: DocIdSchema,
    date_from: DateSchema,
    date_to: DateSchema,
    part: z.enum(['full', 'morning', 'evening', 'emergency']),
    from_time: ClockTimeSchema.nullable(),
    reason: z.string().nullable(),
    created_by_role: z.string(),
    created_at: TimestampSchema,
    affected: z.number().int().nonnegative(),
  })
  .strict();
export const LeavesResponseSchema = z.object({ data: z.array(LeaveSchema) }).strict();
export const LeaveIdParamSchema = z.object({ leaveId: DocIdSchema }).strict();
export const ResolveLeaveRequestSchema = z.object({ action: z.enum(['reschedule', 'refund']) }).strict();
export const ResolveLeaveResponseSchema = z
  .object({ handled: z.number().int(), refunds_opened: z.number().int() })
  .strict();

export const StaffPermissionSchema = z.enum(['dispense', 'orders', 'inventory', 'cash', 'queue', 'leave', 'payments']);
export type StaffPermission = z.infer<typeof StaffPermissionSchema>;
export const CreateSecretaryRequestSchema = z
  .object({
    full_name: z.string().trim().min(3).max(120),
    email: z.string().trim().toLowerCase().email().max(254),
    phone: EgyptMobileSchema.optional(),
    password: z.string().min(8).max(128),
    permissions: z.array(z.enum(['queue', 'leave', 'payments'])).min(1).default(['queue', 'leave', 'payments']),
  })
  .strict();
export const UpdateStaffRequestSchema = z
  .object({ active: z.boolean(), permissions: z.array(StaffPermissionSchema) })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'At least one field must be provided');
export const StaffIdParamSchema = z.object({ staffId: DocIdSchema }).strict();
export const StaffMemberSchema = z
  .object({
    id: DocIdSchema,
    role: z.enum(['secretary', 'pharmacy_staff']),
    full_name: z.string(),
    email: z.string().nullable(),
    active: z.boolean(),
    permissions: z.array(StaffPermissionSchema),
    license_number: z.string().nullable(),
    created_at: TimestampSchema,
  })
  .strict();
export type StaffMember = z.infer<typeof StaffMemberSchema>;
export const StaffListResponseSchema = z.object({ data: z.array(StaffMemberSchema) }).strict();

export const ClinicDashboardResponseSchema = z
  .object({
    date: DateSchema,
    counts: ClinicQueueResponseSchema.shape.counts,
    revenue: CashUpResponseSchema,
    to_verify: z.number().int(),
    open_disputes: z.number().int(),
    refunds_to_send: z.number().int(),
    upcoming_leaves: z.array(LeaveSchema),
    secretaries: z.number().int(),
    formulary_items: z.number().int(),
  })
  .strict();

export const FormularyItemInputSchema = z
  .object({
    /** A medicine of the catalogue; null for one the doctor typed in. */
    drug_id: DocIdSchema.nullable(),
    brand_name: z.string().trim().min(2).max(120),
    active_ingredient: z.string().trim().max(160).default(''),
    company: z.string().trim().max(120).default(''),
    form: z.string().trim().max(40).default(''),
    strength: z.string().trim().max(60).default(''),
    default_dose: z.string().trim().max(120).default(''),
    default_frequency: z.string().trim().max(40).default(''),
    default_days: z.number().int().min(1).max(365).nullable().default(null),
    notes: z.string().trim().max(400).default(''),
    rep_name: z.string().trim().max(120).default(''),
    rep_phone: z.string().trim().max(30).default(''),
    favorite: z.boolean().default(false),
  })
  .strict();
export type FormularyItemInput = z.infer<typeof FormularyItemInputSchema>;
export const FormularyItemSchema = z
  .object({
    id: DocIdSchema,
    drug_id: DocIdSchema.nullable(),
    brand_name: z.string(),
    active_ingredient: z.string(),
    company: z.string(),
    form: z.string(),
    strength: z.string(),
    default_dose: z.string(),
    default_frequency: z.string(),
    default_days: z.number().int().nullable(),
    notes: z.string(),
    rep_name: z.string(),
    rep_phone: z.string(),
    favorite: z.boolean(),
    price_egp: z.number().nullable(),
    category: z.string().nullable(),
    created_at: TimestampSchema,
  })
  .strict();
export type FormularyItem = z.infer<typeof FormularyItemSchema>;
export const FormularyResponseSchema = z.object({ data: z.array(FormularyItemSchema) }).strict();
export const FormularyIdParamSchema = z.object({ itemId: DocIdSchema }).strict();
export const DrugBrowseQuerySchema = z
  .object({
    by: z.enum(['ingredient', 'company', 'category', 'form']),
    value: z.string().trim().min(1).max(120).optional(),
    query: z.string().trim().max(80).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export const DrugBrowseResponseSchema = z
  .object({
    groups: z.array(z.object({ value: z.string(), count: z.number().int() }).strict()),
    data: z.array(
      z
        .object({
          id: DocIdSchema,
          brand_name: z.string(),
          brand_name_ar: z.string(),
          active_ingredient: z.string(),
          company: z.string().nullable(),
          category: z.string().nullable(),
          form: z.string(),
          strength: z.string(),
          price_egp: z.number().nullable(),
        })
        .strict(),
    ),
  })
  .strict();

export const PatientTimelineResponseSchema = z
  .object({
    mine: z.array(z.lazy(() => TimelineVisitSchema)),
    all: z.array(z.lazy(() => TimelineVisitSchema)),
    /** What changed between the last two visits to this doctor. */
    comparison: z
      .object({
        previous_at: TimestampSchema,
        latest_at: TimestampSchema,
        days_between: z.number().int(),
        new_diagnoses: z.array(z.string()),
        gone_diagnoses: z.array(z.string()),
        started_medicines: z.array(z.string()),
        stopped_medicines: z.array(z.string()),
      })
      .strict()
      .nullable(),
    other_doctors_medicines: z.array(
      z.object({ name: z.string(), doctor: z.string(), until: DateSchema.nullable(), rx_number: z.string().nullable() }).strict(),
    ),
  })
  .strict();
export const TimelineVisitSchema = z
  .object({
    id: DocIdSchema,
    at: TimestampSchema,
    doctor_id: DocIdSchema,
    doctor_name: z.string(),
    specialty_code: z.string().nullable(),
    facility_name: z.string(),
    mine: z.boolean(),
    summary: z.string().nullable(),
    diagnoses: z.array(z.string()),
    medicines: z.array(z.object({ name: z.string(), dose: z.string(), days: z.number().int() }).strict()),
  })
  .strict();
export type TimelineVisit = z.infer<typeof TimelineVisitSchema>;
