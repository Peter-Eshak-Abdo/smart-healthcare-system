import { createHash, randomUUID } from 'node:crypto';
import type { Auth } from 'firebase-admin/auth';
import { FieldPath, type Firestore } from 'firebase-admin/firestore';
import type { Logger } from 'pino';
import type { AppEnv } from '../config/env.js';
import { COLLECTIONS } from '../firebase/firestore-types.js';
import { DAILY_READ_LIMIT, type ReadMeter } from '../firebase/read-meter.js';
import type { RedisClientLike } from '../integrations/redis.js';
import type { Keyring } from '../security/crypto/keyring.js';
import { AppError } from '../shared/errors.js';
import { readBackup, totalDocuments, writeBackup, type BackupRecord } from './format.js';

export interface BackupDoc {
  id: string;
  status: 'running' | 'completed' | 'failed';
  scope: 'clinical' | 'full';
  trigger: 'manual' | 'scheduled' | 'cli';
  started_at: string;
  finished_at: string | null;
  duration_ms: number | null;
  size_bytes: number;
  raw_bytes: number;
  chunk_count: number;
  document_count: number;
  account_count: number;
  collections: Record<string, number>;
  sha256: string | null;
  verified_at: string | null;
  error: string | null;
}

export interface BackupDeps {
  db: Firestore;
  fbAuth: Auth | null;
  redis: Pick<RedisClientLike, 'set' | 'del'>;
  keyring: Keyring;
  env: Pick<AppEnv, 'FIREBASE_PROJECT_ID'> & Partial<Pick<AppEnv, 'APP_ENV'>>;
  /** What was read today. Without it, as in the command line tool, a backup is never held back. */
  readMeter?: Pick<ReadMeter, 'snapshot'>;
  logger: Pick<Logger, 'info' | 'error' | 'warn'>;
}

/** How much can be lost (one day) and how fast the platform is back (measured in the restore drill). */
export const BACKUP_POLICY = {
  interval_hours: 24,
  keep_daily: 7,
  keep_weekly: 4,
  keep_monthly: 3,
  rpo_hours: 24,
  rto_minutes: 30,
} as const;

/** The seed scripts can rebuild these, and reading them every night would use up the free quota. */
export const REFERENCE_COLLECTIONS: readonly string[] = [
  COLLECTIONS.drugReference,
  COLLECTIONS.drugInteractions,
  COLLECTIONS.icd10Reference,
  COLLECTIONS.allergensReference,
  COLLECTIONS.specialtiesReference,
];

/**
 * Left out on purpose: the backups themselves, and rows that only matter for minutes. Restoring old
 * outbox events would send last week's messages again; restoring codes or tokens would revive them.
 */
export const TEMPORARY_COLLECTIONS: readonly string[] = [
  COLLECTIONS.backups,
  COLLECTIONS.backupChunks,
  COLLECTIONS.outboxEvents,
  COLLECTIONS.pushTokens,
  COLLECTIONS.idempotencyKeys,
  COLLECTIONS.verifySessions,
  COLLECTIONS.dispenseLeases,
  COLLECTIONS.shareCodes,
  COLLECTIONS.aiCache,
  COLLECTIONS.posDeliveries,
];

export function backupCollections(scope: 'clinical' | 'full'): string[] {
  return Object.values(COLLECTIONS).filter(
    (name) => !TEMPORARY_COLLECTIONS.includes(name) && (scope === 'full' || !REFERENCE_COLLECTIONS.includes(name)),
  );
}

const PAGE = 500;
const LOCK = 'backup:lock';
const LOCK_SECONDS = 900;

async function* readEverything(deps: BackupDeps, scope: 'clinical' | 'full'): AsyncGenerator<BackupRecord> {
  for (const name of backupCollections(scope)) {
    let query = deps.db.collection(name).orderBy(FieldPath.documentId()).limit(PAGE);
    for (;;) {
      const page = await query.get();
      for (const doc of page.docs) yield { c: name, i: doc.id, d: doc.data() };
      const last = page.docs.at(-1);
      if (!last || page.size < PAGE) break;
      query = deps.db.collection(name).orderBy(FieldPath.documentId()).startAfter(last).limit(PAGE);
    }
  }
  if (!deps.fbAuth) return;
  let token: string | undefined;
  do {
    const page = await deps.fbAuth.listUsers(1000, token);
    for (const u of page.users) {
      yield {
        a: {
          uid: u.uid,
          email: u.email ?? null,
          phone: u.phoneNumber ?? null,
          name: u.displayName ?? null,
          email_verified: u.emailVerified,
          disabled: u.disabled,
          claims: u.customClaims ?? {},
        },
      };
    }
    token = page.pageToken;
  } while (token);
}

