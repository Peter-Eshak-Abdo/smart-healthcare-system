import { randomUUID } from 'node:crypto';
import { FieldValue, type Query } from 'firebase-admin/firestore';
import {
  AdminAddFacilityMemberRequestSchema,
  AdminAuditIntegrityQuerySchema,
  AdminAuditQuerySchema,
  AdminEmergencySessionsQuerySchema,
  AdminFacilityInputSchema,
  AdminFacilityPatchSchema,
  AdminInviteUserRequestSchema,
  AdminResolveDrugRequestSchema,
  AdminReviewEmergencySessionRequestSchema,
  AdminSetLicenseStatusRequestSchema,
  AdminSetUserRoleRequestSchema,
  AdminSetUserStatusRequestSchema,
  AdminUsersQuerySchema,
  IdParamSchema,
} from '@smarthealth/contracts';
import { Router } from 'express';
import type { AppDeps } from '../../app-deps.js';
import { enqueueOutboxNotification, requireDb } from '../../firebase/firestore-helpers.js';
import {
  COLLECTIONS,
  type EmergencySessionDoc,
  type FacilityDoc,
  type PractitionerDoc,
  type PrescriptionDoc,
  type SystemLogDoc,
  type UserDoc,
} from '../../firebase/firestore-types.js';
import { requirePermission, requireRecentAuth } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { removePushTokens } from '../notifications/routes.js';
import { EMPLOYEE_ROLES } from '../../security/permissions.js';
import { verifyAuditChain, writeAuditLog, type AuditCheckpoint } from '../../security/audit.js';
import { toCsvRow } from '../../shared/csv.js';
import { AppError } from '../../shared/errors.js';
import { readPageParams, toPage, windowSize } from '../../shared/page-window.js';

const AUDIT_CHECK_KEY = 'audit:last-check:v1';
const WHOLE_AUDIT_CHECK_MS = 12 * 3_600_000;

