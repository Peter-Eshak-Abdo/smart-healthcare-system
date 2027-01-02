import { createHmac, randomInt, randomUUID } from 'node:crypto';
import {
  AccessLogQuerySchema,
  CreateShareCodeRequestSchema,
  GrantIdParamSchema,
} from '@smarthealth/contracts';
import { Router } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import type { AppDeps } from '../../app-deps.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import {
  COLLECTIONS,
  type AccessGrantDoc,
  type PatientDoc,
  type PractitionerDoc,
  type ShareCodeDoc,
  type SystemLogDoc,
} from '../../firebase/firestore-types.js';
import { requirePermission, requireStepUp } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import { AppError } from '../../shared/errors.js';
import { readPageParams, toPage, windowSize } from '../../shared/page-window.js';

export function computeShareCodeHmac(
  blindIndexKey: Buffer,
  patientMrn: string,
  code: string,
): Buffer {
  return createHmac('sha256', blindIndexKey)
    .update(`share:${patientMrn.toUpperCase()}:${code}`, 'utf8')
    .digest();
}

/** Where the people of a log work, by the id of the person. */
async function workplaces(db: Firestore, ids: Array<string | null>): Promise<Map<string, string>> {
  const people = [...new Set(ids.filter((id): id is string => id !== null))];
  const rows = await Promise.all(people.map((id) => db.collection(COLLECTIONS.practitioners).doc(id).get()));
  const placeOf = new Map(rows.map((r, i) => [people[i]!, (r.data() as PractitionerDoc | undefined)?.facility_ids?.[0]] as const));
  const places = [...new Set([...placeOf.values()].filter((id): id is string => id !== undefined))];
  const names = new Map((await Promise.all(places.map((id) => db.collection(COLLECTIONS.facilities).doc(id).get()))).map((d) => [d.id, d.data()?.name as string | undefined]));
  return new Map([...placeOf].flatMap(([person, place]) => (place && names.get(place) ? [[person, names.get(place)!] as const] : [])));
}

export function accessRoutes(deps: AppDeps): Router {
  const router = Router();

  router.post(
    '/patients/me/share-codes',
    requirePermission('access_grant:manage:self'),
    requireStepUp(deps.stepUp, 'pickup_token'),
    validate({ body: CreateShareCodeRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const body = res.locals.validated!.body as {
          grant_duration_days: number;
          scope: 'read_only' | 'read_write';
        };
        const db = requireDb(deps);
        const patSnap = await db.collection(COLLECTIONS.patients).doc(auth.userId).get();
        if (!patSnap.exists) {
          throw new AppError('RESOURCE_NOT_FOUND', { detail: 'patient_profile_not_found' });
        }
        const patient = patSnap.data() as PatientDoc;
        const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
        const codeHmacHex = computeShareCodeHmac(
          deps.keyring.blindIndexKey,
          patient.mrn,
          code,
        ).toString('hex');

        const id = randomUUID();
        const now = new Date();
        const expiresAt = new Date(now.getTime() + 15 * 60_000).toISOString();
        const shareDoc: ShareCodeDoc = {
          id,
          patient_id: auth.userId,
          mrn: patient.mrn,
          code_hmac: codeHmacHex,
          grant_duration_days: body.grant_duration_days,
          scope: body.scope,
          expires_at: expiresAt,
          redeemed_at: null,
          redeemed_by_doctor_id: null,
          created_at: now.toISOString(),
        };

        await db.collection(COLLECTIONS.shareCodes).doc(id).set(shareDoc);
        await writeAuditLog(db, auth, {
          action: 'SHARE_CODE_CREATED',
          resourceType: 'share_code',
          resourceId: id,
          patientId: auth.userId,
          patientMrnLast4: patient.mrn_last4,
          metadata: {
            scope: body.scope,
            grant_duration_days: body.grant_duration_days,
          },
        });

        res.status(201).json({
          code,
          expires_at: expiresAt,
          grant_duration_days: body.grant_duration_days,
          scope: body.scope,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/patients/me/access-grants',
    requirePermission('access_grant:manage:self'),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const db = requireDb(deps);
        const snap = await db
          .collection(COLLECTIONS.accessGrants)
          .where('patient_id', '==', auth.userId)
          .orderBy('granted_at', 'desc')
          .limit(50)
          .get();

        const data = snap.docs.map((doc) => {
          const g = doc.data() as AccessGrantDoc;
          return {
            id: g.id,
            grant_type: g.grant_type,
            practitioner: {
              name: g.doctor_name,
              type: 'doctor' as const,
              facility: g.facility_name,
            },
            scope: g.scope,
            status: g.status,
            granted_at: g.granted_at,
            expires_at: g.expires_at,
          };
        });

        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/patients/me/access-grants/:grantId',
    requirePermission('access_grant:manage:self'),
    validate({ params: GrantIdParamSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { grantId } = res.locals.validated!.params as { grantId: string };
        const db = requireDb(deps);
        const ref = db.collection(COLLECTIONS.accessGrants).doc(grantId);
        const snap = await ref.get();
        if (!snap.exists || (snap.data() as AccessGrantDoc).patient_id !== auth.userId) {
          throw new AppError('RESOURCE_NOT_FOUND');
        }
        // Each share code or visit opens its own grant. The patient is told the doctor loses access, so
        // every grant that doctor holds has to end, not only the one that was tapped.
        const active = await db
          .collection(COLLECTIONS.accessGrants)
          .where('patient_id', '==', auth.userId)
          .where('doctor_id', '==', (snap.data() as AccessGrantDoc).doctor_id)
          .where('status', '==', 'active')
          .get();
        const batch = db.batch();
        batch.update(ref, { status: 'revoked' });
        for (const d of active.docs) if (d.id !== grantId) batch.update(d.ref, { status: 'revoked' });
        await batch.commit();
        await writeAuditLog(db, auth, {
          action: 'ACCESS_GRANT_REVOKED',
          resourceType: 'access_grant',
          resourceId: grantId,
          patientId: auth.userId,
        });
        res.status(204).end();
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/patients/me/access-log',
    requirePermission('access_log:read:self'),
    validate({ query: AccessLogQuerySchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const paging = readPageParams(res.locals.validated!.query, deps.keyring.blindIndexKey);
        const db = requireDb(deps);
        const snap = await db
          .collection(COLLECTIONS.systemLogs)
          .where('patient_id', '==', auth.userId)
          .orderBy('seq', 'desc')
          .limit(windowSize(paging))
          .get();

        const places = await workplaces(db, snap.docs.map((d) => d.data() as SystemLogDoc).filter((r) => r.actor_id !== auth.userId).map((r) => r.actor_id));
        const data = snap.docs.map((doc) => {
          const row = doc.data() as SystemLogDoc;
          const why = row.metadata?.reason_code;
          return {
            id: row.id,
            occurred_at: row.occurred_at,
            actor_name: row.actor_name ?? 'System',
            actor_role: row.actor_role ?? 'system',
            facility: places.get(row.actor_id ?? '') ?? null,
            action: row.action,
            resource_type: row.resource_type,
            reason: row.action.startsWith('EMERGENCY') && typeof why === 'string' ? why : null,
          };
        });
        res.status(200).json(toPage(data, paging));
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
