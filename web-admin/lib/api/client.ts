'use client';

import type { ProblemDetails } from '@smarthealth/contracts';
import { isRefusedByFirebase, isSessionEnded, leaveForSignIn, needsSession, sessionEndedError } from '@/lib/auth/session-ended';
import { getFirebaseIdToken } from '@/lib/firebase/client';
import { isOffline, reportCall } from '@/lib/net/status';
import { offlineError, requireOnline } from '@/lib/net/guard';
import { announceSnapshot, isKept, LIVE_AGAIN } from '@/lib/offline/snapshots';
import { load, save, type Saved } from '@/lib/offline/vault';
import { announceChange } from './changes';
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

const GET_TIMEOUT_MS = 30_000;
/** A face picture or an AI answer may take a while, and the free server may be asleep. */
const CHANGE_TIMEOUT_MS = 90_000;
/** After this long a saved copy is shown while the live answer is still on its way. */
const PATIENCE_MS = 5_000;
const TRIES = 3;

/** These work, or give up quietly, without a connection: no window should appear for them. */
const QUIET = [/^\/v1\/notifications/, /^\/v1\/me\/preferences$/, /^\/v1\/assistant\//, /^\/v1\/auth\/logout$/, /^\/v1\/patients\/me\/doses/];

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** A 500 that is not in the API's own error format comes from a proxy whose connection to the API broke. */
const isPassing = (res: Response) =>
  [502, 503, 504].includes(res.status) || (res.status === 500 && !res.headers.get('content-type')?.includes('json'));

async function send(path: string, opts: ApiCallOptions): Promise<Response> {
  const change = Boolean(opts.method && opts.method !== 'GET');
  // Sending a change twice is safe only when the server can recognise it.
  const tries = change && !opts.idempotencyKey ? 1 : TRIES;
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await sendOnce(path, opts);
      const last = attempt >= tries || !isPassing(res);
      // The daily limit of the database does not pass in a second.
      if (last || (await isQuota(res))) {
        reportCall(res.status >= 500 ? 'server' : 'ok');
        return res;
      }
    } catch (err) {
      if (opts.signal?.aborted || isSessionEnded(err)) throw err;
      if (attempt >= tries || isOffline()) {
        reportCall('unreachable');
        throw err;
      }
    }
    await pause(400 * 2 ** (attempt - 1) * (0.75 + Math.random() / 2));
  }
}

async function isQuota(res: Response): Promise<boolean> {
  const body = (await readJson(res.clone()).catch(() => undefined)) as Partial<ProblemDetails> | undefined;
  return body?.detail === 'database_quota_exceeded';
}

async function sendOnce(path: string, opts: ApiCallOptions): Promise<Response> {
  const token = await getFirebaseIdToken().catch((err: unknown) => {
    if (isRefusedByFirebase(err)) return undefined;
    throw err;
  });
  // Without a sign-in every answer here would be 401, so the request is not even sent.
  if (!token && needsSession() && !isOffline()) {
    leaveForSignIn();
    throw sessionEndedError();
  }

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
    signal: AbortSignal.any([
      AbortSignal.timeout(opts.method && opts.method !== 'GET' ? CHANGE_TIMEOUT_MS : GET_TIMEOUT_MS),
      ...(opts.signal ? [opts.signal] : []),
    ]),
  });
}

async function readJson(res: Response): Promise<unknown> {
  const contentType = res.headers.get('content-type') ?? '';
  return contentType.includes('json') ? ((await res.json()) as unknown) : undefined;
}

async function problem(res: Response): Promise<ApiRequestError> {
  const err = new ApiRequestError(res.status, ((await readJson(res)) as Partial<ProblemDetails> | undefined) ?? {});
  if (isSessionEnded(err)) leaveForSignIn();
  return err;
}

async function fetchLive<T>(path: string, opts: ApiCallOptions): Promise<T> {
  const res = await send(path, opts);
  if (res.ok && opts.method && opts.method !== 'GET') announceChange();
  if (res.status === 204) {
    return undefined as T;
  }
  if (!res.ok) throw await problem(res);
  return (await readJson(res)) as T;
}

/** An outage, as opposed to an answer such as "not allowed" or "not found". */
const isOutage = (err: unknown) => (err instanceof ApiRequestError ? err.status >= 500 || err.status === 0 : true);

/** The live answer, or the saved copy when the server is down, out of reach or very slow. */
async function fetchKept<T>(path: string, opts: ApiCallOptions): Promise<T> {
  let servedCopy = false;
  const live = fetchLive<T>(path, opts).then(async (value) => {
    await save(path, value);
    announceSnapshot(null);
    if (servedCopy) window.dispatchEvent(new Event(LIVE_AGAIN));
    return value;
  });
  const showCopy = (copy: Saved<T>): T => {
    servedCopy = true;
    announceSnapshot(copy.at);
    return copy.value;
  };
  const late = pause(PATIENCE_MS).then(() => load<T>(path));
  try {
    const first = await Promise.race([live.then((value) => ({ value })), late.then((copy) => (copy ? { copy } : null))]);
    if (first === null) return await live;
    if ('value' in first) return first.value;
    live.catch(() => undefined); // the copy is on the screen; a failure now changes nothing
    return showCopy(first.copy);
  } catch (err) {
    const copy = isOutage(err) && !opts.signal?.aborted ? await load<T>(path) : null;
    if (!copy) throw err;
    return showCopy(copy);
  }
}

export async function apiFetch<T>(path: string, opts: ApiCallOptions = {}): Promise<T> {
  if (!opts.method || opts.method === 'GET') {
    return isKept(path) ? fetchKept<T>(path, opts) : fetchLive<T>(path, opts);
  }
  if (isOffline()) {
    if (QUIET.some((re) => re.test(path))) throw offlineError();
    await requireOnline();
  }
  return fetchLive<T>(path, opts);
}

/** For file downloads. Errors look the same as with `apiFetch`. */
export async function apiFetchBlob(path: string): Promise<{ blob: Blob; filename: string | null }> {
  const res = await send(path, {});
  if (!res.ok) throw await problem(res);
  const filename = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? null;
  return { blob: await res.blob(), filename };
}
