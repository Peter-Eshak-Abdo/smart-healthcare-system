import type { AppRole, MeResponse } from '@smarthealth/contracts';
import { decodeJwt } from 'jose';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ApiRequestError } from '@/lib/api/errors';
import { serverApiFetch } from '@/lib/api/server';
import { localePrefix } from '@/lib/auth/portal';
import { roleInToken } from '@/lib/auth/roles';
import { checkIdToken } from '@/lib/firebase/verify-id-token';

const STAFF_ROLES: ReadonlySet<AppRole> = new Set(['doctor', 'pharmacist', 'pharmacy_manager', 'paramedic']);

/** Just enough to draw the portal's frame during an outage. It grants nothing. */
function accountFromToken(role: AppRole, token: string, locale: 'ar' | 'en'): MeResponse {
  const claims = decodeJwt<{ name?: string; email?: string }>(token);
  return {
    id: claims.sub ?? '',
    role,
    status: 'active',
    full_name: claims.name ?? claims.email ?? '',
    email: claims.email ?? null,
    phone: null,
    preferred_locale: locale,
    mfa: { enrolled: false, aal: 'aal1' },
    patient: null,
    practitioner: null,
    permissions: [],
  } as MeResponse;
}

/**
 * Authoritative server-side guard for portal layouts.
 * - no / invalid / expired cookie  -> /login (the login page silently re-syncs a live Firebase session)
 * - backend says 401               -> /login
 * - suspended / wrong role         -> /not-authorized
 * - staff with unverified licence  -> /pending-approval (never a portal -> no redirect loop)
 * - backend unreachable / 5xx      -> the role in the verified token opens the frame of the portal; every
 *                                     piece of data still comes from the API, which checks for itself
 * - too many requests, old client   -> thrown, rendered by the error page with "try again". It used to be
 *                                     /not-authorized, which told people a busy server was a missing right
 */
export async function requireRole(
  expectedRole: AppRole | AppRole[],
  locale: 'ar' | 'en',
): Promise<MeResponse> {
  const allowed = Array.isArray(expectedRole) ? expectedRole : [expectedRole];
  const prefix = localePrefix(locale);

  const cookieStore = await cookies();
  const idToken = cookieStore.get('sh_id_token')?.value;
  if (!idToken) {
    redirect(`${prefix}/login` as never);
  }

  // Signature, expiry and project only. Revoked and suspended accounts are caught by /v1/me below,
  // which asks Firebase and the account's session epoch.
  if ((await checkIdToken(idToken)) === 'invalid') redirect(`${prefix}/login?reason=session` as never);

  let me: MeResponse | null = null;
  let failure: ApiRequestError | null = null;
  try {
    me = await serverApiFetch<MeResponse>('/v1/me', idToken, locale);
  } catch (err) {
    // No answer at all (network, timeout) counts as an outage.
    failure = err instanceof ApiRequestError ? err : new ApiRequestError(503, { code: 'INTERNAL_ERROR' });
  }

  if (!me) {
    if (failure?.status === 401) redirect(`${prefix}/login?reason=session` as never);
    if (failure?.code === 'ACCOUNT_SUSPENDED') {
      redirect(`${prefix}/not-authorized?reason=suspended` as never);
    }
    if (failure?.code === 'LICENSE_NOT_VALID') redirect(`${prefix}/pending-approval` as never);
    const role = failure && failure.status >= 500 ? roleInToken(idToken) : null;
    if (!role) throw failure ?? new Error('me_unavailable');
    if (!allowed.includes(role)) redirect(`${prefix}/not-authorized` as never);
    return accountFromToken(role, idToken, locale);
  }

  // A patient who just signed up still has to finish their file; the patient pages lead them through it.
  const settingUp = me.role === 'patient' && me.status === 'pending_verification';
  if (me.status !== 'active' && !settingUp) {
    redirect(`${prefix}/not-authorized?reason=suspended` as never);
  }
  if (STAFF_ROLES.has(me.role) && me.practitioner?.license_status !== 'verified') {
    redirect(`${prefix}/pending-approval` as never);
  }
  if (!allowed.includes(me.role)) {
    redirect(`${prefix}/not-authorized` as never);
  }

  return me;
}
