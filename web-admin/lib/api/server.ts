import type { ProblemDetails } from '@smarthealth/contracts';
import { ApiRequestError } from './errors';
import { API_BASE_URL, APP_VERSION } from '@/lib/env';

const API_BASE = API_BASE_URL;

export async function serverApiFetch<T>(
  path: string,
  accessToken: string,
  locale: 'ar' | 'en' = 'ar',
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    cache: 'no-store',
    // The free API server needs up to a minute to wake up. The page must not wait for it; see requireRole().
    signal: AbortSignal.timeout(8_000),
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'X-Client': `web/${APP_VERSION}`,
      'Accept-Language': locale,
      'X-Request-Id': crypto.randomUUID(),
    },
  });

  const data = (await res.json().catch(() => ({}))) as Partial<ProblemDetails> & T;
  if (!res.ok) {
    throw new ApiRequestError(res.status, data);
  }
  return data as T;
}
