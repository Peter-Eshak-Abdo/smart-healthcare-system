import { z } from 'zod';
import {
  DocIdSchema,
  LocaleSchema,
  UuidSchema,
} from './common.js';

export const PatientAiSummaryParamSchema = z
  .object({
    patientId: DocIdSchema,
  })
  .strict();

export const AiLocaleQuerySchema = z
  .object({
    locale: LocaleSchema.default('ar'),
  })
  .strict();

export const PatientAiSummaryResponseSchema = z
  .object({
    patient_id: DocIdSchema,
    headline: z.string(),
    critical_alerts: z.array(z.string()),
    active_conditions: z.array(z.string()),
    active_medications: z.array(z.string()),
    allergies_summary: z.string(),
    recent_visits_summary: z.string(),
    clinical_takeaway: z.string(),
    provider: z.enum(['gemini', 'groq', 'deterministic_fallback', 'cache']),
  })
  .strict();

export const PrescriptionExplainParamSchema = z
  .object({
    prescriptionId: UuidSchema,
  })
  .strict();

export const PrescriptionExplainResponseSchema = z
  .object({
    prescription_id: UuidSchema,
    overall_summary: z.string(),
    items: z.array(
      z
        .object({
          drug_name: z.string(),
          purpose: z.string(),
          timing_and_food: z.string(),
          simple_schedule: z.string(),
          warnings: z.array(z.string()),
        })
        .strict(),
    ),
    general_tips: z.array(z.string()),
    provider: z.enum(['gemini', 'groq', 'deterministic_fallback', 'cache']),
  })
  .strict();

export const SmartSearchQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(200),
    locale: LocaleSchema.default('ar'),
  })
  .strict();

export const SmartSearchResponseSchema = z
  .object({
    intent: z.enum(['medication', 'symptom_triage', 'specialty', 'general']),
    recommended_specialty_code: z.string().nullable(),
    matches: z.array(
      z
        .object({
          id: z.string(),
          kind: z.enum(['drug', 'triage']),
          title: z.string(),
          subtitle: z.string(),
          specialty_code: z.string().nullable().optional(),
        })
        .strict(),
    ),
  })
  .strict();

export const SoapScribeRequestSchema = z
  .object({
    patient_id: DocIdSchema,
    transcript: z.string().trim().min(5).max(3000),
    locale: LocaleSchema.default('ar'),
  })
  .strict();

export const ChronicAnomaliesRequestSchema = z
  .object({
    readings: z
      .array(
        z
          .object({
            type: z.enum(['blood_pressure', 'blood_glucose', 'heart_rate']),
            systolic: z.number().min(40).max(300).optional(),
            diastolic: z.number().min(20).max(200).optional(),
            value: z.number().min(10).max(1000).optional(),
            recorded_at: z.string(),
          })
          .strict(),
      )
      .min(1)
      .max(60),
  })
  .strict();

export const AdminAiMetricsResponseSchema = z
  .object({
    total_requests_today: z.number().int().nonnegative(),
    cache_hit_rate: z.number().min(0).max(1),
    total_tokens_used_today: z.number().int().nonnegative(),
    estimated_tokens_saved_today: z.number().int().nonnegative(),
    zero_token_requests_today: z.number().int().nonnegative(),
    providers: z.record(z.string(), z.number().int().nonnegative()),
  })
  .strict();

// ---- Smart Vision Scanner (multipart: `image` <= 1.5 MB JPEG/PNG/WebP, `locale` ar|en) ----
export const VisionProviderSchema = z.enum(['gemini', 'groq', 'deterministic_fallback', 'cache']);

export const VisionUploadRequestSchema = z
  .object({
    image: z.string().describe('Compressed photo (JPEG/PNG/WebP, max 1024 px, <= 1.5 MB)').openapi({ format: 'binary' }),
    locale: z.enum(['ar', 'en']).default('ar'),
  })
  .strict();

export const VisionLabReportResponseSchema = z
  .object({
    summary: z.string(),
    abnormal_values: z.array(
      z
        .object({
          test_name: z.string(),
          value: z.string(),
          status: z.enum(['high', 'low', 'critical', 'normal']),
          meaning: z.string(),
        })
        .strict(),
    ),
    recommended_specialty_code: z.string(),
    next_steps: z.array(z.string()),
    provider: VisionProviderSchema,
    image_hash: z.string(),
  })
  .passthrough();

export const VisionPrescriptionOcrResponseSchema = z
  .object({
    medications: z.array(
      z
        .object({
          raw_name: z.string(),
          matched_drug_id: z.string().nullable().optional(),
          matched_generic_name: z.string().nullable().optional(),
          dose: z.string().nullable().optional(),
          frequency: z.string().nullable().optional(),
          duration_days: z.number().nullable().optional(),
        })
        .passthrough(),
    ),
    notes: z.string(),
    provider: VisionProviderSchema,
    image_hash: z.string(),
  })
  .passthrough();

export const VisionMedicineBoxResponseSchema = z
  .object({
    detected_brand: z.string(),
    detected_generic: z.string(),
    matched_drug_id: z.string().nullable(),
    usage_summary: z.string(),
    timing: z.string(),
    /** Local 0-token cross-check against the patient's recorded allergies. */
    allergy_warnings: z.array(z.string()),
    /** Local 0-token cross-check against the patient's active medications (duplicate therapy). */
    medication_warnings: z.array(z.string()),
    provider: VisionProviderSchema,
    image_hash: z.string(),
  })
  .strict();

// ---- Clinical question: gate, draft from evidence, independent check, final wording ----
export const ClinicalQuestionRequestSchema = z
  .object({
    question: z.string().trim().min(3).max(800),
    locale: LocaleSchema.default('ar'),
    /** A doctor's question about one of their patients. Needs the patient's access grant. */
    patient_id: DocIdSchema.optional(),
    /** Medicines chosen on the screen, in addition to the ones that the question names. */
    drug_ids: z.array(DocIdSchema).max(4).default([]),
  })
  .strict();
export const EvidenceSourceSchema = z
  .object({ id: z.string(), kind: z.enum(['drug', 'interaction', 'triage', 'alternative']), title: z.string() })
  .strict();
export const AnswerConfidenceSchema = z.enum(['high', 'medium', 'low']);
export const ClinicalAnswerSchema = z
  .object({
    scope: z.enum(['answered', 'no_evidence', 'emergency', 'out_of_scope', 'refused']),
    answer: z.string(),
    highlights: z.array(z.string()),
    /** From the rule engine, never from a language model. */
    warnings: z.array(z.object({ severity: z.enum(['minor', 'moderate', 'major', 'contraindicated']), title: z.string(), text: z.string() }).strict()),
    sources: z.array(EvidenceSourceSchema),
    confidence: AnswerConfidenceSchema,
    specialty_code: z.string().nullable(),
    checks: z.array(z.object({ pass: z.enum(['scope', 'draft', 'verify', 'polish']), ok: z.boolean(), note: z.string() }).strict()),
    regenerated: z.boolean(),
    provider: z.enum(['gemini', 'groq', 'deterministic_fallback']),
    disclaimer: z.string(),
    emergency_phone: z.string().nullable(),
  })
  .strict();
export type ClinicalAnswer = z.infer<typeof ClinicalAnswerSchema>;
export type ClinicalQuestionRequest = z.infer<typeof ClinicalQuestionRequestSchema>;
