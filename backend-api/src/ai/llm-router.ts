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

  async generateStructured<T>(opts: LlmGenerateOptions<T>): Promise<LlmRouterResult<T>> {
    const tier = opts.tier ?? 'tier1';
    const temperature = opts.temperature ?? 0.2;
    // Hidden reasoning counts towards the limit, and a cut-off JSON reply is useless.
    const maxTokens = Math.max(opts.maxTokens ?? 0, 900);
    const timeoutMs = opts.timeoutMs ?? 8_000;

    const inputText = `${opts.systemPrompt}\n${opts.messages.map((m) => m.content).join('\n')}`;
    const estInputTokens = estimateTokens(inputText);
    const hasImage = opts.messages.some((m) => Boolean(m.imageBase64));

    const geminiModels = tier === 'tier1' ? this.tier1GeminiModels : this.tier2GeminiModels;
    // One slow provider must not use up the patient's patience: the whole search has a time limit.
    const deadline = Date.now() + timeoutMs * 2;

    // 1. Primary: Gemini. The best model is tried on every key before a smaller model is used, starting
    //    with the key that worked last and going round the circle from there.
    models: for (const model of geminiModels) {
      const start = poolStart(this.geminiKeys.length);
      for (let i = 0; i < this.geminiKeys.length; i += 1) {
        const index = (start + i) % this.geminiKeys.length;
        const apiKey = this.geminiKeys[index]!;
        const now = Date.now();
        if (now >= deadline) break models;
        if (blockedUntil(apiKey, model) > now) continue;
        try {
          const rawText = await this.callGemini(
            apiKey,
            model,
            opts.systemPrompt,
            opts.messages,
            temperature,
            maxTokens,
            Math.min(timeoutMs, deadline - now),
          );
          const parsed = extractJsonObject(rawText);
          const validated = opts.schema.safeParse(parsed);
          if (validated.success) {
            noteCall('gemini', index);
            return {
              data: validated.data,
              provider: 'gemini',
              model,
              inputTokens: estInputTokens + (hasImage ? 258 : 0),
              outputTokens: estimateTokens(rawText),
            };
          }
          continue models; // The model answered in the wrong shape; another key would not change that.
        } catch (err) {
          // Used-up quota or a rejected key: the next key may still work. Anything else (timeout,
          // overloaded model, cut-off reply) is about the model, so try the next one.
          if (noteFailure(apiKey, model, err) === 'other') continue models;
        }
      }
    }

    // 2. Secondary: Groq API (text-only fallback)
    if (this.groqApiKey && !hasImage) {
      const groqModel = tier === 'tier1' ? this.groqTier1Model : this.groqTier2Model;
      try {
        const rawText = await this.callGroq(
          groqModel,
          opts.systemPrompt,
          opts.messages,
          temperature,
          maxTokens,
          timeoutMs,
        );
        const parsed = extractJsonObject(rawText);
        const validated = opts.schema.safeParse(parsed);
        if (validated.success) {
          noteCall('groq');
          return {
            data: validated.data,
            provider: 'groq',
            model: groqModel,
            inputTokens: estInputTokens,
            outputTokens: estimateTokens(rawText),
          };
        }
      } catch (err) {
        aiLogger.warn({ provider: 'groq', status: groqStatus(err) }, 'Backup AI provider failed');
      }
    }

    // 3. Tier 3: Zero-Cost Deterministic Local Fallback
    noteCall('deterministic_fallback');
    return {
      data: opts.fallback(),
      provider: 'deterministic_fallback',
      model: 'local-rag-v2',
      inputTokens: 0,
      outputTokens: 0,
    };
  }

  protected async callGemini(
    apiKey: string,
    model: string,
    systemPrompt: string,
    messages: LlmMessage[],
    temperature: number,
    maxTokens: number,
    timeoutMs: number,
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
    const timer = setTimeout(() => controller.abort(), timeoutMs);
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
    }
  }

  protected async callGroq(
    model: string,
    systemPrompt: string,
    messages: LlmMessage[],
    temperature: number,
    maxTokens: number,
    timeoutMs: number,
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
