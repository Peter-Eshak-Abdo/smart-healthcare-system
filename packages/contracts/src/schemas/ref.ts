import { z } from 'zod';
import {
  DateSchema,
  DocIdSchema,
  LocalizedTextSchema,
} from './common.js';

export const RefDrugsQuerySchema = z
  .object({
    query: z.string().trim().min(1).max(100).optional(),
    equivalent_to: DocIdSchema.optional(),
    /** One medicine by its id, for lists that saved only the id. */
    id: DocIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict()
  .refine(
    (v) => Boolean(v.query) || Boolean(v.equivalent_to) || Boolean(v.id),
    'One of query, equivalent_to or id is required',
  );

export const RefDrugIngredientSchema = z
  .object({
    code: z.string(),
    name: z.string(),
    strength: z.string().nullable(),
  })
  .strict();

export const RefDrugDtoSchema = z
  .object({
    id: DocIdSchema,
    code: z.string(),
    brand_name: z.string(),
    generic_name: z.string(),
    strength: z.string(),
    dosage_form: z.string(),
    route: z.string(),
    base_unit: z.string(),
    is_controlled: z.boolean(),
    ingredients: z.array(RefDrugIngredientSchema),
    brand_name_ar: z.string(),
    pack_size: z.string().nullable(),
    manufacturer: z.string().nullable(),
    requires_prescription: z.boolean(),
    /** Official retail price; null when no trustworthy price is known. */
    price_egp: z.number().positive().nullable(),
    /** False for medicines marked discontinued, cancelled or not yet released. */
    on_market: z.boolean(),
  })
  .strict();

export const RefDrugsResponseSchema = z
  .object({
    data: z.array(RefDrugDtoSchema),
    prices_as_of: DateSchema,
  })
  .strict();

export const RefSearchQuerySchema = z
  .object({
    query: z.string().trim().min(1).max(100),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const RefIcd10DtoSchema = z
  .object({
    code: z.string(),
    name: LocalizedTextSchema,
    is_chronic_default: z.boolean(),
  })
  .strict();

export const RefIcd10ResponseSchema = z
  .object({
    data: z.array(RefIcd10DtoSchema),
  })
  .strict();

export const RefAllergenDtoSchema = z
  .object({
    type: z.enum(['ingredient', 'drug_class']),
    code: z.string(),
    name: LocalizedTextSchema,
  })
  .strict();

export const RefAllergensResponseSchema = z
  .object({
    data: z.array(RefAllergenDtoSchema),
  })
  .strict();

export const RefSpecialtyDtoSchema = z
  .object({
    code: z.string(),
    name: LocalizedTextSchema,
    sort_order: z.number().int(),
  })
  .strict();

export const RefSpecialtiesResponseSchema = z
  .object({
    data: z.array(RefSpecialtyDtoSchema),
  })
  .strict();
