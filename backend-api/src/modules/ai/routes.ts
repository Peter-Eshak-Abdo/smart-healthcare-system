import {
  AiLocaleQuerySchema,
  ChronicAnomaliesRequestSchema,
  ClinicalQuestionRequestSchema,
  PatientAiSummaryParamSchema,
  PrescriptionExplainParamSchema,
  SmartSearchQuerySchema,
  SoapScribeRequestSchema,
  type ClinicalQuestionRequest,
} from '@smarthealth/contracts';
import { Router } from 'express';
import multer from 'multer';
import type { AppDeps } from '../../app-deps.js';
import { answerClinicalQuestion, type AgentInput } from '../../ai/agent/clinical-agent.js';
import { mayUseAiProvider, requireAiConsent } from '../../ai/consent.js';
import { explainPrescription } from '../../ai/clinical/prescription-explainer.js';
import { summarizePatientHistory } from '../../ai/clinical/summarizer.js';
import {
  detectChronicAnomalies,
  detectPrescriptionFraud,
  type VitalReadingInput,
} from '../../ai/local-first.js';
import { consumeAiQuota } from '../../ai/quota-guard.js';
import { generateSoapFromTranscript } from '../../ai/scribe/soap-scribe.js';
import { evaluateRedFlags } from '../../ai/triage/red-flags.js';
import { runSmartSearch } from '../../ai/search/smart-search.js';
import { scrubPii } from '../../ai/pii.js';
import { getAiTelemetrySummary } from '../../ai/telemetry.js';
import {
  analyzeLabReportImage,
  assertVisionImage,
  digitizePaperPrescription,
  scanMedicineBoxImage,
} from '../../ai/vision/vision-engines.js';
import {
  requireDb,
  requireDoctorGrant,
} from '../../firebase/firestore-helpers.js';
import {
  COLLECTIONS,
  type DrugReferenceDoc,
  type EncounterDoc,
  type MedicalRecordDoc,
  type PatientDoc,
  type PrescriptionDoc,
  type PrescriptionItemDoc,
} from '../../firebase/firestore-types.js';
import { requirePermission } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { AppError } from '../../shared/errors.js';
import { readSafetyFacts, toEngineDrugId } from '../prescriptions/safety.js';
import { loadCriticalInfo } from '../patients/shared.js';

const uploadVision = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1_572_864, files: 1 },
});

function ageBandOf(dob: string | null | undefined): string {
  if (!dob) return 'adult';
  const y = Number.parseInt(dob.slice(0, 4), 10);
  if (Number.isNaN(y)) return 'adult';
  const age = new Date().getUTCFullYear() - y;
  if (age < 18) return '<18';
  if (age < 35) return '18-34';
  if (age < 55) return '35-54';
  if (age < 70) return '55-69';
  return '70+';
}

