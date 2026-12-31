import { randomUUID } from 'node:crypto';
import { DocIdSchema, RxNumberSchema } from '@smarthealth/contracts';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { AppDeps } from '../../app-deps.js';
import type { AppEnv } from '../../config/env.js';
import { cosineSimilarity } from '../../firebase/biometric-match.js';
import { fresh } from '../../firebase/cached-firestore.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import {
  COLLECTIONS,
  type BiometricTemplateDoc,
  type PrescriptionDoc,
} from '../../firebase/firestore-types.js';
import { mapFaceAnalysisFailure } from '../../integrations/ai-client.js';
import { requirePermission } from '../../middleware/authorize.js';
import { writeAuditLog } from '../../security/audit.js';
import { requireFacilityMembership } from '../../security/facility-membership.js';
import { AppError } from '../../shared/errors.js';

/** How long a successful 1:1 match can be redeemed by `POST /pharmacy/prescriptions/verify`. */
export const FACE_VERIFICATION_TTL_SECONDS = 300;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 200 * 1024, files: 3 },
});

const FaceVerifyFieldsSchema = z
  .object({
    rx_number: RxNumberSchema,
    pharmacy_id: DocIdSchema,
    challenge_id: z.string().trim().max(64).optional(),
  })
  .passthrough();

/**
 * 1:1 decision: the probe must score at least FACE_MATCH_ACCEPT against ANY of the patient's own
 * active templates (no 1:N margin is needed because the identity claim comes from the prescription).
 */
export function decideFaceVerification(
  probe: number[],
  templates: ReadonlyArray<Pick<BiometricTemplateDoc, 'transformed_vector'>>,
  env: Pick<AppEnv, 'FACE_MATCH_ACCEPT'>,
): { result: 'match' | 'no_match'; bestScore: number } {
  let best = 0;
  for (const t of templates) {
    best = Math.max(best, cosineSimilarity(probe, t.transformed_vector ?? []));
  }
  return { result: best >= env.FACE_MATCH_ACCEPT ? 'match' : 'no_match', bestScore: best };
}

/** `POST /v1/pharmacy/face-verifications` (docs/03 §8.5): issues the `rx:face:<id>` record the verify route consumes. */
export function faceVerificationRoutes(deps: AppDeps): Router {
  const router = Router();

  router.post(
    '/pharmacy/face-verifications',
    requirePermission('prescription:verify'),
    deps.rateLimit.middleware('rx_check'),
    upload.array('frames', 3),
    async (req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const fields = FaceVerifyFieldsSchema.safeParse(req.body);
        if (!fields.success) {
          throw new AppError('VALIDATION_FAILED', { detail: 'face_verify_fields_invalid' });
        }
        const { rx_number: rxNumber, pharmacy_id: pharmacyId } = fields.data;
        const files = (Array.isArray(req.files) ? req.files : []) as Express.Multer.File[];
        if (files.length === 0) {
          throw new AppError('VALIDATION_FAILED', { detail: 'frames_required' });
        }

        requireFacilityMembership(auth, pharmacyId);
        const db = fresh(requireDb(deps));

        const rxSnap = await db
          .collection(COLLECTIONS.prescriptions)
          .where('rx_number', '==', rxNumber)
          .limit(1)
          .get();
        if (rxSnap.empty) throw new AppError('RX_NOT_FOUND');
        const rx = rxSnap.docs[0]!.data() as PrescriptionDoc;

        const tmplSnap = await db
          .collection(COLLECTIONS.biometricTemplates)
          .where('patient_id', '==', rx.patient_id)
          .where('status', '==', 'active')
          .get();
        const templates = tmplSnap.docs.map((d) => d.data() as BiometricTemplateDoc);
        if (templates.length === 0) {
          // The patient never enrolled (or withdrew consent): the pharmacist must use the SMS OTP path.
          throw new AppError('BIO_CONSENT_REQUIRED', {
            statusOverride: 409,
            detail: 'no_face_template_use_sms',
          });
        }

        const analysis = await deps.aiClient.analyzeFace({
          mode: 'verify',
          livenessMode: 'passive',
          frames: files.map((f) => f.buffer),
        });
        if (
          !analysis.face_detected ||
          analysis.face_count !== 1 ||
          !analysis.quality.passed ||
          !analysis.liveness.passed ||
          !analysis.template
        ) {
          throw mapFaceAnalysisFailure(analysis);
        }

        const comparable = templates.filter(
          (t) =>
            t.key_version === analysis.transform_key_version &&
            t.model_version === analysis.model_version,
        );
        if (comparable.length === 0) {
          // Enrolled with an older model: "no match" would wrongly suggest a different person.
          throw new AppError('BIO_CONSENT_REQUIRED', {
            statusOverride: 409,
            detail: 'face_template_outdated_use_sms',
          });
        }
        const { result } = decideFaceVerification(analysis.template.vector, comparable, deps.env);

        const verificationId = randomUUID();
        if (result === 'match') {
          await deps.redis.set(
            `rx:face:${verificationId}`,
            JSON.stringify({
              result: 'match',
              rxId: rx.id,
              patientId: rx.patient_id,
              pharmacistId: auth.userId,
              pharmacyId,
            }),
            'EX',
            FACE_VERIFICATION_TTL_SECONDS,
          );
        }

        // The similarity score is deliberately NOT returned to clients nor stored in the audit trail.
        await writeAuditLog(db, auth, {
          action: 'FACE_VERIFY_ATTEMPT',
          resourceType: 'prescription',
          resourceId: rx.id,
          patientId: rx.patient_id,
          outcome: result === 'match' ? 'success' : 'denied',
          metadata: { result, liveness: 'not_evaluated' },
        });

        res.status(200).json({
          face_verification_id: verificationId,
          result,
          valid_for_seconds: FACE_VERIFICATION_TTL_SECONDS,
        });
      } catch (err) {
        if (err instanceof AppError && err.code === 'AI_SERVICE_UNAVAILABLE') {
          next(new AppError('AI_SERVICE_UNAVAILABLE', { extra: { fallbacks: ['sms_otp'] } }));
          return;
        }
        next(err);
      }
    },
  );

  return router;
}
