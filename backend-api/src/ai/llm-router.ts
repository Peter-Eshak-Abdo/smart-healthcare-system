import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { request as undiciRequest } from 'undici';
import type { z } from 'zod';
import type { AppEnv } from '../config/env.js';
import { aiLogger, blockedUntil, noteCall, noteFailure, poolStart } from './key-pool.js';
import { estimateTokens } from './prompt-compressor.js';

export type ModelTier = 'tier1' | 'tier2';

export interface LlmMessage {
  role: 'user' | 'assistant';
  content: string;
  imageBase64?: string;
  imageMimeType?: string;
}

export interface LlmRouterResult<T> {
  data: T;
  provider: 'gemini' | 'groq' | 'deterministic_fallback';
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface LlmGenerateOptions<T> {
  tier?: ModelTier;
  systemPrompt: string;
  messages: LlmMessage[];
  schema: z.ZodType<T>;
  fallback: () => T;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1] ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  const jsonSlice =
    firstBrace >= 0 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;
  return JSON.parse(jsonSlice);
}

export function parseGeminiKeyPool(
  env: Partial<Pick<AppEnv, 'GEMINI_API_KEY' | 'GEMINI_API_KEYS'>>,
): string[] {
  const keys = new Set<string>();
  if (env.GEMINI_API_KEYS) {
    for (const part of env.GEMINI_API_KEYS.split(',')) {
      const k = part.trim();
      if (k.length >= 10) keys.add(k);
    }
  }
  if (env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length >= 10) {
    keys.add(env.GEMINI_API_KEY.trim());
  }
  return Array.from(keys);
}

/** Models the providers have shut down (checked 2026-12-29). Old deployment settings keep working. */
const RETIRED_MODELS: Record<string, string> = {
  'gemini-2.0-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-2.0-flash': 'gemini-3.6-flash',
  'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-2.5-flash': 'gemini-3.6-flash',
  'llama-3.1-8b-instant': 'openai/gpt-oss-20b',
  'llama-3.3-70b-versatile': 'openai/gpt-oss-120b',
};
const currentModel = (id: string): string => RETIRED_MODELS[id] ?? id;

/** `Groq HTTP 429` -> 429. The provider's own message stays out of the log. */
const groqStatus = (err: unknown): number | null =>
  Number(/Groq HTTP (\d{3})/.exec(err instanceof Error ? err.message : '')?.[1]) || null;

/** How long Gemini may be silent before the backup provider is asked too. */
const PATIENCE_MS: Record<ModelTier, number> = { tier1: 3_000, tier2: 4_500 };

interface Search {
  tier: ModelTier;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  deadline: number;
  inputTokens: number;
  /** Aborted as soon as an answer is chosen, which also ends the call that lost. */
  done: AbortController;
}

const pause = <V>(ms: number, value: V, signal: AbortSignal): Promise<V> =>
  new Promise((resolve) => {
    const timer = setTimeout(() => resolve(value), ms);
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  });

/** The first result that is not null, or null when there is none. The promises never reject. */
const firstAnswer = <V>(answers: Array<Promise<V | null>>): Promise<V | null> =>
  Promise.any(answers.map(async (a) => (await a) ?? Promise.reject(new Error('no answer')))).catch(() => null);

export class LlmRouter {
  private readonly geminiKeys: string[];
  private readonly tier1GeminiModels: string[];
  private readonly tier2GeminiModels: string[];
  private readonly groqApiKey: string | undefined;
  private readonly groqTier1Model: string;
  private readonly groqTier2Model: string;

