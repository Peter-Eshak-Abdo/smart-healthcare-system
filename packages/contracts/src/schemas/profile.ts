import { z } from 'zod';
import { ContactRelationshipSchema, DocIdSchema, TimestampSchema } from './common.js';
import { ClockTimeSchema } from './appointments.js';
import { IpaSchema, MoneySchema } from './payments.js';

/** 010, 011, 012 or 015 and eight digits, with or without +20; stored as +20…. */
export const EgyptMobileSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^(?:\+?20|0)1[0125]\d{8}$/, 'Expected an Egyptian mobile number'))
  .transform((v) => `+20${v.replace(/^(?:\+?20|0)/, '')}`);

export const GeoPointSchema = z
  .object({ lat: z.number().min(21.5).max(32), lng: z.number().min(24).max(37.5) })
  .strict();
export type GeoPoint = z.infer<typeof GeoPointSchema>;

export const PostalAddressSchema = z
  .object({
    governorate: z.string().regex(/^\d{2}$/),
    district: z.string().regex(/^\d{2}-\d{2}$/),
    street: z.string().trim().min(2).max(160),
    building: z.string().trim().max(40).default(''),
    floor: z.string().trim().max(20).default(''),
    apartment: z.string().trim().max(20).default(''),
    landmark: z.string().trim().max(160).default(''),
    geo: GeoPointSchema.nullable().default(null),
  })
  .strict()
  .refine((a) => a.district.startsWith(a.governorate), { message: 'District is in another governorate', path: ['district'] });
export type PostalAddress = z.infer<typeof PostalAddressSchema>;

export const ProfileInputSchema = z
  .object({
    full_name_ar: z.string().trim().min(3).max(120).nullable(),
    full_name_en: z.string().trim().min(3).max(120).nullable(),
    /** Left out when it does not change. The saved number never leaves the server in full. */
    national_id: z.string().trim().max(20).optional(),
    phone: EgyptMobileSchema.nullable(),
    phone_secondary: EgyptMobileSchema.nullable(),
    backup_contact: z
      .object({
        name: z.string().trim().min(2).max(120),
        relationship: ContactRelationshipSchema,
        phone: EgyptMobileSchema,
      })
      .strict()
      .nullable(),
    address: PostalAddressSchema.nullable(),
    /** Where refunds go. */
    refund_ipa: IpaSchema.nullable(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'At least one field must be provided');
export type ProfileInput = z.input<typeof ProfileInputSchema>;

export const ProfileResponseSchema = z
  .object({
    id: DocIdSchema,
    full_name: z.string(),
    full_name_ar: z.string().nullable(),
    full_name_en: z.string().nullable(),
    national_id_masked: z.string().nullable(),
    phone: z.string().nullable(),
    phone_secondary: z.string().nullable(),
    backup_contact: z.object({ name: z.string(), relationship: ContactRelationshipSchema, phone: z.string() }).strict().nullable(),
    address: z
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
    refund_ipa: z.string().nullable(),
    has_photo: z.boolean(),
    photo_version: z.string().nullable(),
    /** Share of the useful fields that are filled in, 0 to 100. */
    completeness: z.number().int().min(0).max(100),
    updated_at: TimestampSchema.nullable(),
  })
  .strict();
export type ProfileResponse = z.infer<typeof ProfileResponseSchema>;

export const PutPhotoRequestSchema = z
  .object({
    image: z
      .string()
      .max(160_000, 'Image is too large')
      .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'Expected a JPEG, PNG or WebP image'),
  })
  .strict();
export const PhotoResponseSchema = z.object({ image: z.string().nullable() }).strict();

export const DayHoursSchema = z
  .object({ weekday: z.number().int().min(0).max(6), start: ClockTimeSchema, end: ClockTimeSchema })
  .strict();
export const DeliveryAreaSchema = z
  .object({
    district: z.string().regex(/^\d{2}-\d{2}$/),
    fee_egp: MoneySchema,
    eta_minutes: z.number().int().min(10).max(1440),
  })
  .strict();
export type DeliveryArea = z.infer<typeof DeliveryAreaSchema>;
