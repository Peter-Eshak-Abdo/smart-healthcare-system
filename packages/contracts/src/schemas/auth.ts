import { z } from 'zod';
import { normalizeNationalId } from '../egyptian-id.js';
import {
  AccountStatusSchema,
  BloodTypeSchema,
  LicenseStatusSchema,
  SexSchema,
  StepUpPurposeSchema,
  TimestampSchema,
  UuidSchema,
} from './common.js';

/** Roles that may self-register. `admin` is never self-service (seed / admin invite only). */
export const SelfRegisterRoleSchema = z.enum(['patient', 'doctor', 'pharmacist', 'paramedic']);
export type SelfRegisterRole = z.infer<typeof SelfRegisterRoleSchema>;

const PRACTITIONER_ROLES = new Set(['doctor', 'pharmacist', 'paramedic']);

export const RegisterAccountRequestSchema = z
  .object({
    role: SelfRegisterRoleSchema,
    email: z.string().trim().toLowerCase().email().max(254),
    /** E.164 (`+201001234567`) or local Egyptian mobile (`01001234567`); normalised server-side. */
    phone: z.string().trim().min(8).max(20),
    password: z.string().min(8).max(128),
    confirm_password: z.string().min(8).max(128),
    full_name: z.string().trim().min(2).max(120),
    /** Egyptian 14-digit National ID. Required for patients, optional for clinical staff. */
    national_id: z
      .string()
      .max(64)
      .transform(normalizeNationalId)
      .pipe(z.string().regex(/^\d{14}$/, 'national_id_must_be_14_digits'))
      .optional(),
    date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    sex: SexSchema,
    preferred_locale: z.enum(['ar', 'en']).default('ar'),
    blood_type: BloodTypeSchema.optional(),
    license_number: z.string().trim().min(3).max(64).optional(),
    specialty_code: z.string().trim().min(2).max(32).optional(),
    facility_id: z.string().trim().min(2).max(64).optional(),
    accept_terms: z.literal(true),
  })
  .strict()
  .refine((data) => data.password === data.confirm_password, {
    message: 'passwords_do_not_match',
    path: ['confirm_password'],
  })
  .refine((data) => data.role !== 'patient' || Boolean(data.national_id), {
    message: 'national_id_required_for_patient',
    path: ['national_id'],
  })
  .refine(
    (data) =>
      !PRACTITIONER_ROLES.has(data.role) ||
      Boolean(data.license_number && data.license_number.length >= 3),
    {
      message: 'license_number_required_for_practitioner',
      path: ['license_number'],
    },
  );

export const RegisterAccountResponseSchema = z
  .object({
    user_id: z.string().min(1),
    role: SelfRegisterRoleSchema,
    status: AccountStatusSchema,
    license_status: LicenseStatusSchema.nullable(),
    mrn: z.string().nullable(),
    created_at: TimestampSchema,
  })
  .strict();

export type RegisterAccountRequest = z.infer<typeof RegisterAccountRequestSchema>;
export type RegisterAccountResponse = z.infer<typeof RegisterAccountResponseSchema>;

export const RegisterDeviceRequestSchema = z
  .object({
    device_id: UuidSchema,
    platform: z.enum(['android', 'ios', 'web']),
    model: z.string().trim().min(1).max(120),
    public_key_spki_b64: z.string().trim().min(32).max(2048),
    key_algorithm: z.literal('ES256'),
    biometric_bound: z.boolean(),
    /** FCM registration token; lets the backend deliver push notifications to this device. */
    fcm_token: z.string().trim().min(20).max(4096).optional(),
  })
  .strict();

export const RegisterDeviceResponseSchema = z
  .object({
    device_id: UuidSchema,
    registered_at: TimestampSchema,
  })
  .strict();

export const StepUpChallengeRequestSchema = z
  .object({
    device_id: UuidSchema,
    purpose: StepUpPurposeSchema,
  })
  .strict();

export const StepUpChallengeResponseSchema = z
  .object({
    challenge_id: UuidSchema,
    nonce_b64: z.string().min(16),
    expires_at: TimestampSchema,
  })
  .strict();

export const StepUpVerifyRequestSchema = z
  .object({
    challenge_id: UuidSchema,
    device_id: UuidSchema,
    signature_b64: z.string().min(16).max(2048),
  })
  .strict();

export const StepUpVerifyResponseSchema = z
  .object({
    step_up_token: z.string().min(20),
    expires_in: z.number().int().positive(),
    purpose: StepUpPurposeSchema,
  })
  .strict();

export const DeviceIdParamSchema = z
  .object({
    deviceId: UuidSchema,
  })
  .strict();

/** WebAuthn JSON as produced by `navigator.credentials`; verified field by field on the server. */
const WebAuthnCredentialJsonSchema = z
  .object({
    id: z.string().min(1).max(1400),
    rawId: z.string().min(1).max(1400),
    type: z.literal('public-key'),
    response: z.record(z.string(), z.unknown()),
  })
  .passthrough();

export const PasskeyOptionsResponseSchema = z
  .object({ challenge_id: UuidSchema, options: z.record(z.string(), z.unknown()) })
  .strict();

export const PasskeyRegisterRequestSchema = z
  .object({
    challenge_id: UuidSchema,
    label: z.string().trim().min(1).max(60),
    credential: WebAuthnCredentialJsonSchema,
  })
  .strict();

export const PasskeyDtoSchema = z
  .object({
    id: z.string(),
    label: z.string(),
    created_at: TimestampSchema,
    last_used_at: TimestampSchema.nullable(),
  })
  .strict();

export const PasskeysResponseSchema = z.object({ data: z.array(PasskeyDtoSchema) }).strict();

export const PasskeyIdParamSchema = z.object({ passkeyId: z.string().min(1).max(1400) }).strict();

export const PasskeyStepUpOptionsRequestSchema = z.object({ purpose: StepUpPurposeSchema }).strict();

export const PasskeyStepUpVerifyRequestSchema = z
  .object({ challenge_id: UuidSchema, credential: WebAuthnCredentialJsonSchema })
  .strict();

export type RegisterDeviceRequest = z.infer<typeof RegisterDeviceRequestSchema>;
export type StepUpChallengeRequest = z.infer<typeof StepUpChallengeRequestSchema>;
export type StepUpVerifyRequest = z.infer<typeof StepUpVerifyRequestSchema>;