export function aiRoutes(deps: AppDeps): Router {
  const router = Router();

  /** Non-PII audit trail for every vision analysis: who, which mode, which provider. Never the image. */
  const auditVision = async (
    auth: Parameters<typeof writeAuditLog>[1],
    mode: 'lab_report' | 'paper_rx' | 'medicine_box',
    provider: string,
  ): Promise<void> => {
    await writeAuditLog(deps.db, auth, {
      action: 'AI_VISION_ANALYZED',
      resourceType: 'ai_vision',
      metadata: { mode, provider },
    });
  };

  // 1. Dynamic AI Smart Search & Symptom-to-Specialty Triage Routing (0-token local BM25)
  router.get(
    '/ai/smart-search',
    requirePermission('drug_catalog:read'),
    deps.rateLimit.middleware('assistant_msg'),
    validate({ query: SmartSearchQuerySchema }),
    async (_req, res, next) => {
      try {
        const { q, locale } = res.locals.validated!.query as { q: string; locale: 'ar' | 'en' };
        const result = deps.aiClient.smartSearch
          ? await deps.aiClient.smartSearch({ query: q, locale })
          : await runSmartSearch(deps.env, { query: q, locale });
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  // 1b. A question about medicines or health: gate, draft from evidence, independent check, final wording.
  router.post(
    '/ai/ask',
    requirePermission('drug_catalog:read'),
    deps.rateLimit.middleware('assistant_msg'),
    validate({ body: ClinicalQuestionRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const body = res.locals.validated!.body as ClinicalQuestionRequest;
        const db = requireDb(deps);
        const audience = auth.role === 'patient' ? 'patient' : auth.role === 'doctor' ? 'doctor' : 'pharmacist';
        // Only a doctor whom the patient let in can ask about a person; a pharmacist asks about medicines.
        if (body.patient_id && audience !== 'doctor') throw new AppError('RBAC_FORBIDDEN');
        const patientId = audience === 'patient' ? auth.userId : (body.patient_id ?? null);
        if (body.patient_id) await requireDoctorGrant(db, body.patient_id, auth.userId);
        if (audience !== 'patient' || evaluateRedFlags(body.question).highestLevel !== 'emergency') {
          await consumeAiQuota({ db, env: deps.env, userId: auth.userId, bucket: audience === 'patient' ? 'patient_chat' : audience, locale: body.locale });
        }
        const context: AgentInput['context'] = { allergies: [], conditions: [], medications: [], knownNames: [auth.fullName].filter(Boolean) };
        if (patientId) {
          const [pat, facts] = await Promise.all([db.collection(COLLECTIONS.patients).doc(patientId).get(), readSafetyFacts(db, deps, patientId)]);
          if (!pat.exists) throw new AppError('RESOURCE_NOT_FOUND');
          const p = pat.data() as PatientDoc;
          context.age_band = ageBandOf(p.date_of_birth);
          context.sex = p.sex;
          context.allergies = facts.allergies;
          context.conditions = facts.conditions.map((c) => c.icd10_code);
          context.pregnant = context.conditions.some((c) => /^(O|Z3[3-6])/i.test(c));
          context.medications = await Promise.all(facts.currentMeds.map(async (m) => ({ id: await toEngineDrugId(db, m.drug_id), restricted: m.from_restricted_record })));
          if (body.patient_id) {
            const person = (await db.collection(COLLECTIONS.users).doc(patientId).get()).data() as { full_name?: string } | undefined;
            if (person?.full_name) context.knownNames!.push(person.full_name);
            await writeAuditLog(db, auth, { action: 'PATIENT_RECORD_READ', resourceType: 'clinical_question', resourceId: patientId, patientId });
          }
        }
        const answer = await answerClinicalQuestion(deps.env, {
          audience,
          locale: body.locale,
          question: body.question,
          drugIds: await Promise.all(body.drug_ids.map((id) => toEngineDrugId(db, id))),
          context,
          localOnly: patientId !== null && !(await mayUseAiProvider(db, patientId)),
          db,
          role: auth.role,
        });
        res.status(200).json(answer);
      } catch (err) {
        next(err);
      }
    },
  );

  // 2. AI Patient History Summarizer (Doctor & ER Portals, version-cached)
  router.get(
    '/patients/:patientId/ai-summary',
    requirePermission('patient_record:read:granted'),
    deps.rateLimit.middleware('assistant_msg'),
    validate({ params: PatientAiSummaryParamSchema, query: AiLocaleQuerySchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { patientId } = res.locals.validated!.params as { patientId: string };
        const { locale } = res.locals.validated!.query as { locale: 'ar' | 'en' };
        const db = requireDb(deps);

        await requireDoctorGrant(db, patientId, auth.userId);
        await consumeAiQuota({ db, env: deps.env, userId: auth.userId, bucket: 'doctor', locale });

        const patSnap = await db.collection(COLLECTIONS.patients).doc(patientId).get();
        if (!patSnap.exists) throw new AppError('RESOURCE_NOT_FOUND');
        const pat = patSnap.data() as PatientDoc;

        const recSnap = await db
          .collection(COLLECTIONS.medicalRecords)
          .where('patient_id', '==', patientId)
          .get();
        const records = recSnap.docs
          .map((d) => d.data() as MedicalRecordDoc)
          .filter((r) => r.visibility !== 'restricted');

        // Same names and same "current" rules as the chart, so the summary cannot disagree with it.
        const critical = await loadCriticalInfo(db, deps, patientId);
        const allergies = critical.allergies.map((a) => ({
          name: a.allergen?.name[locale] ?? (a.free_text ? scrubPii(a.free_text) : 'Allergy'),
          severity: a.severity,
        }));
        const medications = critical.current_medications.map((m) => ({
          name: m.drug.display,
          dosage: null,
          status: 'active',
        }));
        const conditions = records
          .filter((r) => r.kind === 'condition')
          .map((r) => ({
            name:
              (locale === 'ar' ? r.condition_name_ar : null) ?? r.condition_name_en ?? r.icd10_code ?? 'Condition',
            icd10: r.icd10_code ?? null,
            status: r.status ?? 'active',
          }));

        const encSnap = await db
          .collection(COLLECTIONS.encounters)
          .where('patient_id', '==', patientId)
          .orderBy('started_at', 'desc')
          .limit(20)
          .get();
        const recentEncounters = encSnap.docs
          .map((d) => d.data() as EncounterDoc)
          .filter((e) => e.visibility !== 'restricted' && e.status !== 'entered_in_error')
          .slice(0, 6)
          .map((e) => ({
            date: (e.started_at ?? '').slice(0, 10),
            summary: `${e.encounter_type} (${e.status})`,
          }));

        const summaryInput = {
          patientId,
          locale,
          ageBand: ageBandOf(pat.date_of_birth),
          sex: pat.sex,
          bloodType: pat.blood_type,
          allergies,
          conditions,
          medications,
          recentEncounters,
          localOnly: !(await mayUseAiProvider(db, patientId)),
          db,
          role: auth.role,
        };

        const summary = deps.aiClient.summarizeHistory
          ? await deps.aiClient.summarizeHistory(summaryInput)
          : await summarizePatientHistory(deps.env, summaryInput);

        await writeAuditLog(db, auth, {
          action: 'PATIENT_RECORD_READ',
          resourceType: 'patient_ai_summary',
          resourceId: patientId,
          patientId,
        });

        res.status(200).json({
          patient_id: patientId,
          ...summary,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // 3. AI Patient-Friendly E-Prescription Explainer (Permanent cache per prescriptionId)
  router.get(
    '/patients/me/prescriptions/:prescriptionId/explain',
    requirePermission('prescription:read:self'),
    deps.rateLimit.middleware('assistant_msg'),
    validate({ params: PrescriptionExplainParamSchema, query: AiLocaleQuerySchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { prescriptionId } = res.locals.validated!.params as { prescriptionId: string };
        const { locale } = res.locals.validated!.query as { locale: 'ar' | 'en' };
        const db = requireDb(deps);

        const rxSnap = await db.collection(COLLECTIONS.prescriptions).doc(prescriptionId).get();
        if (!rxSnap.exists) throw new AppError('RESOURCE_NOT_FOUND');
        const rx = rxSnap.data() as PrescriptionDoc;
        if (rx.patient_id !== auth.userId) throw new AppError('RESOURCE_NOT_FOUND');

        const itemsSnap = await db
          .collection(COLLECTIONS.prescriptionItems)
          .where('prescription_id', '==', prescriptionId)
          .get();

        const items = await Promise.all(
          itemsSnap.docs.map(async (d) => {
            const it = d.data() as PrescriptionItemDoc;
            const drugSnap = await db.collection(COLLECTIONS.drugReference).doc(it.drug_id).get();
            const drug = drugSnap.exists ? (drugSnap.data() as DrugReferenceDoc) : null;
            return {
              drug_id: it.drug_id,
              drug_name: drug ? `${drug.brand_name} (${drug.generic_name})` : it.drug_id,
              dose: it.dose,
              frequency: it.frequency,
              frequency_interval_hours: it.frequency_interval_hours ?? null,
              duration_days: it.duration_days,
              instructions: it.instructions_enc
                ? deps.fieldCipher.decrypt(
                    it.instructions_enc,
                    aad('prescription_items', 'instructions_enc', it.id),
                  )
                : null,
            };
          }),
        );

        const input = {
          prescriptionId,
          locale,
          items,
          db,
          role: auth.role,
          knownNames: [auth.fullName],
          localOnly: !(await mayUseAiProvider(db, auth.userId)),
        };
        const explanation = deps.aiClient.explainPrescription
          ? await deps.aiClient.explainPrescription(input)
          : await explainPrescription(deps.env, input);

        res.status(200).json({
          prescription_id: prescriptionId,
          ...explanation,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // 4. Vision AI: Lab Report Analyzer
  router.post(
    '/ai/vision/lab-report',
    requirePermission('assistant:use'),
    deps.rateLimit.middleware('assistant_msg'),
    uploadVision.single('image'),
    async (req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const locale = req.body?.locale === 'en' ? 'en' : 'ar';
        const file = req.file;
        if (!file) throw new AppError('VALIDATION_FAILED', { detail: 'image_required' });
        await requireAiConsent(requireDb(deps), auth.userId, 'ai_vision');
        await consumeAiQuota({
          db: deps.db,
          env: deps.env,
          userId: auth.userId,
          bucket: 'patient_vision',
          locale,
        });
        const out = await analyzeLabReportImage(deps.env, {
          imageBuffer: file.buffer,
          mimeType: assertVisionImage(file.mimetype, file.buffer),
          locale,
          db: deps.db,
          role: auth.role,
        });
        await auditVision(auth, 'lab_report', out.provider);
        res.status(200).json(out);
      } catch (err) {
        next(err);
      } finally {
        req.file?.buffer.fill(0);
      }
    },
  );

  // 5. Vision AI: Paper Prescription OCR Digitizer
  router.post(
    '/ai/vision/prescription-ocr',
    requirePermission('assistant:use'),
    deps.rateLimit.middleware('assistant_msg'),
    uploadVision.single('image'),
    async (req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const locale = req.body?.locale === 'en' ? 'en' : 'ar';
        const file = req.file;
        if (!file) throw new AppError('VALIDATION_FAILED', { detail: 'image_required' });
        await requireAiConsent(requireDb(deps), auth.userId, 'ai_vision');
        await consumeAiQuota({
          db: deps.db,
          env: deps.env,
          userId: auth.userId,
          bucket: 'patient_vision',
          locale,
        });
        const out = await digitizePaperPrescription(deps.env, {
          imageBuffer: file.buffer,
          mimeType: assertVisionImage(file.mimetype, file.buffer),
          locale,
          db: deps.db,
          role: auth.role,
        });
        await auditVision(auth, 'paper_rx', out.provider);
        res.status(200).json(out);
      } catch (err) {
        next(err);
      } finally {
        req.file?.buffer.fill(0);
      }
    },
  );

  // 6. Vision AI: Medicine Box Scanner + Local Allergy Check
  router.post(
    '/ai/vision/medicine-box',
    requirePermission('assistant:use'),
    deps.rateLimit.middleware('assistant_msg'),
    uploadVision.single('image'),
    async (req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const locale = req.body?.locale === 'en' ? 'en' : 'ar';
        const file = req.file;
        if (!file) throw new AppError('VALIDATION_FAILED', { detail: 'image_required' });
        await requireAiConsent(requireDb(deps), auth.userId, 'ai_vision');
        await consumeAiQuota({
          db: deps.db,
          env: deps.env,
          userId: auth.userId,
          bucket: 'patient_vision',
          locale,
        });

        let patientAllergies: Array<{ allergen_code?: string | null; allergen_text?: string | null }> = [];
        let activeMedications: Array<{ drug_id?: string | null; drug_display?: string | null }> = [];
        if (deps.db && auth.role === 'patient') {
          const recSnap = await deps.db
            .collection(COLLECTIONS.medicalRecords)
            .where('patient_id', '==', auth.userId)
            .get();
          const records = recSnap.docs.map((d) => d.data() as MedicalRecordDoc);
          patientAllergies = (await loadCriticalInfo(deps.db, deps, auth.userId)).allergies.map((a) => ({
            allergen_code: a.allergen?.code ?? null,
            allergen_text: a.free_text,
          }));
          activeMedications = records
            .filter((r) => r.kind === 'medication' && r.status !== 'refuted' && (!r.until || r.until > new Date().toISOString().slice(0, 10)))
            .map((r) => ({ drug_id: r.drug_id ?? null, drug_display: r.drug_display ?? null }));
        }

        const out = await scanMedicineBoxImage(deps.env, {
          imageBuffer: file.buffer,
          mimeType: assertVisionImage(file.mimetype, file.buffer),
          locale,
          patientAllergies,
          activeMedications,
          db: deps.db,
          role: auth.role,
        });
        await auditVision(auth, 'medicine_box', out.provider);
        res.status(200).json(out);
      } catch (err) {
        next(err);
      } finally {
        req.file?.buffer.fill(0);
      }
    },
  );

  // 7. Voice AI Medical Scribe (Zero-Audio-Token: plain transcript -> SOAP + Draft Rx)
  router.post(
    '/ai/scribe/soap',
    requirePermission('patient_record:write:granted'),
    deps.rateLimit.middleware('assistant_msg'),
    validate({ body: SoapScribeRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { patient_id, transcript, locale } = res.locals.validated!.body as {
          patient_id: string;
          transcript: string;
          locale: 'ar' | 'en';
        };
        const db = requireDb(deps);
        await requireDoctorGrant(db, patient_id, auth.userId);
        await consumeAiQuota({
          db,
          env: deps.env,
          userId: auth.userId,
          bucket: 'doctor',
          locale,
        });
        const out = await generateSoapFromTranscript(deps.env, {
          transcript,
          locale,
          localOnly: !(await mayUseAiProvider(db, patient_id)),
          db,
          role: auth.role,
        });
        res.status(200).json(out);
      } catch (err) {
        next(err);
      }
    },
  );

  // 8. Zero-Token Chronic Disease Anomaly Alerts
  router.post(
    '/patients/me/chronic-anomalies',
    requirePermission('patient_record:read:self'),
    validate({ body: ChronicAnomaliesRequestSchema }),
    async (_req, res, next) => {
      try {
        const { readings } = res.locals.validated!.body as { readings: VitalReadingInput[] };
        const alerts = detectChronicAnomalies(readings);
        res.status(200).json({ alerts, tokens_used: 0 });
      } catch (err) {
        next(err);
      }
    },
  );

  // 9. Zero-Token Prescription Fraud & Anomaly Detection (Admin)
  router.get(
    '/admin/fraud-alerts',
    requirePermission('audit:read'),
    async (_req, res, next) => {
      try {
        const db = requireDb(deps);
        const rxSnap = await db.collection(COLLECTIONS.prescriptions).limit(200).get();
        const samples = await Promise.all(
          rxSnap.docs.map(async (d) => {
            const rx = d.data() as PrescriptionDoc;
            const itemsSnap = await db
              .collection(COLLECTIONS.prescriptionItems)
              .where('prescription_id', '==', rx.id)
              .get();
            const drugIds = itemsSnap.docs.map((item) => String(item.data().drug_id ?? '')).filter(Boolean);
            return {
              id: rx.id,
              patient_id: rx.patient_id,
              doctor_id: rx.doctor_id,
              created_at: rx.issued_at ?? new Date().toISOString(),
              drug_ids: drugIds,
              signature_valid: Boolean(rx.signature_b64 && rx.signature_kid),
            };
          }),
        );
        const alerts = detectPrescriptionFraud(samples);
        res.status(200).json({ alerts, tokens_used: 0 });
      } catch (err) {
        next(err);
      }
    },
  );

  // 10. Admin AI Token & Cache Efficiency Telemetry
  router.get(
    '/admin/ai-metrics',
    requirePermission('audit:read'),
    async (_req, res, next) => {
      try {
        const summary = await getAiTelemetrySummary(deps.db);
        res.status(200).json(summary);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
