import { randomInt, randomUUID } from 'node:crypto';
import {
  CancelPrescriptionRequestSchema,
  CheckPrescriptionsRequestSchema,
  IdParamSchema,
  IssuePrescriptionRequestSchema,
} from '@smarthealth/contracts';
import argon2 from 'argon2';
import { Router } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { AppDeps } from '../../app-deps.js';
import {
  enqueueOutboxNotification,
  requireDb,
  requireDoctorGrant,
  writeNotification,
} from '../../firebase/firestore-helpers.js';
import {
  COLLECTIONS,
  type DrugReferenceDoc,
  type EncounterDoc,
  type MedicalRecordDoc,
  type PatientDoc,
  type PrescriptionDoc,
  type PrescriptionItemDoc,
  type UserDoc,
} from '../../firebase/firestore-types.js';
import { requirePermission, requireRecentAuth } from '../../middleware/authorize.js';
import { idempotencyMiddleware } from '../../middleware/idempotency.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { calculateAge } from '../../shared/egyptian-id.js';
import { AppError } from '../../shared/errors.js';
import { readPageParams, toPage, windowSize } from '../../shared/page-window.js';
import { getRequestLocale } from '../../shared/request-context.js';
import { assertEncounterEditable } from '../doctor/routes.js';
import { loadPrescriptionDetail } from './detail.js';
import { runClinicalSafetyCheck } from './safety.js';
import { buildCanonicalRxPayload, generatePaperCode } from './signing.js';

/**
 * `RX-YYYY-NNNNNN` has only 900,000 values per year and pharmacists look prescriptions up by it, so a
 * collision would open the wrong patient's prescription. Draw until the number is unused.
 */
export async function allocateRxNumber(
  db: Firestore,
  draw: () => string = () =>
    `RX-${new Date().getFullYear()}-${String(randomInt(100_000, 1_000_000))}`,
): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = draw();
    const taken = await db
      .collection(COLLECTIONS.prescriptions)
      .where('rx_number', '==', candidate)
      .limit(1)
      .get();
    if (taken.empty) return candidate;
  }
  throw new AppError('INTERNAL_ERROR', { detail: 'rx_number_exhausted' });
}

