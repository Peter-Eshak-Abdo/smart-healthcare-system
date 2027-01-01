import type { AppRole } from '@smarthealth/contracts';
import { localePrefix, type WebLocale } from '@/lib/auth/portal';

export type PortalSegment = 'patient' | 'doctor' | 'desk' | 'pharmacy' | 'er' | 'admin';

/** The portals, in the order people see them. The whole team of a pharmacy works in one portal. */
export const PORTALS: ReadonlyArray<{ role: AppRole; segment: PortalSegment }> = [
  { role: 'patient', segment: 'patient' },
  { role: 'doctor', segment: 'doctor' },
  { role: 'secretary', segment: 'desk' },
  { role: 'pharmacist', segment: 'pharmacy' },
  { role: 'paramedic', segment: 'er' },
  { role: 'admin', segment: 'admin' },
];

const SEGMENT: Record<AppRole, PortalSegment> = {
  patient: 'patient', doctor: 'doctor', secretary: 'desk', pharmacist: 'pharmacy', pharmacy_manager: 'pharmacy', pharmacy_staff: 'pharmacy', paramedic: 'er', admin: 'admin',
};

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === 'string' && Object.hasOwn(SEGMENT, value);
}

export function portalPath(role: AppRole, locale: WebLocale): string {
  return `${localePrefix(locale)}/${SEGMENT[role]}`;
}

/** Where a portal card leads: always the sign-in page, with the portal chosen. Never the portal itself. */
export function portalLoginHref(role: AppRole, locale: WebLocale): string {
  const params = new URLSearchParams({ role, next: portalPath(role, locale) });
  return `${localePrefix(locale)}/login?${params.toString()}`;
}

/** The role behind a path such as /en/doctor/patients, so that /login?next=... can highlight it. */
export function roleOfPath(path: string | null | undefined): AppRole | null {
  const segment = (path ?? '').replace(/^\/(ar|en)(?=\/|$)/, '').split(/[/?#]/)[1];
  return PORTALS.find((p) => p.segment === segment)?.role ?? null;
}

/**
 * The role written in a sign-in token, when the token has not run out. The signature is NOT checked:
 * use it to choose a page, never to let someone in. requireRole() and the API decide that.
 */
export function roleInToken(token: string | null | undefined, now = Date.now()): AppRole | null {
  try {
    const part = token!.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(part)) as { role?: unknown; app_role?: unknown; exp?: unknown };
    if (typeof claims.exp !== 'number' || claims.exp * 1000 <= now) return null;
    // `role` is what register.ts and the seed write; the API accepts both names (security/jwt.ts).
    const role = claims.role ?? claims.app_role;
    return isAppRole(role) ? role : null;
  } catch {
    return null;
  }
}

export const SESSION_COOKIE = 'sh_id_token';
/** Holds only the role name. It lets the start page send a returning person on after the hourly token has run out. */
export const ROLE_COOKIE = 'sh_role';