  constructor(
    env: Partial<
      Pick<
        AppEnv,
        | 'GEMINI_API_KEY'
        | 'GEMINI_API_KEYS'
        | 'GEMINI_MODEL'
        | 'GEMINI_TIER1_MODEL'
        | 'GEMINI_TIER2_MODEL'
        | 'GROQ_API_KEY'
        | 'GROQ_MODEL'
        | 'GROQ_TIER1_MODEL'
        | 'GROQ_TIER2_MODEL'
      >
    >,
  ) {
    this.geminiKeys = parseGeminiKeyPool(env);
    this.tier1GeminiModels = Array.from(
      new Set([currentModel(env.GEMINI_TIER1_MODEL || 'gemini-3.5-flash-lite'), 'gemini-3.1-flash-lite']),
    );
    this.tier2GeminiModels = Array.from(
      new Set([
        currentModel(env.GEMINI_TIER2_MODEL || env.GEMINI_MODEL || 'gemini-3.6-flash'),
        'gemini-3.5-flash-lite',
      ]),
    );
    this.groqApiKey = env.GROQ_API_KEY;
    this.groqTier1Model = currentModel(env.GROQ_TIER1_MODEL || 'openai/gpt-oss-20b');
    this.groqTier2Model = currentModel(
      env.GROQ_TIER2_MODEL || env.GROQ_MODEL || 'openai/gpt-oss-120b',
    );
  }

  hasLiveProvider(): boolean {
    return this.geminiKeys.length > 0 || Boolean(this.groqApiKey);
  }

  /**
   * Gemini answers first. If it has said nothing after a few seconds, the backup provider is asked as well and the
   * first usable answer wins, so that one slow provider is hardly noticed. The rules on this server answer when both
   * fail or the time is over.
   */
  async generateStructured<T>(opts: LlmGenerateOptions<T>): Promise<LlmRouterResult<T>> {
    const tier = opts.tier ?? 'tier1';
    const timeoutMs = opts.timeoutMs ?? 8_000;
    const search: Search = {
      tier,
      temperature: opts.temperature ?? 0.2,
      // Hidden reasoning counts towards the limit, and a cut-off JSON reply is useless.
      maxTokens: Math.max(opts.maxTokens ?? 0, 900),
      timeoutMs,
      deadline: Date.now() + timeoutMs * 1.5,
      inputTokens: estimateTokens(`${opts.systemPrompt}\n${opts.messages.map((m) => m.content).join('\n')}`),
      done: new AbortController(),
    };
    const hasImage = opts.messages.some((m) => Boolean(m.imageBase64));

    const gemini = this.askGemini(opts, search, hasImage);
    let answer: LlmRouterResult<T> | null;
    if (!this.groqApiKey || hasImage) {
      answer = await gemini; // The backup provider reads text only.
    } else {
      const patience = Math.min(PATIENCE_MS[tier], timeoutMs / 2);
      const early = await Promise.race([gemini, pause(patience, 'slow' as const, search.done.signal)]);
      answer = early === 'slow' || early === null ? await firstAnswer([gemini, this.askGroq(opts, search)]) : early;
    }
    search.done.abort();
    if (answer) return answer;

    noteCall('deterministic_fallback');
    return {
      data: opts.fallback(),
      provider: 'deterministic_fallback',
      model: 'local-rag-v2',
      inputTokens: 0,
      outputTokens: 0,
    };
  }

  /**
   * The best model is tried on every key before a smaller model is used, starting with the key that worked last and
   * going round the circle from there.
   */
  private async askGemini<T>(opts: LlmGenerateOptions<T>, search: Search, hasImage: boolean): Promise<LlmRouterResult<T> | null> {
    const isOver = () => search.done.signal.aborted || Date.now() >= search.deadline;
    models: for (const model of search.tier === 'tier1' ? this.tier1GeminiModels : this.tier2GeminiModels) {
      const start = poolStart(this.geminiKeys.length);
      for (let i = 0; i < this.geminiKeys.length; i += 1) {
        const index = (start + i) % this.geminiKeys.length;
        const apiKey = this.geminiKeys[index]!;
        if (isOver()) return null;
        if (blockedUntil(apiKey, model) > Date.now()) continue;
        try {
          const rawText = await this.callGemini(
            apiKey,
            model,
            opts.systemPrompt,
            opts.messages,
            search.temperature,
            search.maxTokens,
            Math.min(search.timeoutMs, search.deadline - Date.now()),
            search.done.signal,
          );
          const validated = opts.schema.safeParse(extractJsonObject(rawText));
          // The model answered in the wrong shape; another key would not change that.
          if (!validated.success) continue models;
          if (search.done.signal.aborted) return null;
          noteCall('gemini', index);
          return {
            data: validated.data,
            provider: 'gemini',
            model,
            inputTokens: search.inputTokens + (hasImage ? 258 : 0),
            outputTokens: estimateTokens(rawText),
          };
        } catch (err) {
          if (search.done.signal.aborted) return null; // The backup provider was faster; nothing is wrong with the key.
          // Used-up quota or a rejected key: the next key may still work. Anything else (timeout,
          // overloaded model, cut-off reply) is about the model, so try the next one.
          if (noteFailure(apiKey, model, err) === 'other') continue models;
        }
      }
    }
    return null;
  }

