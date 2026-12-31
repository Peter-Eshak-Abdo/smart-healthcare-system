import { sign, verify } from 'node:crypto';
import type { AdminSystemHealth, HealthState } from '@smarthealth/contracts';
import { keyPoolStatus } from '../../ai/key-pool.js';
import { parseGeminiKeyPool } from '../../ai/llm-router.js';
import type { AppDeps } from '../../app-deps.js';
import { BACKUP_POLICY, lastGoodBackup } from '../../backup/service.js';
import { COLLECTIONS } from '../../firebase/firestore-types.js';
import { DAILY_READ_LIMIT } from '../../firebase/read-meter.js';
import { createSmsSender, pushServiceState } from '../../integrations/notifier.js';
import { InMemoryRedis } from '../../integrations/redis.js';
import { cryptoReadiness, signingReadiness, type Ed25519KeyPair } from '../../security/crypto/keyring.js';

type Component = AdminSystemHealth['components'][number];
type Check = Partial<Omit<Component, 'name'>> & { state: HealthState };

const SLOW_MS = 1500;
const QUEUE_LATE_MS = 5 * 60_000;

async function timed(name: Component['name'], check: () => Promise<Check>): Promise<Component> {
  const started = performance.now();
  let out: Check;
  try {
    out = await check();
  } catch {
    // The reason is in the server log of the failing call; the page only says that it failed.
    out = { state: 'down', detail: 'unreachable' };
  }
  return { name, latency_ms: Math.round(performance.now() - started), detail: null, value: null, ...out };
}

const canSign = (pair: Ed25519KeyPair): boolean => {
  const probe = Buffer.from('smarthealth-health-check');
  return verify(null, probe, pair.publicKey, sign(null, probe, pair.privateKey));
};

export async function checkSystemHealth(deps: AppDeps): Promise<AdminSystemHealth> {
  const { db, env } = deps;
  const geminiKeys = parseGeminiKeyPool(env);
  const pool = keyPoolStatus(geminiKeys);

  const components = await Promise.all([
    timed('database', async () => {
      if (!db) return { state: 'down', detail: 'not_configured' };
      const started = performance.now();
      await db.collection(COLLECTIONS.auditMeta).limit(1).get();
      return performance.now() - started > SLOW_MS ? { state: 'degraded', detail: 'slow' } : { state: 'ok' };
    }),
    timed('cache', async () => {
      if ((await deps.redis.ping()) !== 'PONG') return { state: 'down', detail: 'unreachable' };
      // Works, but one-time codes and limits are forgotten when the server restarts.
      return deps.redis instanceof InMemoryRedis ? { state: 'degraded', detail: 'in_memory' } : { state: 'ok' };
    }),
    timed('encryption_keys', async () =>
      cryptoReadiness(deps.keyring).ok ? { state: 'ok' } : { state: 'down', detail: 'missing' },
    ),
    timed('signing_keys', async () => {
      if (!env.RX_SIGNING_PRIVATE_KEY || !env.EMERGENCY_CARD_SIGNING_PRIVATE_KEY) {
        return { state: 'down', detail: 'missing' };
      }
      if (signingReadiness(deps.keyring).length > 0) return { state: 'down', detail: 'rejected' };
      const ok = canSign(deps.keyring.rxKey) && canSign(deps.keyring.emergencyCardKey);
      return ok ? { state: 'ok' } : { state: 'down', detail: 'rejected' };
    }),
    timed('ai_assistant', async () => {
      const ready = pool.keys.filter((k) => k.state === 'ready').length;
      if (geminiKeys.length === 0 && !env.GROQ_API_KEY) return { state: 'off', detail: 'rules_only', value: 0 };
      if (ready > 0) return { state: 'ok', value: ready };
      return { state: 'degraded', detail: env.GROQ_API_KEY ? 'backup_provider' : 'rules_only', value: 0 };
    }),
    timed('push', () => pushServiceState(env)),
    timed('sms', async () => (createSmsSender(env) ? { state: 'ok' } : { state: 'off', detail: 'not_configured' })),
    timed('notification_queue', async () => {
      if (!db) return { state: 'down', detail: 'not_configured' };
      const outbox = db.collection(COLLECTIONS.outboxEvents);
      const [waiting, oldest] = await Promise.all([
        outbox.where('status', '==', 'pending').count().get(),
        outbox.where('status', '==', 'pending').orderBy('created_at', 'asc').limit(1).get(),
      ]);
      const since = oldest.docs[0]?.data().created_at as string | undefined;
      const late = since !== undefined && Date.now() - Date.parse(since) > QUEUE_LATE_MS;
      return { state: late ? 'degraded' : 'ok', detail: late ? 'late' : null, value: waiting.data().count };
    }),
    timed('backups', async () => {
      const last = db ? await lastGoodBackup(db) : null;
      if (!last) return { state: 'degraded', detail: 'never' };
      const hours = Math.floor((Date.now() - Date.parse(last.started_at)) / 3_600_000);
      // Two hours of slack, because the free server can be asleep when the backup is due.
      return hours > BACKUP_POLICY.interval_hours + 2
        ? { state: 'degraded', detail: 'late', value: hours }
        : { state: 'ok', value: hours };
    }),
  ]);

  const vital = new Set(['database', 'encryption_keys', 'signing_keys']);
  const state: HealthState = components.some((c) => c.state === 'down' && vital.has(c.name))
    ? 'down'
    : components.some((c) => c.state === 'down' || c.state === 'degraded')
      ? 'degraded'
      : 'ok';

  const reads = deps.readMeter.snapshot();
  return {
    state,
    checked_at: new Date().toISOString(),
    version: env.APP_VERSION,
    commit: env.GIT_COMMIT,
    uptime_sec: Math.floor(process.uptime()),
    memory_mb: Math.round(process.memoryUsage().rss / 1_048_576),
    components,
    database_reads: { today: reads.reads, saved_today: reads.saved, daily_limit: DAILY_READ_LIMIT },
    ai: { ...pool, backup_provider: Boolean(env.GROQ_API_KEY) },
  };
}
