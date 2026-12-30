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

export async function apiFetch<T>(path: string, opts: ApiCallOptions = {}): Promise<T> {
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

  const res = await fetch(`${API_BASE}${path}`, {
    method: opts.method ?? 'GET',
    headers,
    ...(opts.formData ? { body: opts.formData } : opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
    ...(opts.signal ? { signal: opts.signal } : {}),
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get('content-type') ?? '';
  const data = contentType.includes('json') ? ((await res.json()) as unknown) : undefined;

  if (!res.ok) {
    throw new ApiRequestError(res.status, (data as Partial<ProblemDetails> | undefined) ?? {});
  }
  return data as T;
}
