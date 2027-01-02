import type { MeResponse } from '@smarthealth/contracts';
import { ApiRequestError } from '@/lib/api/errors';

export type WebLocale = 'ar' | 'en';

export function localePrefix(locale: WebLocale): string {
  return locale === 'ar' ? '' : `/${locale}`;
}

/** People with a licence of their own. A secretary or a pharmacy employee works under the licence of the employer. */
const STAFF_ROLES = new Set<MeResponse['role']>(['doctor', 'pharmacist', 'pharmacy_manager', 'paramedic']);

/**
 * Single source of truth for "where does this account land after sign-in".
 * Staff whose licence is not verified land on the pending screen instead of a portal,
 * which is what prevents the old /login -> /doctor -> /not-authorized -> /login loop.
 */
export function resolvePortalHome(
  me: Pick<MeResponse, 'role' | 'status' | 'practitioner'>,
  locale: WebLocale,
): string {
  const prefix = localePrefix(locale);
  if (me.status !== 'active' && me.status !== 'pending_verification') {
    return `${prefix}/not-authorized?reason=suspended`;
  }
  if (STAFF_ROLES.has(me.role) && me.practitioner?.license_status !== 'verified') {
    return `${prefix}/pending-approval`;
  }
  switch (me.role) {
    case 'patient':
      return `${prefix}/patient`;
    case 'doctor':
      return `${prefix}/doctor`;
    case 'secretary':
      return `${prefix}/desk`;
    case 'pharmacist':
    case 'pharmacy_manager':
    case 'pharmacy_staff':
      return `${prefix}/pharmacy`;
    case 'paramedic':
      return `${prefix}/er`;
    case 'admin':
      return `${prefix}/admin`;
    default:
      return `${prefix}/not-authorized`;
  }
}

/** Only allow same-origin relative `next` targets (no open redirects). */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return null;
  // Browsers drop tabs and line breaks inside an address: '/<tab>/evil.example' would become '//evil.example'.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f]/.test(next)) return null;
  if (/^\/(en\/)?(login|register|pending-approval|mfa)(?:\/|\?|$)/.test(next)) return null;
  return next;
}

/**
 * A way back that somebody else may have written into the address of this page. It is never used as it came: it has to
 * be a plain path of this site, and the fixed start with the language makes another host or `javascript:` impossible.
 */
export function pathInThisSite(from: string | null | undefined): string | null {
  const safe = safeNextPath(from);
  if (!safe) return null;
  const found = /^\/(?:(ar|en)(?=\/|$)\/?)?((?:[\w-]+(?:\/[\w-]+)*\/?)?)$/.exec(safe.split(/[?#]/, 1)[0] ?? '');
  if (!found) return null;
  const rest = found[2] ?? '';
  return found[1] === 'en' ? `/en/${rest}` : `/ar/${rest}`;
}

/** True when `candidate` is strictly equal to `portalHome` or a child path (prevents /er matching /error). */
export function isPathWithinPortal(candidate: string, portalHome: string): boolean {
  const pathOnly = candidate.split(/[?#]/, 1)[0] ?? '';
  const base = portalHome.replace(/\/$/, '');
  return pathOnly === base || pathOnly.startsWith(`${base}/`);
}

const FIREBASE_CODE_TO_KEY: Record<string, string> = {
  'auth/invalid-credential': 'INVALID_CREDENTIALS',
  'auth/invalid-login-credentials': 'INVALID_CREDENTIALS',
  'auth/wrong-password': 'INVALID_CREDENTIALS',
  'auth/user-not-found': 'INVALID_CREDENTIALS',
  'auth/invalid-email': 'INVALID_CREDENTIALS',
  'auth/too-many-requests': 'TOO_MANY_ATTEMPTS',
  'auth/user-disabled': 'USER_DISABLED',
  'auth/popup-closed-by-user': 'POPUP_CLOSED',
  'auth/cancelled-popup-request': 'POPUP_CLOSED',
  'auth/network-request-failed': 'OFFLINE',
  'auth/invalid-api-key': 'FIREBASE_NOT_CONFIGURED',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'FIREBASE_NOT_CONFIGURED',
  'auth/configuration-not-found': 'FIREBASE_NOT_CONFIGURED',
  'auth/email-already-in-use': 'email_already_registered',
  'auth/weak-password': 'weak_password',
};

export class AuthFlowError extends Error {
  constructor(readonly key: string) {
    super(key);
    this.name = 'AuthFlowError';
  }
}

/** Translate any error thrown in the auth flow to an `errors.*` message key. */
export function authErrorKey(err: unknown): string {
  if (err instanceof AuthFlowError) return err.key;
  if (err instanceof ApiRequestError) {
    // Prefer the specific backend detail (e.g. email_already_registered) when we have copy for it.
    const detail = err.problem.detail;
    if (detail && /^[a-z_]+$/.test(detail)) return detail;
    const fieldMsg = err.problem.errors?.[0]?.message;
    if (fieldMsg && /^[a-z_]+$/.test(fieldMsg)) return fieldMsg;
    return err.code;
  }
  if (err instanceof TypeError && /fetch|network/i.test(err.message)) return 'API_UNREACHABLE';
  if (err instanceof DOMException && err.name === 'TimeoutError') return 'API_UNREACHABLE';
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  if (code && FIREBASE_CODE_TO_KEY[code]) return FIREBASE_CODE_TO_KEY[code];
  return 'GENERIC';
}
