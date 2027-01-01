import { z } from 'zod';
import { ClockTimeSchema } from './appointments.js';
import {
  AccountStatusSchema,
  AppRoleSchema,
  DocIdSchema,
  FacilityTypeSchema,
  LicenseStatusSchema,
  LocaleSchema,
  LocalizedTextSchema,
  MrnSchema,
  PhoneE164Schema,
} from './common.js';

export const MeFacilitySchema = z
  .object({
    id: DocIdSchema,
    name: z.string(),
    type: FacilityTypeSchema,
  })
  .strict();

export const MeSpecialtySchema = z
  .object({
    code: z.string(),
    name: LocalizedTextSchema,
  })
  .strict();

export const MePractitionerSchema = z
  .object({
    type: z.enum(['doctor', 'pharmacist', 'paramedic']),
    license_number: z.string(),
    license_status: LicenseStatusSchema,
    specialty: MeSpecialtySchema.nullable(),
    facilities: z.array(MeFacilitySchema),
    active_facility_id: DocIdSchema.nullable(),
  })
  .strict();

export const MePatientSchema = z
  .object({
    mrn: MrnSchema.nullable(),
    onboarded: z.boolean(),
    is_minor: z.boolean(),
  })
  .strict();

export const MeResponseSchema = z
  .object({
    id: DocIdSchema,
    role: AppRoleSchema,
    status: AccountStatusSchema,
    full_name: z.string(),
    email: z.string().email().nullable(),
    phone: z.string().nullable(),
    preferred_locale: LocaleSchema,
    mfa: z
      .object({
        enrolled: z.boolean(),
        aal: z.enum(['aal1', 'aal2']),
      })
      .strict(),
    patient: MePatientSchema.nullable(),
    practitioner: MePractitionerSchema.nullable(),
    /** Secretaries and pharmacy staff work for a doctor or a pharmacy, whose licence covers them. */
    employment: z
      .object({
        employer_id: DocIdSchema,
        employer_name: z.string(),
        kind: z.enum(['clinic', 'pharmacy']),
        permissions: z.array(z.string()),
      })
      .strict()
      .nullable()
      .optional(),
    permissions: z.array(z.string()),
  })
  .strict();

export const PatchMeRequestSchema = z
  .object({
    full_name: z.string().trim().min(2).max(120).optional(),
    phone: PhoneE164Schema.optional(),
    preferred_locale: LocaleSchema.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'At least one field must be provided');

/** How the apps look, move, speak and remind. Nothing medical belongs here. */
export const PreferencesSchema = z
  .object({
    preset: z.enum(['standard', 'senior', 'junior']),
    theme: z.enum(['system', 'dark', 'light', 'emergency', 'sunlight']),
    font: z.enum(['small', 'normal', 'large', 'xl', 'xxl']),
    motion: z.enum(['full', 'subtle', 'reduced']),
    vision: z.enum(['none', 'deuteranopia', 'protanopia', 'tritanopia']),
    labels: z.boolean(),
    simple: z.boolean(),
    voice: z.object({ autoRead: z.boolean(), rate: z.number().min(0.5).max(1.5) }).strict(),
    notify: z
      .object({
        medicines: z.boolean(),
        visits: z.boolean(),
        emergency: z.boolean(),
        quiet: z.object({ on: z.boolean(), from: ClockTimeSchema, to: ClockTimeSchema }).strict(),
      })
      .strict(),
  })
  .strict();

export const PreferencesResponseSchema = z.object({ preferences: PreferencesSchema.nullable() }).strict();

export const PatchMePendingResponseSchema = z
  .object({
    pending: z.literal('phone_verification'),
  })
  .strict();

export type PreferencesDto = z.infer<typeof PreferencesSchema>;
export type MeResponse = z.infer<typeof MeResponseSchema>;
export type PatchMeRequest = z.infer<typeof PatchMeRequestSchema>;
