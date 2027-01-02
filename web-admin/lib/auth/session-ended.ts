import { ApiRequestError } from '@/lib/api/errors';
import { roleOfPath } from '@/lib/auth/roles';

/** What the API answers when the sign-in itself is no longer good. Other 401s (a wrong pickup code) are about the request. */
const ENDED = new Set(['AUTH_TOKEN_MISSING', 'AUTH_TOKEN_INVALID', 'AUTH_TOKEN_EXPIRED', 'AUTH_SESSION_REVOKED']);
/** What Firebase says when it refuses to renew the sign-in, for example after signing out on another device. */
const REFUSED = new Set(['auth/user-token-expired', 'auth/user-disabled', 'auth/user-not-found', 'auth/invalid-user-token', 'auth/invalid-refresh-token']);
const LAST = 'sh-session-ended';

let leaving = false;
/** While somebody signs out on purpose, that page decides where to go next. */
export function setLeaving(value: boolean): void {
  leaving = value;
}

export const isRefusedByFirebase = (err: unknown): boolean => REFUSED.has(String((err as { code?: unknown } | null)?.code));
export const isSessionEnded = (err: unknown): boolean => err instanceof ApiRequestError && err.status === 401 && ENDED.has(err.code);
export const sessionEndedError = (): ApiRequestError => new ApiRequestError(401, { code: 'AUTH_SESSION_REVOKED' });

/** True inside a portal, where nothing works without a sign-in. Public pages ask the API as guests. */
export const needsSession = (): boolean => typeof window !== 'undefined' && roleOfPath(window.location.pathname) !== null;

/**
 * Leads to the sign-in page, and back here afterwards. Many requests of one page fail together: only the first one counts.
 * A second end within a few seconds stays on the page, so that two pages can never send a person back and forth.
 */
export function leaveForSignIn(go: (href: string) => void = (href) => window.location.replace(href)): void {
  if (leaving || !needsSession()) return;
  leaving = true;
  try {
    if (Date.now() - Number(sessionStorage.getItem(LAST) ?? 0) < 15_000) return;
    sessionStorage.setItem(LAST, String(Date.now()));
  } catch {
    // Private window without storage: going to the sign-in page is still right.
  }
  const { pathname, search } = window.location;
  const prefix = /^\/en(\/|$)/.test(pathname) ? '/en' : '';
  go(`${prefix}/login?${new URLSearchParams({ reason: 'session', next: pathname + search }).toString()}`);
}
