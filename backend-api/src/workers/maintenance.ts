import type { Firestore } from 'firebase-admin/firestore';
import { BACKUP_POLICY, backupMustWait, lastGoodBackup, startBackup, type BackupDeps } from '../backup/service.js';
import { COLLECTIONS } from '../firebase/firestore-types.js';

const KEEP_NOTIFICATIONS_DAYS = 90;
const BATCH = 300;

/** Notifications older than 90 days, read or not. The audit log keeps the real history. */
export async function removeOldNotifications(db: Firestore, now = Date.now()): Promise<number> {
  const before = new Date(now - KEEP_NOTIFICATIONS_DAYS * 86_400_000).toISOString();
  const old = await db.collection(COLLECTIONS.notifications).where('created_at', '<', before).limit(BATCH).get();
  const batch = db.batch();
  for (const d of old.docs) batch.delete(d.ref);
  if (!old.empty) await batch.commit();
  return old.size;
}

/** Messages to outside tills are a log of a week, not a record. */
export async function removeOldPosMessages(db: Firestore, now = Date.now()): Promise<number> {
  const old = await db.collection(COLLECTIONS.posDeliveries).where('at', '<', new Date(now - 7 * 86_400_000).toISOString()).limit(BATCH).get();
  const batch = db.batch();
  for (const d of old.docs) batch.delete(d.ref);
  if (!old.empty) await batch.commit();
  return old.size;
}

/** Makes the daily backup as soon as the last good one is a day old, also after the server was asleep. */
export async function runMaintenance(deps: BackupDeps, now = Date.now()): Promise<'backup' | 'nothing_due' | 'waits_for_reads'> {
  await removeOldNotifications(deps.db, now);
  await removeOldPosMessages(deps.db, now);
  const last = await lastGoodBackup(deps.db);
  if (last && now - Date.parse(last.started_at) < BACKUP_POLICY.interval_hours * 3_600_000) return 'nothing_due';
  if (await backupMustWait(deps)) return 'waits_for_reads';
  const { done } = await startBackup(deps, { scope: 'clinical', trigger: 'scheduled' });
  await done;
  return 'backup';
}

export function startMaintenanceWorker(deps: BackupDeps, intervalMs = 30 * 60_000): { stop: () => void } {
  const run = () =>
    void runMaintenance(deps).catch((err: unknown) => {
      deps.logger.error({ err: err instanceof Error ? err.message : 'unknown' }, 'Maintenance run failed');
    });
  // Not at once: the first minutes after a start belong to the people who woke the server up.
  const first = setTimeout(run, 3 * 60_000);
  const timer = setInterval(run, intervalMs);
  first.unref();
  timer.unref();
  return {
    stop: () => {
      clearTimeout(first);
      clearInterval(timer);
    },
  };
}
