import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  classifyFailure,
  keyPoolStatus,
  maskKey,
  nextQuotaDay,
  resetKeyPoolForTest,
  setAiLogger,
} from '../../src/ai/key-pool.js';
import { LlmRouter } from '../../src/ai/llm-router.js';

const googleError = (quotaId: string, retry = '34s') =>
  new Error(
    JSON.stringify({
      error: {
        code: 429,
        status: 'RESOURCE_EXHAUSTED',
        details: [{ violations: [{ quotaId }] }, { retryDelay: retry }],
      },
    }),
  );
const PER_DAY = googleError('GenerateRequestsPerDayPerProjectPerModel-FreeTier');
const PER_MINUTE = googleError('GenerateRequestsPerMinutePerProjectPerModel-FreeTier');

const KEYS = ['AIzaFakeKeyForTests-aaaa1111', 'AIzaFakeKeyForTests-bbbb2222', 'AIzaFakeKeyForTests-cccc3333'];

class PoolRouter extends LlmRouter {
  readonly calls: string[] = [];
  constructor(private readonly answer: (key: string, model: string) => string | Error, groq = false) {
    super({ GEMINI_API_KEYS: KEYS.join(','), ...(groq ? { GROQ_API_KEY: 'groq-test-123456' } : {}) });
  }
  protected override async callGemini(key: string, model: string): Promise<string> {
    this.calls.push(key);
    const out = this.answer(key, model);
    if (out instanceof Error) throw out;
    return out;
  }
  protected override async callGroq(): Promise<string> {
    return '{"ok":true}';
  }
  ask() {
    return this.generateStructured({
      systemPrompt: 's',
      messages: [{ role: 'user', content: 'hi' }],
      schema: z.object({ ok: z.boolean() }),
      fallback: () => ({ ok: false }),
    });
  }
}

describe('AI key pool', () => {
  beforeEach(() => resetKeyPoolForTest());

  it('tells a used-up day from a used-up minute, a bad key and an unrelated problem', () => {
    expect(classifyFailure(PER_DAY)).toBe('per_day');
    expect(classifyFailure(PER_MINUTE)).toBe('per_minute');
    expect(classifyFailure(new Error('429 RESOURCE_EXHAUSTED'))).toBe('per_minute');
    expect(classifyFailure(new Error('API key not valid. Please pass a valid API key.'))).toBe('rejected');
    expect(classifyFailure(Object.assign(new Error('no'), { status: 403 }))).toBe('rejected');
    expect(classifyFailure(new Error('Gemini timeout'))).toBe('other');
    expect(classifyFailure(new Error('503 UNAVAILABLE: overloaded'))).toBe('other');
  });

  it('rests a key until midnight in California when its day is used up', () => {
    // 20:00 UTC in January is 12:00 in Los Angeles; in July it is 13:00.
    expect(new Date(nextQuotaDay(Date.parse('2027-01-10T20:00:00Z'))).toISOString()).toBe('2027-01-11T08:00:00.000Z');
    expect(new Date(nextQuotaDay(Date.parse('2027-07-10T20:00:00Z'))).toISOString()).toBe('2027-07-11T07:00:00.000Z');
  });

  it('goes round the circle, stays on the key that works, and skips resting keys', async () => {
    const router = new PoolRouter((key) => (key === KEYS[1] ? '{"ok":true}' : key === KEYS[0] ? PER_DAY : PER_MINUTE));
    expect((await router.ask()).provider).toBe('gemini');
    expect((await router.ask()).provider).toBe('gemini');
    expect(router.calls).toEqual([KEYS[0], KEYS[1], KEYS[1]]);

    // The second key runs out as well: the search goes on to the third and wraps round past the first.
    const next = new PoolRouter((key) => (key === KEYS[2] ? '{"ok":true}' : PER_MINUTE));
    await next.ask();
    expect(next.calls).toEqual([KEYS[1], KEYS[2]]);
    const status = keyPoolStatus(KEYS);
    expect(status.keys.map((k) => k.reason)).toEqual(['per_day', 'per_minute', null]);
    expect(status.calls.gemini).toBe(3);
  });

  it('answers from the backup provider, then from the local rules, when every key is resting', async () => {
    const withGroq = new PoolRouter(() => PER_DAY, true);
    expect((await withGroq.ask()).provider).toBe('groq');
    const alone = new PoolRouter(() => '{"ok":true}');
    const out = await alone.ask();
    expect(out.provider).toBe('deterministic_fallback');
    expect(out.data).toEqual({ ok: false });
    expect(alone.calls).toEqual([]); // resting keys are not even tried
  });

  it('does not blame the key for a timeout: it tries the next model once', async () => {
    const router = new PoolRouter(() => new Error('Gemini timeout'));
    await router.ask();
    expect(router.calls).toHaveLength(2);
    expect(keyPoolStatus(KEYS).keys.every((k) => k.state === 'ready')).toBe(true);
  });

  it('never writes a whole key to the log or the health page', async () => {
    const lines: unknown[] = [];
    setAiLogger({ warn: vi.fn((...a: unknown[]) => void lines.push(a)), info: vi.fn() } as never);
    await new PoolRouter(() => PER_DAY).ask();
    const text = JSON.stringify([lines, keyPoolStatus(KEYS)]);
    expect(lines.length).toBeGreaterThan(0);
    for (const key of KEYS) {
      expect(text).not.toContain(key);
      expect(text).toContain(maskKey(key));
    }
    expect(maskKey('short')).toBe('****');
    setAiLogger({ warn: () => undefined, info: () => undefined });
  });
});