export function adminRoutes(deps: AppDeps): Router {
  const router = Router();

  const auditFacility = (
    auth: NonNullable<Express.Locals['auth']>,
    facilityId: string,
    action: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> =>
    writeAuditLog(requireDb(deps), auth, {
      action,
      resourceType: 'facility',
      resourceId: facilityId,
      metadata,
    });

  router.get(
    '/admin/users',
    requirePermission('user:manage'),
    validate({ query: AdminUsersQuerySchema }),
    async (_req, res, next) => {
      try {
        const query = res.locals.validated!.query as {
          role?: string;
          status?: string;
          license_status?: string;
          query?: string;
          limit: number;
        };
        const paging = readPageParams(res.locals.validated!.query, deps.keyring.blindIndexKey);
        const db = requireDb(deps);
        let q: Query = db.collection(COLLECTIONS.users);
        if (query.role) q = q.where('role', '==', query.role);
        if (query.status) q = q.where('status', '==', query.status);
        const scanLimit = query.query ? Math.max(windowSize(paging), 500) : windowSize(paging);
        const needle = query.query?.toLowerCase();
        let users: UserDoc[];
        if (query.license_status) {
          // Asked from the licences: a page of all users would miss most of the staff who wait.
          const licences = await db
            .collection(COLLECTIONS.practitioners)
            .where('license_status', '==', query.license_status)
            .limit(500)
            .get();
          const found = await Promise.all(licences.docs.map((d) => db.collection(COLLECTIONS.users).doc(d.id).get()));
          users = found
            .flatMap((d) => (d.exists ? [d.data() as UserDoc] : []))
            .filter((u) => (!query.role || u.role === query.role) && (!query.status || u.status === query.status))
            .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''));
        } else {
          users = (await q.limit(scanLimit).get()).docs.map((d) => d.data() as UserDoc);
          if (needle?.includes('@') && !users.some((u) => u.email?.toLowerCase() === needle)) {
            // The scan stops after some hundred users; a complete address is found wherever it is.
            users.push(...(await q.where('email', '==', needle).limit(1).get()).docs.map((d) => d.data() as UserDoc));
          }
        }
        if (needle) {
          users = users.filter(
            (u) =>
              u.full_name.toLowerCase().includes(needle) ||
              (u.email ?? '').toLowerCase().includes(needle),
          );
        }

        const usersPage = toPage(users, paging);
        const pageSlice = usersPage.data;
        const data = await Promise.all(
          pageSlice.map(async (u) => {
            const prSnap = await db.collection(COLLECTIONS.practitioners).doc(u.id).get();
            const pr = prSnap.exists ? (prSnap.data() as PractitionerDoc) : null;
            return {
              id: u.id,
              full_name: u.full_name,
              email: u.email,
              role: u.role,
              status: u.status,
              created_at: u.created_at,
              practitioner: pr
                ? {
                    type: pr.practitioner_type,
                    license_number: pr.license_number,
                    license_status: pr.license_status,
                    license_expires_at: pr.license_expires_at,
                    specialty_code: pr.specialty_code,
                  }
                : null,
            };
          }),
        );
        res.status(200).json({ data, page: usersPage.page });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/admin/users',
    requirePermission('user:manage'),
    requireRecentAuth(600),
    validate({ body: AdminInviteUserRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const body = res.locals.validated!.body as {
          email: string;
          full_name: string;
          role: 'doctor' | 'pharmacist' | 'pharmacy_manager' | 'paramedic' | 'admin';
          practitioner?: {
            license_number: string;
            license_authority?: string | null;
            license_expires_at: string;
            specialty_code?: string | null;
            facility_ids: string[];
          };
        };
        const db = requireDb(deps);
        const invited = await deps.firebaseAdmin.inviteStaffUser({
          email: body.email,
          fullName: body.full_name,
          role: body.role,
          ...(body.role !== 'admin' ? { licenseStatus: 'pending' } : {}),
          facilityId: body.practitioner?.facility_ids[0] ?? null,
        });
        const nowIso = new Date().toISOString();

        const batch = db.batch();
        batch.set(db.collection(COLLECTIONS.users).doc(invited.id), {
          id: invited.id,
          role: body.role,
          status: 'active',
          session_epoch: 0,
          full_name: body.full_name,
          email: body.email,
          phone: null,
          preferred_locale: 'ar',
          created_at: nowIso,
          updated_at: nowIso,
        } satisfies UserDoc);

        if (body.role !== 'admin' && body.practitioner) {
          batch.set(db.collection(COLLECTIONS.practitioners).doc(invited.id), {
            id: invited.id,
            practitioner_type: body.role === 'pharmacy_manager' ? 'pharmacist' : body.role,
            license_number: body.practitioner.license_number,
            license_authority: body.practitioner.license_authority ?? null,
            license_status: 'pending',
            license_expires_at: body.practitioner.license_expires_at,
            license_status_changed_at: nowIso,
            specialty_code: body.practitioner.specialty_code ?? null,
            facility_ids: body.practitioner.facility_ids,
            active_facility_id: body.practitioner.facility_ids[0] ?? null,
            created_at: nowIso,
          } satisfies PractitionerDoc);
        }
        await batch.commit();

        await writeAuditLog(db, auth, {
          action: 'ADMIN_USER_INVITED',
          resourceType: 'user',
          resourceId: invited.id,
          metadata: { role: body.role },
        });
        res.status(201).json({ id: invited.id, invite_sent: true });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/admin/users/:id/status',
    requirePermission('user:manage'),
    requireRecentAuth(600),
    validate({ params: IdParamSchema, body: AdminSetUserStatusRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { id } = res.locals.validated!.params as { id: string };
        const body = res.locals.validated!.body as {
          status: 'suspended' | 'active' | 'deactivated';
          reason: string;
        };
        if (id === auth.userId && body.status !== 'active') {
          throw new AppError('RBAC_FORBIDDEN', { detail: 'cannot_suspend_self' });
        }
        const db = requireDb(deps);
        const ref = db.collection(COLLECTIONS.users).doc(id);
        const snap = await ref.get();
        if (!snap.exists) throw new AppError('RESOURCE_NOT_FOUND');
        const user = snap.data() as UserDoc;
        await ref.update({
          status: body.status,
          session_epoch: user.session_epoch + 1,
          updated_at: new Date().toISOString(),
        });
        await deps.firebaseAdmin.setCustomClaims(id, {
          status: body.status,
          session_epoch: user.session_epoch + 1,
        });
        await deps.firebaseAdmin.signOutUserGlobal(id);
        if (body.status !== 'active') await removePushTokens(db, id, deps.pushTopics);
        await deps.authContext.invalidate(id);

        await writeAuditLog(db, auth, {
          action: 'ADMIN_USER_STATUS_CHANGED',
          resourceType: 'user',
          resourceId: id,
          reason: body.reason,
          metadata: { status: body.status },
        });
        res.status(200).json({ id, status: body.status });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/admin/users/:id/role',
    requirePermission('role:assign'),
    requireRecentAuth(600),
    validate({ params: IdParamSchema, body: AdminSetUserRoleRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { id } = res.locals.validated!.params as { id: string };
        const body = res.locals.validated!.body as { role: UserDoc['role']; reason: string };
        if (id === auth.userId) {
          throw new AppError('RBAC_FORBIDDEN', { detail: 'cannot_change_own_role' });
        }
        // These accounts belong to a doctor or a pharmacy, and only that employer makes them.
        if (EMPLOYEE_ROLES.has(body.role)) throw new AppError('VALIDATION_FAILED', { detail: 'employer_makes_this_account' });
        const db = requireDb(deps);
        const approvalId = randomUUID();
        await db.collection(COLLECTIONS.pendingApprovals).doc(approvalId).set({
          id: approvalId,
          target_user_id: id,
          new_role: body.role,
          reason: body.reason,
          requested_by: auth.userId,
          approved_by: null,
          executed: false,
          created_at: new Date().toISOString(),
        });
        await writeAuditLog(db, auth, {
          action: 'ROLE_CHANGE_REQUESTED',
          resourceType: 'pending_approval',
          resourceId: approvalId,
          metadata: { target_user_id: id, role: body.role },
        });
        res.status(202).json({ pending_approval_id: approvalId });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/admin/approvals/:id/approve',
    requirePermission('role:assign'),
    requireRecentAuth(600),
    validate({ params: IdParamSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { id } = res.locals.validated!.params as { id: string };
        const db = requireDb(deps);
        const ref = db.collection(COLLECTIONS.pendingApprovals).doc(id);
        const snap = await ref.get();
        if (!snap.exists) throw new AppError('RESOURCE_NOT_FOUND');
        const ap = snap.data() as {
          id: string;
          target_user_id: string;
          new_role: UserDoc['role'];
          requested_by: string;
          executed: boolean;
        };
        if (ap.requested_by === auth.userId) {
          throw new AppError('RBAC_FORBIDDEN', { detail: 'two_person_rule_requires_second_admin' });
        }
        // Claimed in a transaction so a double click or two admins cannot run one approval twice.
        const nextEpoch = await db.runTransaction(async (tx) => {
          const targetRef = db.collection(COLLECTIONS.users).doc(ap.target_user_id);
          const [fresh, targetSnap] = [await tx.get(ref), await tx.get(targetRef)];
          if (fresh.data()?.executed === true) return null;
          if (!targetSnap.exists) throw new AppError('RESOURCE_NOT_FOUND');
          const epoch = Number((targetSnap.data() as UserDoc).session_epoch ?? 0) + 1;
          const nowIso = new Date().toISOString();
          tx.update(targetRef, { role: ap.new_role, session_epoch: epoch, updated_at: nowIso });
          tx.update(ref, { approved_by: auth.userId, executed: true, approved_at: nowIso });
          return epoch;
        });
        if (nextEpoch !== null) {
          await deps.firebaseAdmin.setCustomClaims(ap.target_user_id, {
            role: ap.new_role,
            session_epoch: nextEpoch,
          });
          await deps.firebaseAdmin.signOutUserGlobal(ap.target_user_id);
          await deps.authContext.invalidate(ap.target_user_id);
          await writeAuditLog(db, auth, {
            action: 'ROLE_CHANGE_APPROVED',
            resourceType: 'user',
            resourceId: ap.target_user_id,
            metadata: { approval_id: id, new_role: ap.new_role },
          });
        }
        res.status(200).json({ id, approved: true, executed: true });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/admin/practitioners/:id/license',
    requirePermission('license:manage'),
    requireRecentAuth(600),
    validate({ params: IdParamSchema, body: AdminSetLicenseStatusRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { id } = res.locals.validated!.params as { id: string };
        const body = res.locals.validated!.body as {
          license_status: PractitionerDoc['license_status'];
          reason: string;
          license_expires_at?: string;
        };
        const db = requireDb(deps);
        const nowIso = new Date().toISOString();
        const ref = db.collection(COLLECTIONS.practitioners).doc(id);
        const snap = await ref.get();
        if (!snap.exists) throw new AppError('RESOURCE_NOT_FOUND');
        await ref.update({
          license_status: body.license_status,
          license_status_changed_at: nowIso,
          ...(body.license_expires_at ? { license_expires_at: body.license_expires_at } : {}),
        });
        const shouldRevoke =
          body.license_status === 'suspended' || body.license_status === 'revoked';
        if (shouldRevoke) {
          const userRef = db.collection(COLLECTIONS.users).doc(id);
          const userSnap = await userRef.get();
          const nextEpoch = userSnap.exists
            ? Number((userSnap.data() as UserDoc).session_epoch ?? 0) + 1
            : 1;
          await userRef.update({ session_epoch: nextEpoch, updated_at: nowIso });
          await deps.firebaseAdmin.setCustomClaims(id, {
            licenseStatus: body.license_status,
            session_epoch: nextEpoch,
          });
          await deps.firebaseAdmin.signOutUserGlobal(id);
        } else {
          await deps.firebaseAdmin.setCustomClaims(id, { licenseStatus: body.license_status });
        }
        await deps.authContext.invalidate(id);

        await writeAuditLog(db, auth, {
          action: 'LICENSE_STATUS_UPDATED',
          resourceType: 'practitioner',
          resourceId: id,
          reason: body.reason,
          metadata: { license_status: body.license_status },
        });
        if (body.license_status !== snap.data()?.license_status) {
          await enqueueOutboxNotification(db, {
            user_id: id,
            channel: 'push',
            template: body.license_status === 'verified' ? 'account_approved' : 'account_licence_changed',
            payload: {},
          });
        }
        res.status(200).json({
          id,
          license_status: body.license_status,
          license_status_changed_at: nowIso,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/admin/facilities', requirePermission('facility:manage'), async (req, res, next) => {
    try {
      const db = requireDb(deps);
      const facType = typeof req.query.type === 'string' ? req.query.type.trim() : '';
      const rawLimit = Number(req.query.limit ?? 200);
      const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 500 ? rawLimit : 200;
      let q: Query = db.collection(COLLECTIONS.facilities);
      if (['hospital', 'clinic', 'pharmacy', 'ambulance_service'].includes(facType)) {
        q = q.where('type', '==', facType);
      }
      const snap = await q.limit(limit).get();
      res.status(200).json({ data: snap.docs.map((d) => d.data() as FacilityDoc) });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/admin/facilities',
    requirePermission('facility:manage'),
    validate({ body: AdminFacilityInputSchema }),
    async (_req, res, next) => {
      try {
        const body = res.locals.validated!.body as {
          name: string;
          type: FacilityDoc['type'];
          address?: string;
          phone?: string;
          license_number?: string;
        };
        const db = requireDb(deps);
        const id = randomUUID();
        const doc: FacilityDoc = {
          id,
          name: body.name,
          type: body.type,
          address: body.address ?? null,
          phone: body.phone ?? null,
          license_number: body.license_number ?? null,
          is_active: true,
          created_at: new Date().toISOString(),
        };
        await db.collection(COLLECTIONS.facilities).doc(id).set(doc);
        await auditFacility(res.locals.auth!, id, 'FACILITY_CREATED');
        res.status(201).json(doc);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/admin/facilities/:id',
    requirePermission('facility:manage'),
    validate({ params: IdParamSchema, body: AdminFacilityPatchSchema }),
    async (_req, res, next) => {
      try {
        const { id } = res.locals.validated!.params as { id: string };
        const body = res.locals.validated!.body as Record<string, unknown>;
        const db = requireDb(deps);
        const ref = db.collection(COLLECTIONS.facilities).doc(id);
        const snap = await ref.get();
        if (!snap.exists) throw new AppError('RESOURCE_NOT_FOUND');
        await ref.update(body);
        await auditFacility(res.locals.auth!, id, 'FACILITY_UPDATED', { fields: Object.keys(body) });
        const updated = (await ref.get()).data() as FacilityDoc;
        res.status(200).json(updated);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/admin/facilities/:id/members',
    requirePermission('facility:manage'),
    validate({ params: IdParamSchema, body: AdminAddFacilityMemberRequestSchema }),
    async (_req, res, next) => {
      try {
        const { id } = res.locals.validated!.params as { id: string };
        const { practitioner_id } = res.locals.validated!.body as { practitioner_id: string };
        const db = requireDb(deps);
        const ref = db.collection(COLLECTIONS.practitioners).doc(practitioner_id);
        const [snap, facilitySnap] = await Promise.all([
          ref.get(),
          db.collection(COLLECTIONS.facilities).doc(id).get(),
        ]);
        if (!snap.exists || !facilitySnap.exists) throw new AppError('RESOURCE_NOT_FOUND');
        const pr = snap.data() as PractitionerDoc;
        await ref.update({
          facility_ids: FieldValue.arrayUnion(id),
          active_facility_id: pr.active_facility_id ?? id,
        });
        await deps.authContext.invalidate(practitioner_id);
        await auditFacility(res.locals.auth!, id, 'FACILITY_MEMBER_ADDED', { practitioner_id });
        res.status(200).json({ facility_id: id, practitioner_id, added: true });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/admin/audit-events',
    requirePermission('audit:read'),
    validate({ query: AdminAuditQuerySchema }),
    async (_req, res, next) => {
      try {
        const query = res.locals.validated!.query as {
          action?: string;
          outcome?: string;
          limit: number;
        };
        const db = requireDb(deps);
        // An exact action name (e.g. RX_DISPENSED) is filtered in Firestore (index: action+seq);
        // previously only the newest `limit` rows were fetched and then filtered, so older events
        // were invisible to the search. Partial text still falls back to a wider in-memory scan.
        const exactAction = query.action && /^[A-Z][A-Z0-9_]+$/.test(query.action) ? query.action : null;
        let q = db.collection(COLLECTIONS.systemLogs).orderBy('seq', 'desc');
        if (exactAction) {
          q = db
            .collection(COLLECTIONS.systemLogs)
            .where('action', '==', exactAction)
            .orderBy('seq', 'desc');
        }
        const paging = readPageParams(res.locals.validated!.query, deps.keyring.blindIndexKey);
        const need = windowSize(paging);
        const scan = exactAction || !query.action ? need : Math.max(need, 500);
        const snap = await q.limit(query.outcome ? Math.max(scan, 500) : scan).get();

        let rows = snap.docs.map((d) => d.data() as SystemLogDoc);
        if (query.action && !exactAction) rows = rows.filter((r) => r.action.includes(query.action!));
        if (query.outcome) rows = rows.filter((r) => r.outcome === query.outcome);
        const auditPage = toPage(rows, paging);
        rows = auditPage.data;

        res.status(200).json({
          data: rows.map((r) => ({
            id: r.id,
            occurred_at: r.occurred_at,
            actor: { id: r.actor_id, name: r.actor_name, role: r.actor_role },
            action: r.action,
            resource_type: r.resource_type,
            resource_id: r.resource_id,
            patient_mrn_last4: r.patient_mrn_last4,
            outcome: r.outcome,
            reason: r.reason,
            ip: r.ip,
          })),
          page: auditPage.page,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/admin/audit-events/export', requirePermission('audit:read'), async (_req, res, next) => {
    try {
      const db = requireDb(deps);
      const snap = await db
        .collection(COLLECTIONS.systemLogs)
        .orderBy('seq', 'desc')
        .limit(1000)
        .get();
      const lines = [toCsvRow(['seq', 'id', 'occurred_at', 'actor_id', 'actor_role', 'action', 'resource_type', 'outcome'])];
      for (const d of snap.docs) {
        const r = d.data() as SystemLogDoc;
        lines.push(
          toCsvRow([
            r.seq,
            r.id,
            r.occurred_at,
            r.actor_id ?? '',
            r.actor_role ?? '',
            r.action,
            r.resource_type,
            r.outcome,
          ]),
        );
      }
      await writeAuditLog(db, res.locals.auth ?? null, {
        action: 'AUDIT_LOG_EXPORTED',
        resourceType: 'system_logs',
        metadata: { row_count: snap.size },
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="smarthealth-audit.csv"');
      res.status(200).send(lines.join('\n'));
    } catch (err) {
      next(err);
    }
  });

  // The whole log is read twice a day and whenever an admin asks for it. In between, a visit reads only the entries
  // that are new since the last check. A broken chain is always checked again from the start.
  router.get(
    '/admin/audit-integrity',
    requirePermission('audit:read'),
    validate({ query: AdminAuditIntegrityQuerySchema }),
    async (_req, res, next) => {
      try {
        const db = requireDb(deps);
        const { full } = res.locals.validated!.query as { full?: 'true' | 'false' };
        const stored = full === 'true' ? null : await deps.redis.get(AUDIT_CHECK_KEY).catch(() => null);
        const last = stored ? (JSON.parse(stored) as { at: string; checkpoint: AuditCheckpoint }) : null;
        const known = last && Date.now() - Date.parse(last.at) < WHOLE_AUDIT_CHECK_MS ? last : null;
        const { checkpoint, ...result } = await verifyAuditChain(db, known?.checkpoint);
        const full_check_at = known?.at ?? result.verified_at;
        await (checkpoint
          ? deps.redis.set(AUDIT_CHECK_KEY, JSON.stringify({ at: full_check_at, checkpoint }), 'EX', WHOLE_AUDIT_CHECK_MS / 1000)
          : deps.redis.del(AUDIT_CHECK_KEY)
        ).catch(() => undefined);
        res.status(200).json({ ...result, full_check_at });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/admin/emergency-sessions',
    requirePermission('emergency_session:review'),
    validate({ query: AdminEmergencySessionsQuerySchema }),
    async (_req, res, next) => {
      try {
        const query = res.locals.validated!.query as { review_status?: string; limit: number };
        const paging = readPageParams(res.locals.validated!.query, deps.keyring.blindIndexKey);
        const db = requireDb(deps);
        const snap = await db
          .collection(COLLECTIONS.emergencySessions)
          .orderBy('started_at', 'desc')
          .limit(query.review_status ? Math.max(windowSize(paging), 500) : windowSize(paging))
          .get();
        let rows = snap.docs.map((d) => d.data() as EmergencySessionDoc);
        if (query.review_status) rows = rows.filter((r) => r.review_status === query.review_status);
        const sessionsPage = toPage(rows, paging);
        rows = sessionsPage.data;

        res.status(200).json({
          data: rows.map((r) => ({
            id: r.id,
            paramedic: { id: r.paramedic_id, name: r.paramedic_name },
            patient_mrn_last4: r.patient_mrn_last4,
            method: r.method,
            low_confidence: r.low_confidence,
            match_score_band: r.match_score_band,
            started_at: r.started_at,
            reason_code: r.reason_code,
            review_status: r.review_status,
          })),
          page: sessionsPage.page,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/admin/emergency-sessions/:id/review',
    requirePermission('emergency_session:review'),
    validate({ params: IdParamSchema, body: AdminReviewEmergencySessionRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { id } = res.locals.validated!.params as { id: string };
        const body = res.locals.validated!.body as {
          outcome: 'appropriate' | 'inappropriate';
          note: string;
        };
        const db = requireDb(deps);
        const reviewedAt = new Date().toISOString();
        const sessionRef = db.collection(COLLECTIONS.emergencySessions).doc(id);
        const sessionSnap = await sessionRef.get();
        if (!sessionSnap.exists) throw new AppError('RESOURCE_NOT_FOUND');
        const session = sessionSnap.data() as EmergencySessionDoc;
        await sessionRef.update({
          review_status: body.outcome,
          review_note: body.note,
          reviewed_by: auth.userId,
          reviewed_at: reviewedAt,
        });
        await writeAuditLog(db, auth, {
          action: 'EMERGENCY_SESSION_REVIEWED',
          resourceType: 'emergency_session',
          resourceId: id,
          patientId: session.patient_id,
          patientMrnLast4: session.patient_mrn_last4,
          metadata: { outcome: body.outcome },
        });
        res.status(200).json({ id, review_status: body.outcome, reviewed_at: reviewedAt });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/admin/security-flags', requirePermission('audit:read'), async (_req, res, next) => {
    try {
      const db = requireDb(deps);
      const snap = await db.collection(COLLECTIONS.securityFlags).limit(100).get();
      res.status(200).json({ data: snap.docs.map((d) => d.data()) });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/admin/drug-requests/:id/resolve',
    requirePermission('drug_catalog:manage'),
    validate({ params: IdParamSchema, body: AdminResolveDrugRequestSchema }),
    (_req, _res, next) => {
      // No drug-request queue exists yet. Say so instead of confirming a change that is not stored.
      next(new AppError('FEATURE_NOT_IMPLEMENTED', { detail: 'drug_requests_not_available' }));
    },
  );

  router.get('/admin/metrics', requirePermission('audit:read'), async (_req, res, next) => {
    try {
      const db = requireDb(deps);
      const since = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000 - 7 * 86_400_000).toISOString();
      const issued = db.collection(COLLECTIONS.prescriptions).where('issued_at', '>=', since);
      const [patAgg, rxSnap, bioAgg, flagSnap] = await Promise.all([
        db.collection(COLLECTIONS.patients).count().get(),
        issued.get(),
        // Re-enrolment retires the old template, so active templates equal enrolled patients.
        db.collection(COLLECTIONS.biometricTemplates).where('status', '==', 'active').count().get(),
        db
          .collection(COLLECTIONS.systemLogs)
          .where('action', '==', 'ASSISTANT_RED_FLAG')
          .where('occurred_at', '>=', since)
          .orderBy('occurred_at', 'desc') // the direction of the index; the emulator does not check this
          .count()
          .get(),
      ]);
      const patientCount = patAgg.data().count;
      const rxs = rxSnap.docs.map((d) => d.data() as PrescriptionDoc);
      const dispensedCount = rxs.filter((r) => r.status === 'dispensed').length;

      res.status(200).json({
        active_patients: patientCount,
        rx_issued_7d: rxs.length,
        dispense_rate: rxs.length > 0 ? Number((dispensedCount / rxs.length).toFixed(3)) : 0,
        override_rate_by_doctor: [],
        face_enrolment_coverage:
          patientCount > 0
            ? Number(Math.min(1, bioAgg.data().count / patientCount).toFixed(3))
            : 0,
        ai_red_flags_7d: flagSnap.data().count,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