  private async askGroq<T>(opts: LlmGenerateOptions<T>, search: Search): Promise<LlmRouterResult<T> | null> {
    const model = search.tier === 'tier1' ? this.groqTier1Model : this.groqTier2Model;
    try {
      const rawText = await this.callGroq(
        model,
        opts.systemPrompt,
        opts.messages,
        search.temperature,
        search.maxTokens,
        search.timeoutMs,
        search.done.signal,
      );
      const validated = opts.schema.safeParse(extractJsonObject(rawText));
      if (!validated.success || search.done.signal.aborted) return null;
      noteCall('groq');
      return {
        data: validated.data,
        provider: 'groq',
        model,
        inputTokens: search.inputTokens,
        outputTokens: estimateTokens(rawText),
      };
    } catch (err) {
      if (!search.done.signal.aborted) {
        aiLogger.warn({ provider: 'groq', status: groqStatus(err) }, 'Backup AI provider failed');
      }
      return null;
    }
  }

  protected async callGemini(
    apiKey: string,
    model: string,
    systemPrompt: string,
    messages: LlmMessage[],
    temperature: number,
    maxTokens: number,
    timeoutMs: number,
    done?: AbortSignal,
  ): Promise<string> {
    const client = new GoogleGenAI({ apiKey });
    const contents = messages.map((m) => {
      const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [
        { text: m.content },
      ];
      if (m.imageBase64) {
        parts.push({
          inlineData: {
            data: m.imageBase64,
            mimeType: m.imageMimeType ?? 'image/jpeg',
          },
        });
      }
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

    const controller = new AbortController();
    const stop = () => controller.abort();
    const timer = setTimeout(stop, timeoutMs);
    done?.addEventListener('abort', stop, { once: true });
    try {
      const response = await Promise.race([
        client.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: systemPrompt,
            temperature,
            maxOutputTokens: maxTokens,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            abortSignal: controller.signal,
          },
        }),
        new Promise<never>((_resolve, reject) => {
          controller.signal.addEventListener('abort', () => reject(new Error('Gemini timeout')));
        }),
      ]);

      const text = response.text;
      if (!text) throw new Error('Empty Gemini response');
      return text;
    } finally {
      clearTimeout(timer);
      done?.removeEventListener('abort', stop);
    }
  }

  protected async callGroq(
    model: string,
    systemPrompt: string,
    messages: LlmMessage[],
    temperature: number,
    maxTokens: number,
    timeoutMs: number,
    done?: AbortSignal,
  ): Promise<string> {
    if (!this.groqApiKey) throw new Error('Groq API key not configured');

    const res = await undiciRequest('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.groqApiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: maxTokens,
        ...(model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages.map((m) => ({ role: m.role, content: m.content })),
        ],
      }),
      ...(done ? { signal: done } : {}),
      headersTimeout: timeoutMs,
      bodyTimeout: timeoutMs,
    });

    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw new Error(`Groq HTTP ${res.statusCode}`);
    }

    const body = (await res.body.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = body.choices?.[0]?.message?.content;
    if (!content) throw new Error('Empty Groq response');
    return content;
  }
}
