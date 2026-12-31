'use client';

import type { ProblemDetails } from '@smarthealth/contracts';
import { getFirebaseIdToken } from '@/lib/firebase/client';
import { ApiRequestError } from './errors';
import { BROWSER_API_BASE, APP_VERSION } from '@/lib/env';

const API_BASE = BROWSER_API_BASE;

export interface ApiCallOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Multipart upload; the browser sets the Content-Type boundary. Mutually exclusive with `body`. */
  formData?: FormData;
  locale?: 'ar' | 'en';
  idempotencyKey?: string;
  ifMatch?: string;
  signal?: AbortSignal;
  /** Extra request headers, e.g. `X-Step-Up-Token`. */
  headers?: Record<string, string>;
}

async function send(path: string, opts: ApiCallOptions): Promise<Response> {
  const token = await getFirebaseIdToken();

  const headers = new Headers({
    'X-Client': `web/${APP_VERSION}`,
    'Accept-Language':
      opts.locale ??
      (typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'ar'),
    'X-Request-Id': crypto.randomUUID(),
  });
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (opts.idempotencyKey) {
    headers.set('Idempotency-Key', opts.idempotencyKey);
  }
  if (opts.ifMatch) {
    headers.set('If-Match', opts.ifMatch);
  }
  for (const [k, v] of Object.entries(opts.headers ?? {})) headers.set(k, v);
  if (opts.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  return fetch(`${API_BASE}${path}`, {
    method: opts.method ?? 'GET',
    headers,
    ...(opts.formData ? { body: opts.formData } : opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
    ...(opts.signal ? { signal: opts.signal } : {}),
  });
}

async function readJson(res: Response): Promise<unknown> {
  const contentType = res.headers.get('content-type') ?? '';
  return contentType.includes('json') ? ((await res.json()) as unknown) : undefined;
}

const problem = async (res: Response) =>
  new ApiRequestError(res.status, ((await readJson(res)) as Partial<ProblemDetails> | undefined) ?? {});

/** Sent after every saved change; the cached answers of other pages may show the old state. */
export const DATA_CHANGED = 'sh:data-changed';

export async function apiFetch<T>(path: string, opts: ApiCallOptions = {}): Promise<T> {
  const res = await send(path, opts);
  if (res.ok && opts.method && opts.method !== 'GET') window.dispatchEvent(new Event(DATA_CHANGED));
  if (res.status === 204) {
    return undefined as T;
  }
  if (!res.ok) throw await problem(res);
  return (await readJson(res)) as T;
}

/** For file downloads. Errors look the same as with `apiFetch`. */
export async function apiFetchBlob(path: string): Promise<{ blob: Blob; filename: string | null }> {
  const res = await send(path, {});
  if (!res.ok) throw await problem(res);
  const filename = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? null;
  return { blob: await res.blob(), filename };
}
