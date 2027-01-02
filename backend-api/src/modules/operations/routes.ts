import { BackupIdParamSchema, CreateBackupRequestSchema, type BackupDto } from '@smarthealth/contracts';
import { Router } from 'express';
import type { AppDeps } from '../../app-deps.js';
import {
  BACKUP_POLICY,
  loadBackupFile,
  startBackup,
  verifyBackup,
  type BackupDoc,
} from '../../backup/service.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS } from '../../firebase/firestore-types.js';
import { requirePermission, requireRecentAuth } from '../../middleware/authorize.js';
import { describe } from '../../integrations/notification-catalog.js';
import { createSmsSender } from '../../integrations/notifier.js';
import { oneSignalReady, webPushReady } from '../../integrations/push-channels.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import { checkSystemHealth } from './health.js';

const toDto = (doc: BackupDoc): BackupDto => {
  const { chunk_count, ...backup } = doc;
  void chunk_count; // How the file is stored is nobody's business outside the API.
  return backup;
};

/** The health monitor and the backup panel of the admin portal. */
export function operationsRoutes(deps: AppDeps): Router {
  const router = Router();
  const operator = requirePermission('system:manage');
  let cached: { at: number; result: ReturnType<typeof checkSystemHealth> } | null = null;

  router.get('/admin/system-health', operator, async (_req, res, next) => {
    try {
      // Several open admin tabs share one check.
      if (!cached || Date.now() - cached.at > 5_000) cached = { at: Date.now(), result: checkSystemHealth(deps) };
      res.status(200).json(await cached.result);
    } catch (err) {
      cached = null;
      next(err);
    }
  });

  router.get('/admin/notifications', operator, async (_req, res, next) => {
    try {
      const snap = await requireDb(deps).collection(COLLECTIONS.outboxEvents).orderBy('created_at', 'desc').limit(30).get();
      const { env } = deps;
      res.status(200).json({
        channels: { onesignal: oneSignalReady(env), webpush: webPushReady(env), fcm: env.FCM_ENABLED, sms: createSmsSender(env) !== null },
        data: snap.docs.map((d) => {
          const e = d.data();
          return {
            id: e.id, channel: e.channel, title: describe(e.template).title, status: e.status, attempts: e.attempts ?? 0,
            created_at: e.created_at, sent_at: e.sent_at ?? null, delivery: e.delivery ?? [],
          };
        }),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/backups', operator, async (_req, res, next) => {
    try {
      const snap = await requireDb(deps)
        .collection(COLLECTIONS.backups)
        .orderBy('started_at', 'desc')
        .limit(30)
        .get();
      res.status(200).json({ data: snap.docs.map((d) => toDto(d.data() as BackupDoc)), policy: BACKUP_POLICY });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/admin/backups',
    operator,
    validate({ body: CreateBackupRequestSchema }),
    async (_req, res, next) => {
      try {
        const db = requireDb(deps);
        const { scope } = res.locals.validated!.body as { scope: BackupDoc['scope'] };
        const { backup, done } = await startBackup({ ...deps, db }, { scope, trigger: 'manual' });
        void done; // The page polls the list; `done` never rejects.
        await writeAuditLog(db, res.locals.auth!, {
          action: 'BACKUP_STARTED',
          resourceType: 'backup',
          resourceId: backup.id,
          metadata: { scope },
        });
        res.status(202).json(toDto(backup));
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/admin/backups/:backupId/verify',
    operator,
    validate({ params: BackupIdParamSchema }),
    async (_req, res, next) => {
      try {
        const db = requireDb(deps);
        const { backupId } = res.locals.validated!.params as { backupId: string };
        const result = await verifyBackup({ ...deps, db }, backupId);
        if (result.ok) {
          await db.collection(COLLECTIONS.backups).doc(backupId).update({ verified_at: new Date().toISOString() });
        }
        await writeAuditLog(db, res.locals.auth!, {
          action: 'BACKUP_VERIFIED',
          resourceType: 'backup',
          resourceId: backupId,
          metadata: { ok: result.ok },
        });
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  // The file is encrypted, but it is still every record of every patient: ask for the password again.
  router.get(
    '/admin/backups/:backupId/download',
    operator,
    requireRecentAuth(600),
    validate({ params: BackupIdParamSchema }),
    async (_req, res, next) => {
      try {
        const db = requireDb(deps);
        const { backupId } = res.locals.validated!.params as { backupId: string };
        const { backup, file } = await loadBackupFile(db, backupId);
        await writeAuditLog(db, res.locals.auth!, {
          action: 'BACKUP_DOWNLOADED',
          resourceType: 'backup',
          resourceId: backupId,
          metadata: { size_bytes: file.length },
        });
        const stamp = backup.started_at.slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="smarthealth-${stamp}-${backupId.slice(0, 8)}.shbk"`);
        res.status(200).send(file);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