export function prescriptionRoutes(deps: AppDeps): Router {
  const router = Router();

  router.post(
    '/prescriptions/check',
    requirePermission('prescription:check'),
    deps.rateLimit.middleware('rx_check'),
    validate({ body: CheckPrescriptionsRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const body = res.locals.validated!.body as {
          patient_id: string;
          items: Array<{ client_key: string; drug_id: string }>;
        };
        const db = requireDb(deps);
        const locale = getRequestLocale();
        // The alerts reveal the patient's allergies and current medications, so checking needs the
        // same consent grant as reading the record.
        await requireDoctorGrant(db, body.patient_id, auth.userId);
        const safety = await runClinicalSafetyCheck(db, deps, {
          patientId: body.patient_id,
          doctorId: auth.userId,
          items: body.items,
          locale,
        });

        res.status(200).json({
          checks_status: safety.checks_status,
          engine_version: safety.engine_version,
          dataset_version: safety.dataset_version,
          alerts: safety.alerts.map((a) => ({
            alert_key: a.alert_key,
            type: a.type,
            severity: a.severity,
            item_keys: a.item_keys,
            title: a.title,
            message: a.message,
            management: a.management,
            source: a.source,
            requires_override: a.requires_override,
            ...(a.involves_current_medication
              ? { involves_current_medication: a.involves_current_medication }
              : {}),
            previously_reviewed: a.previously_reviewed,
          })),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/prescriptions',
    requirePermission('prescription:create'),
    requireRecentAuth(900),
    idempotencyMiddleware(deps.redis, { required: true }),
    validate({ body: IssuePrescriptionRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const body = res.locals.validated!.body as {
          patient_id: string;
          encounter_id: string;
          items: Array<{
            client_key: string;
            drug_id: string;
            dose: string;
            route: string;
            frequency: PrescriptionItemDoc['frequency'];
            frequency_interval_hours?: number | null;
            duration_days: number;
            quantity: number;
            quantity_unit: string;
            instructions?: string;
            substitution_allowed: boolean;
          }>;
          overrides: Array<{
            alert_key: string;
            reason_code: 'benefit_outweighs_risk' | 'allergy_disputed' | 'desensitisation_protocol' | 'monitored_setting' | 'other';
            justification: string;
          }>;
          manual_review_attested: boolean;
          notes_to_pharmacist?: string;
        };
        const db = requireDb(deps);
        const locale = getRequestLocale();

        const encSnap = await db.collection(COLLECTIONS.encounters).doc(body.encounter_id).get();
        if (!encSnap.exists) throw new AppError('ACCESS_GRANT_REQUIRED');
        const enc = encSnap.data() as EncounterDoc;
        if (enc.patient_id !== body.patient_id || enc.doctor_id !== auth.userId) {
          throw new AppError('ACCESS_GRANT_REQUIRED');
        }
        // Owning the encounter is not enough: the patient may have revoked access since it opened.
        await requireDoctorGrant(db, body.patient_id, auth.userId, 'read_write');
        assertEncounterEditable(enc);

        const drugIds = [...new Set(body.items.map((i) => i.drug_id))];
        const drugMap = new Map<string, DrugReferenceDoc>();
        for (const dId of drugIds) {
          const dSnap = await db.collection(COLLECTIONS.drugReference).doc(dId).get();
          if (dSnap.exists) {
            drugMap.set(dId, dSnap.data() as DrugReferenceDoc);
          }
        }

        for (const item of body.items) {
          const drug = drugMap.get(item.drug_id);
          if (!drug || !drug.is_active) {
            throw new AppError('VALIDATION_FAILED', { detail: 'inactive_or_unknown_drug' });
          }
          if (drug.base_unit !== item.quantity_unit) {
            throw new AppError('VALIDATION_FAILED', {
              detail: `unit_mismatch_expected_${drug.base_unit}`,
            });
          }
        }

        const safety = await runClinicalSafetyCheck(db, deps, {
          patientId: body.patient_id,
          doctorId: auth.userId,
          items: body.items.map((i) => ({ client_key: i.client_key, drug_id: i.drug_id })),
          locale,
        });

        if (safety.checks_status === 'unavailable' && !body.manual_review_attested) {
          throw new AppError('RX_ALERT_OVERRIDE_REQUIRED', {
            detail: 'manual_review_attestation_required',
          });
        }

        const overrideMap = new Map(body.overrides.map((o) => [o.alert_key, o]));
        const missing = safety.alerts.filter(
          (a) => a.requires_override && !overrideMap.has(a.alert_key),
        );
        if (missing.length > 0) {
          throw new AppError('RX_ALERT_OVERRIDE_REQUIRED', {
            errors: missing.map((a) => ({
              path: 'overrides',
              code: 'missing',
              message: a.alert_key,
              alert_key: a.alert_key,
            })),
          });
        }

        const patSnap = await db.collection(COLLECTIONS.patients).doc(body.patient_id).get();
        const patUserSnap = await db.collection(COLLECTIONS.users).doc(body.patient_id).get();
        if (!patSnap.exists || !patUserSnap.exists) {
          throw new AppError('RESOURCE_NOT_FOUND', { detail: 'patient_not_found' });
        }
        const patientDoc = patSnap.data() as PatientDoc;
        const patientUser = patUserSnap.data() as UserDoc;

        const rxId = randomUUID();
        const rxNumber = await allocateRxNumber(db);
        const hasControlled = body.items.some((i) => drugMap.get(i.drug_id)?.is_controlled);
        const issuedAt = new Date();
        const expiresAt = new Date(
          issuedAt.getTime() + (hasControlled ? 7 : 30) * 86_400 * 1000,
        );

        const paperCode = generatePaperCode();
        const paperCodeHash = await argon2.hash(paperCode, {
          type: argon2.argon2id,
          memoryCost: 19_456,
          timeCost: 2,
          parallelism: 1,
        });

        const itemDocs: PrescriptionItemDoc[] = body.items.map((item) => {
          const drug = drugMap.get(item.drug_id)!;
          const itemId = randomUUID();
          return {
            id: itemId,
            prescription_id: rxId,
            patient_id: body.patient_id,
            drug_id: item.drug_id,
            drug_brand_name: drug.brand_name,
            drug_generic_name: drug.generic_name,
            drug_strength: drug.strength,
            drug_dosage_form: drug.dosage_form,
            drug_is_controlled: drug.is_controlled,
            dose: item.dose,
            route: item.route,
            frequency: item.frequency,
            frequency_interval_hours: item.frequency_interval_hours ?? null,
            duration_days: item.duration_days,
            quantity_prescribed: item.quantity,
            quantity_dispensed: 0,
            quantity_unit: item.quantity_unit,
            instructions_enc: item.instructions
              ? deps.fieldCipher.encrypt(
                  item.instructions,
                  aad('prescription_items', 'instructions_enc', itemId),
                )
              : null,
            substitution_allowed: drug.is_controlled ? false : item.substitution_allowed,
            status: 'pending',
          };
        });

        const canonical = buildCanonicalRxPayload(
          {
            id: rxId,
            rx_number: rxNumber,
            patient_id: body.patient_id,
            doctor_id: auth.userId,
            facility_id: enc.facility_id,
            issued_at: issuedAt.toISOString(),
            expires_at: expiresAt.toISOString(),
          },
          itemDocs.map((i) => ({
            id: i.id,
            drug_id: i.drug_id,
            dose: i.dose,
            route: i.route,
            frequency: i.frequency,
            frequency_interval_hours: i.frequency_interval_hours,
            duration_days: i.duration_days,
            quantity: i.quantity_prescribed,
            quantity_unit: i.quantity_unit,
            substitution_allowed: i.substitution_allowed,
          })),
          auth.licenseNumber ?? '',
        );

        const { signature, kid } = deps.signer.signRx(canonical);

        const rxDoc: PrescriptionDoc = {
          id: rxId,
          rx_number: rxNumber,
          patient_id: body.patient_id,
          patient_mrn: patientDoc.mrn,
          patient_name: patientUser.full_name,
          patient_age: calculateAge(patientDoc.date_of_birth),
          patient_sex: patientDoc.sex,
          doctor_id: auth.userId,
          prescriber_name: auth.fullName,
          prescriber_license: auth.licenseNumber ?? '',
          prescriber_specialty: auth.specialtyCode,
          facility_id: enc.facility_id,
          facility_name: enc.facility_name,
          encounter_id: enc.id,
          status: 'pending',
          issued_at: issuedAt.toISOString(),
          expires_at: expiresAt.toISOString(),
          paper_code_hash: paperCodeHash,
          signature_alg: 'EdDSA',
          signature_kid: kid,
          signature_b64: signature.toString('base64'),
          safety_check_bypassed: safety.checks_status === 'unavailable',
          alerts_summary: safety.alerts.map((a) => {
            const ov = overrideMap.get(a.alert_key);
            return {
              alert_key: a.alert_key,
              type: a.type,
              severity: a.severity,
              overridden: Boolean(ov),
              reason_code: ov ? ov.reason_code : null,
              justification_enc: ov
                ? deps.fieldCipher.encrypt(
                    ov.justification,
                    aad('prescriptions', `alert_just_${a.alert_key}`, rxId),
                  )
                : null,
            };
          }),
          notes_to_pharmacist_enc: body.notes_to_pharmacist
            ? deps.fieldCipher.encrypt(
                body.notes_to_pharmacist,
                aad('prescriptions', 'notes_to_pharmacist_enc', rxId),
              )
            : null,
          version: 1,
          cancelled_reason_code: null,
          cancelled_at: null,
        };

        const batch = db.batch();
        batch.set(db.collection(COLLECTIONS.prescriptions).doc(rxId), rxDoc);
        for (const itemDoc of itemDocs) {
          batch.set(db.collection(COLLECTIONS.prescriptionItems).doc(itemDoc.id), itemDoc);
        }
        batch.update(db.collection(COLLECTIONS.encounters).doc(enc.id), {
          prescription_ids: FieldValue.arrayUnion(rxId),
        });
        // Each prescribed item becomes a CURRENT MEDICATION for the course of treatment. Without this
        // the patient's "current medications", the emergency profile and the interaction check
        // against what the patient already takes were always empty.
        const recordedAt = issuedAt.toISOString();
        for (const itemDoc of itemDocs) {
          const until = new Date(issuedAt.getTime() + itemDoc.duration_days * 86_400_000);
          const medRecord: MedicalRecordDoc = {
            id: itemDoc.id,
            patient_id: body.patient_id,
            kind: 'medication',
            status: 'active',
            source: 'clinician_confirmed',
            drug_id: itemDoc.drug_id,
            drug_display: `${itemDoc.drug_brand_name} (${itemDoc.drug_generic_name} ${itemDoc.drug_strength})`.trim(),
            dose_text_enc: deps.fieldCipher.encrypt(
              `${itemDoc.dose} · ${itemDoc.frequency}`,
              aad('medical_records', 'dose_text_enc', itemDoc.id),
            ),
            since: recordedAt.slice(0, 10),
            until: until.toISOString().slice(0, 10),
            visibility: enc.visibility ?? 'normal',
            recorded_at: recordedAt,
            updated_at: recordedAt,
          };
          batch.set(db.collection(COLLECTIONS.medicalRecords).doc(itemDoc.id), medRecord);
        }
        writeNotification(db, (ref, data) => batch.create(ref, data), {
          user_id: body.patient_id,
          channel: 'push',
          template: 'rx_issued',
          payload: { prescription_id: rxId },
        });
        await batch.commit();

        await writeAuditLog(db, auth, {
          action: 'RX_ISSUED',
          resourceType: 'prescription',
          resourceId: rxId,
          patientId: body.patient_id,
          patientMrnLast4: patientDoc.mrn_last4,
          metadata: { rx_number: rxNumber, item_count: itemDocs.length },
        });

        const detail = await loadPrescriptionDetail(db, deps, rxId, 'doctor');
        res.status(201).json({
          ...detail,
          verification_code_hint:
            getRequestLocale() === 'ar' ? `من غير موبايل، وري الصيدلي الكود ده: ${paperCode}` : `Without a phone, show this code: ${paperCode}`,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/prescriptions/:id/cancel',
    requirePermission('prescription:cancel:own'),
    validate({ params: IdParamSchema, body: CancelPrescriptionRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { id } = res.locals.validated!.params as { id: string };
        const body = res.locals.validated!.body as {
          reason_code: string;
          item_ids: string[] | null;
        };
        const db = requireDb(deps);

        const patientId = await db.runTransaction(async (tx) => {
          const rxRef = db.collection(COLLECTIONS.prescriptions).doc(id);
          const rxSnap = await tx.get(rxRef);
          if (!rxSnap.exists) throw new AppError('RX_NOT_FOUND');
          const rx = rxSnap.data() as PrescriptionDoc;
          if (rx.doctor_id !== auth.userId) {
            throw new AppError('RBAC_FORBIDDEN', { detail: 'not_prescriber' });
          }
          if (rx.status === 'dispensed') {
            throw new AppError('RX_ALREADY_DISPENSED');
          }

          const itemsSnap = await tx.get(
            db.collection(COLLECTIONS.prescriptionItems).where('prescription_id', '==', id),
          );
          const targetSet = body.item_ids ? new Set(body.item_ids) : null;
          let remainingActive = 0;

          for (const doc of itemsSnap.docs) {
            const item = doc.data() as PrescriptionItemDoc;
            if ((!targetSet || targetSet.has(item.id)) && item.status !== 'dispensed') {
              tx.update(doc.ref, { status: 'cancelled' });
              // A cancelled item is no longer a current medication.
              tx.set(
                db.collection(COLLECTIONS.medicalRecords).doc(item.id),
                { status: 'inactive', until: new Date().toISOString().slice(0, 10), updated_at: new Date().toISOString() },
                { merge: true },
              );
            } else if (item.status !== 'dispensed' && item.status !== 'cancelled') {
              remainingActive += 1;
            }
          }

          tx.update(rxRef, {
            status: remainingActive === 0 ? 'cancelled' : rx.status,
            cancelled_reason_code: body.reason_code,
            cancelled_at: new Date().toISOString(),
            version: rx.version + 1,
          });
          return rx.patient_id;
        });

        await writeAuditLog(db, auth, {
          action: 'RX_CANCELLED',
          resourceType: 'prescription',
          resourceId: id,
          patientId,
          metadata: { reason_code: body.reason_code },
        });
        await enqueueOutboxNotification(db, {
          user_id: patientId,
          channel: 'push',
          template: 'rx_cancelled',
          payload: { prescription_id: id },
        });

        const detail = await loadPrescriptionDetail(db, deps, id, 'doctor');
        res.status(200).json(detail);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/prescriptions/:id',
    requirePermission('prescription:create'),
    validate({ params: IdParamSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { id } = res.locals.validated!.params as { id: string };
        const db = requireDb(deps);
        const detail = await loadPrescriptionDetail(db, deps, id, auth.role);
        if (detail.prescriber.id !== auth.userId && auth.role !== 'admin') {
          throw new AppError('RX_NOT_FOUND');
        }
        res.status(200).json(detail);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/doctor/prescriptions', requirePermission('prescription:create'), async (req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const paging = readPageParams(req.query, deps.keyring.blindIndexKey, 50);
      const db = requireDb(deps);
      const snap = await db
        .collection(COLLECTIONS.prescriptions)
        .where('doctor_id', '==', auth.userId)
        .orderBy('issued_at', 'desc')
        .limit(windowSize(paging))
        .get();
      const rxPage = toPage(snap.docs, paging);

      const data = await Promise.all(
        rxPage.data.map(async (d) => {
          const rx = d.data() as PrescriptionDoc;
          const itemsSnap = await db
            .collection(COLLECTIONS.prescriptionItems)
            .where('prescription_id', '==', rx.id)
            .get();
          return {
            id: rx.id,
            rx_number: rx.rx_number,
            status: rx.status,
            issued_at: rx.issued_at,
            expires_at: rx.expires_at,
            patient: {
              id: rx.patient_id,
              mrn: rx.patient_mrn,
              full_name: rx.patient_name,
            },
            item_count: itemsSnap.size,
          };
        }),
      );
      res.status(200).json({ data, page: rxPage.page });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