/** Only our own fixed codes reach the page and the log; anything else could quote a record. */
const errorCode = (err: unknown): string => {
  const message = err instanceof Error ? err.message : '';
  return /^backup_[a-z_]+/.exec(message)?.[0] ?? 'backup_failed';
};

/** Free reads that stay for the people who use the system that day. */
export const READS_FOR_PEOPLE = 5_000;

/**
 * A backup reads every record once. On the free plan that can use up the day and lock everybody out, so it waits for the
 * next day when too few reads are left. One that would not fit into a whole day is made all the same.
 */
export async function backupMustWait(deps: BackupDeps): Promise<boolean> {
  if (!deps.readMeter || deps.env.APP_ENV !== 'production') return false;
  const cost = (await lastGoodBackup(deps.db))?.document_count ?? 0;
  const fits = (used: number) => used + cost + READS_FOR_PEOPLE <= DAILY_READ_LIMIT;
  return fits(0) && !fits(deps.readMeter.snapshot().reads);
}

export interface StartedBackup {
  backup: BackupDoc;
  /** Resolves when the backup is finished, whether it worked or not. */
  done: Promise<BackupDoc>;
}

export async function startBackup(
  deps: BackupDeps,
  input: { scope: BackupDoc['scope']; trigger: BackupDoc['trigger'] },
): Promise<StartedBackup> {
  if (await backupMustWait(deps)) {
    throw new AppError('INTERNAL_ERROR', { statusOverride: 503, detail: 'backup_waits_for_reads' });
  }
  const id = randomUUID();
  if ((await deps.redis.set(LOCK, id, 'EX', LOCK_SECONDS, 'NX')) === null) {
    throw new AppError('CONFLICT_VERSION', { detail: 'backup_already_running' });
  }
  const started = Date.now();
  const backup: BackupDoc = {
    id,
    status: 'running',
    ...input,
    started_at: new Date(started).toISOString(),
    finished_at: null,
    duration_ms: null,
    size_bytes: 0,
    raw_bytes: 0,
    chunk_count: 0,
    document_count: 0,
    account_count: 0,
    collections: {},
    sha256: null,
    verified_at: null,
    error: null,
  };
  const ref = deps.db.collection(COLLECTIONS.backups).doc(id);

  const run = async (): Promise<BackupDoc> => {
    let patch: Partial<BackupDoc>;
    try {
      const out = await writeBackup(
        deps.keyring,
        { id, project: deps.env.FIREBASE_PROJECT_ID ?? 'unknown', scope: input.scope, created_at: backup.started_at },
        readEverything(deps, input.scope),
        async (data, seq) => {
          await deps.db
            .collection(COLLECTIONS.backupChunks)
            .doc(`${id}_${String(seq).padStart(5, '0')}`)
            .set({ backup_id: id, seq, data });
        },
      );
      patch = {
        status: 'completed',
        size_bytes: out.size,
        raw_bytes: out.rawSize,
        chunk_count: out.chunks,
        document_count: totalDocuments(out.counts),
        account_count: out.counts.accounts,
        collections: out.counts.collections,
        sha256: out.sha256,
      };
      await ref.update(patch);
      // A backup nobody has read back is only a hope, so each one is rehearsed straight away.
      const check = await verifyBackup(deps, id);
      patch.verified_at = check.ok ? new Date().toISOString() : null;
      if (!check.ok) patch = { ...patch, status: 'failed', error: check.error };
    } catch (err) {
      patch = { status: 'failed', error: errorCode(err) };
    }
    patch.finished_at = new Date().toISOString();
    patch.duration_ms = Date.now() - started;
    const result = { ...backup, ...patch };
    try {
      await ref.update(patch);
      if (result.status === 'completed') await removeExpired(deps);
    } catch (err) {
      deps.logger.error({ backup_id: id, err: errorCode(err) }, 'Could not record the end of a backup');
    }
    await deps.redis.del(LOCK).catch(() => undefined);
    const { status, scope, document_count, size_bytes, duration_ms, error } = result;
    deps.logger[status === 'completed' ? 'info' : 'error'](
      { backup_id: id, status, scope, document_count, size_bytes, duration_ms, error },
      'Backup finished',
    );
    return result;
  };

  try {
    await ref.set(backup);
  } catch (err) {
    await deps.redis.del(LOCK).catch(() => undefined);
    throw err;
  }
  return { backup, done: run() };
}

