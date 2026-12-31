import type { Logger } from 'pino';

/**
 * Shared memory of the AI key pool: which key works, which one ran out, and until when. It lives in the
 * process because the API runs as one instance; after a restart the first failure teaches it again.
 */

export type KeyFailure = 'per_minute' | 'per_day' | 'rejected' | 'other';
type Provider = 'gemini' | 'groq' | 'deterministic_fallback';

interface Block {
  until: number;
  reason: Exclude<KeyFailure, 'other'>;
}

const ALL_MODELS = '*';
const blocks = new Map<string, Block>();
const calls: Record<Provider, number> = { gemini: 0, groq: 0, deterministic_fallback: 0 };
let cursor = 0;
let lastSuccessAt: string | null = null;

/** Set at start-up. Until then nothing is logged, so scripts and tests stay quiet. */
export let aiLogger: Pick<Logger, 'warn' | 'info'> = { warn: () => undefined, info: () => undefined };
export function setAiLogger(logger: Pick<Logger, 'warn' | 'info'>): void {
  aiLogger = logger;
}

/** `AIza...x9Qk`. Short keys are hidden completely. */
export const maskKey = (key: string): string =>
  key.length >= 20 ? `${key.slice(0, 4)}...${key.slice(-4)}` : '****';

/**
 * Google answers 429 RESOURCE_EXHAUSTED for both limits. Only the quota id inside the details tells
 * them apart (`...PerDay...` or `...PerMinute...`), and the difference is a minute or a whole day.
 */
export function classifyFailure(err: unknown): KeyFailure {
  const e = err as { message?: unknown; status?: unknown } | null;
  const msg = typeof e?.message === 'string' ? e.message : String(err);
  const status = Number(e?.status) || 0;
  if (status === 429 || /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    return /per[_\s-]?day|daily/i.test(msg) ? 'per_day' : 'per_minute';
  }
  if (status === 401 || status === 403 || /API_KEY_INVALID|API key (not valid|expired)|PERMISSION_DENIED|UNAUTHENTICATED/i.test(msg)) {
    return 'rejected';
  }
  return 'other';
}

/** Daily quotas start again at midnight in California, whatever the season. */
export function nextQuotaDay(now: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hourCycle: 'h23',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return now + (86_400 - (part('hour') * 3600 + part('minute') * 60 + part('second'))) * 1000;
}

function cooldownEnd(failure: Block['reason'], err: unknown, now: number): number {
  if (failure === 'per_day') return nextQuotaDay(now);
  if (failure === 'rejected') return now + 60 * 60_000;
  // Google suggests a wait, such as "retryDelay":"34s". Never less than 5 s or more than 5 min.
  const hint = Number(/retryDelay\W+(\d+(?:\.\d+)?)s/.exec(err instanceof Error ? err.message : '')?.[1]);
  return now + Math.min(300_000, Math.max(5_000, hint ? hint * 1000 : 60_000));
}

export function noteFailure(key: string, model: string, err: unknown): KeyFailure {
  const failure = classifyFailure(err);
  if (failure === 'other') {
    aiLogger.warn({ provider: 'gemini', key: maskKey(key), model, failure }, 'AI call failed; trying the next model');
    return failure;
  }
  const until = cooldownEnd(failure, err, Date.now());
  // Quotas count per key and model, but a rejected key is bad for every model.
  blocks.set(`${key}|${failure === 'rejected' ? ALL_MODELS : model}`, { until, reason: failure });
  aiLogger.warn(
    { provider: 'gemini', key: maskKey(key), model, failure, retry_at: new Date(until).toISOString() },
    'AI key is resting; moving on to the next key',
  );
  return failure;
}

export function blockedUntil(key: string, model: string): number {
  return Math.max(blocks.get(`${key}|${model}`)?.until ?? 0, blocks.get(`${key}|${ALL_MODELS}`)?.until ?? 0);
}

/** Where the circle starts: the key that answered last. */
export const poolStart = (size: number): number => (size > 0 ? cursor % size : 0);

export function noteCall(provider: Provider, keyIndex?: number): void {
  calls[provider] += 1;
  if (provider === 'deterministic_fallback') return;
  lastSuccessAt = new Date().toISOString();
  if (keyIndex !== undefined) cursor = keyIndex;
}

export function keyPoolStatus(keys: string[], now = Date.now()) {
  return {
    keys: keys.map((key) => {
      const active = [...blocks.entries()].filter(([id, b]) => id.startsWith(`${key}|`) && b.until > now);
      // The block that ends last says why the key is not fully usable.
      const worst = active.map(([, b]) => b).sort((a, b) => b.until - a.until)[0];
      return {
        key: maskKey(key),
        state: worst ? ('cooling_down' as const) : ('ready' as const),
        reason: worst?.reason ?? null,
        retry_at: worst ? new Date(worst.until).toISOString() : null,
      };
    }),
    calls: { ...calls },
    last_success_at: lastSuccessAt,
  };
}

export function resetKeyPoolForTest(): void {
  blocks.clear();
  cursor = 0;
  lastSuccessAt = null;
  calls.gemini = 0;
  calls.groq = 0;
  calls.deterministic_fallback = 0;
}
