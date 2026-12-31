import type { AppRole, MeResponse } from '@smarthealth/contracts';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ApiRequestError } from '@/lib/api/errors';
import { serverApiFetch } from '@/lib/api/server';
import { localePrefix } from '@/lib/auth/portal';
import { checkIdToken } from '@/lib/firebase/verify-id-token';

const STAFF_ROLES: ReadonlySet<AppRole> = new Set(['doctor', 'pharmacist', 'paramedic']);

/**
 * Authoritative server-side guard for portal layouts.
 * - no / invalid / expired cookie  -> /login (the login page silently re-syncs a live Firebase session)
 * - backend says 401               -> /login
 * - suspended / wrong role         -> /not-authorized
 * - staff with unverified licence  -> /pending-approval (never a portal -> no redirect loop)
 * - backend unreachable / 5xx      -> thrown, rendered by the error boundary (no redirect loop)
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
    if (!(err instanceof ApiRequestError)) throw err;
    failure = err;
  }

  if (!me) {
    if (failure?.status === 401) redirect(`${prefix}/login?reason=session` as never);
    if (failure?.code === 'ACCOUNT_SUSPENDED') {
      redirect(`${prefix}/not-authorized?reason=suspended` as never);
    }
    if (failure?.code === 'LICENSE_NOT_VALID') redirect(`${prefix}/pending-approval` as never);
    if (failure && failure.status < 500) redirect(`${prefix}/not-authorized` as never);
    throw failure ?? new Error('me_unavailable');
  }

  if (me.status !== 'active') {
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