export async function loadBackupFile(db: Firestore, id: string): Promise<{ backup: BackupDoc; file: Buffer }> {
  const backup = (await db.collection(COLLECTIONS.backups).doc(id).get()).data() as BackupDoc | undefined;
  if (!backup || backup.chunk_count === 0) throw new AppError('RESOURCE_NOT_FOUND');
  const parts: Buffer[] = [];
  for (let seq = 0; seq < backup.chunk_count; seq += 1) {
    const snap = await db.collection(COLLECTIONS.backupChunks).doc(`${id}_${String(seq).padStart(5, '0')}`).get();
    if (!snap.exists) throw new Error('backup_part_missing');
    parts.push(Buffer.from(snap.data()!.data as Uint8Array));
  }
  return { backup, file: Buffer.concat(parts) };
}

export async function verifyBackup(deps: Pick<BackupDeps, 'db' | 'keyring'>, id: string) {
  const started = Date.now();
  let checksum_ok = false;
  try {
    const { backup, file } = await loadBackupFile(deps.db, id);
    checksum_ok = createHash('sha256').update(file).digest('hex') === backup.sha256;
    if (!checksum_ok) throw new Error('backup_checksum_mismatch');
    const { counts } = readBackup(deps.keyring, file);
    return {
      ok: true,
      checksum_ok,
      document_count: totalDocuments(counts),
      account_count: counts.accounts,
      duration_ms: Date.now() - started,
      error: null,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    return {
      ok: false,
      checksum_ok,
      document_count: 0,
      account_count: 0,
      duration_ms: Date.now() - started,
      error: errorCode(err),
    };
  }
}

/** Newest of each of the last 7 days, 4 weeks and 3 months stay. The newest good one always stays. */
export function expiredBackups(
  rows: Array<Pick<BackupDoc, 'id' | 'status' | 'started_at'>>,
  now = Date.now(),
): string[] {
  const good = rows
    .filter((r) => r.status === 'completed')
    .sort((a, b) => b.started_at.localeCompare(a.started_at));
  const keep = new Set<string>();
  const keepNewestPer = (bucket: (iso: string) => string, limit: number) => {
    const seen = new Set<string>();
    for (const row of good) {
      const key = bucket(row.started_at);
      if (seen.has(key)) continue;
      if (seen.size === limit) break;
      seen.add(key);
      keep.add(row.id);
    }
  };
  keepNewestPer((iso) => iso.slice(0, 10), BACKUP_POLICY.keep_daily);
  // Whole weeks since the epoch, which began on a Thursday; +3 days makes them start on Monday.
  keepNewestPer((iso) => String(Math.floor((Date.parse(iso) / 86_400_000 + 3) / 7)), BACKUP_POLICY.keep_weekly);
  keepNewestPer((iso) => iso.slice(0, 7), BACKUP_POLICY.keep_monthly);
  return rows
    .filter((r) => {
      if (r.status === 'completed') return !keep.has(r.id);
      // Failed ones stay visible for a week; one that is still "running" after a day has crashed.
      return now - Date.parse(r.started_at) > (r.status === 'failed' ? 7 : 1) * 86_400_000;
    })
    .map((r) => r.id);
}

export async function removeExpired(deps: Pick<BackupDeps, 'db' | 'logger'>): Promise<number> {
  const all = await deps.db.collection(COLLECTIONS.backups).get();
  const expired = expiredBackups(all.docs.map((d) => d.data() as BackupDoc));
  for (const id of expired) {
    for (;;) {
      const parts = await deps.db.collection(COLLECTIONS.backupChunks).where('backup_id', '==', id).limit(100).get();
      if (parts.empty) break;
      const batch = deps.db.batch();
      for (const p of parts.docs) batch.delete(p.ref);
      await batch.commit();
    }
    await deps.db.collection(COLLECTIONS.backups).doc(id).delete();
  }
  if (expired.length > 0) deps.logger.info({ removed: expired.length }, 'Old backups removed');
  return expired.length;
}

export async function lastGoodBackup(db: Firestore): Promise<BackupDoc | null> {
  const snap = await db.collection(COLLECTIONS.backups).orderBy('started_at', 'desc').limit(30).get();
  return snap.docs.map((d) => d.data() as BackupDoc).find((b) => b.status === 'completed') ?? null;
}
