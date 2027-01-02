'use client';

import type { MeResponse } from '@smarthealth/contracts';
import type { User } from 'firebase/auth';
import { apiFetch } from '@/lib/api/client';
import { ApiRequestError } from '@/lib/api/errors';
import { portalPath, roleInToken } from '@/lib/auth/roles';
import {
  AuthFlowError,
  isPathWithinPortal,
  resolvePortalHome,
  safeNextPath,
  type WebLocale,
} from '@/lib/auth/portal';
import { claimVault } from '@/lib/offline/vault';
import { setLeaving } from '@/lib/auth/session-ended';
import { signOutFirebaseBrowser, syncFirebaseSessionCookie } from '@/lib/firebase/client';

/**
 * Runs right after Firebase sign-in succeeds:
 * 1. force-refresh the ID token so freshly assigned custom claims are included,
 * 2. store it in the HTTP-only cookie used by Server Components,
 * 3. load /v1/me and pick the destination for the account's real role.
 */
export async function completeSignIn(
  user: User,
  locale: WebLocale,
  next?: string | null,
): Promise<{ me: MeResponse | null; destination: string }> {
  const token = await user.getIdToken(true);
  await syncFirebaseSessionCookie(token);
  setLeaving(false);

  const nextPath = safeNextPath(next);
  // The emergency card is a page of its own, outside the patient's portal.
  const card = nextPath && /^(\/en)?\/emergency-card$/.test(nextPath) ? nextPath : null;
  const choose = (home: string) => (nextPath && isPathWithinPortal(nextPath, home) ? nextPath : card && home === portalPath('patient', locale) ? card : home);

  // What is saved on this device must belong to the person who just signed in.
  await claimVault(user.uid);

  let me: MeResponse;
  try {
    me = await apiFetch<MeResponse>('/v1/me', { locale });
  } catch (err) {
    // The password was right and only our server is down (or at its daily limit): the role in the signed token is
    // enough to open the portal, which then shows saved copies.
    const down = err instanceof ApiRequestError ? err.status >= 500 : true;
    const role = down ? roleInToken(await user.getIdToken().catch(() => null)) : null;
    if (role) return { me: null, destination: choose(portalPath(role, locale)) };
    if (err instanceof ApiRequestError) {
      if (err.code === 'AUTH_TOKEN_INVALID' && err.problem.detail === 'profile_not_found') {
        await signOutFirebaseBrowser();
        throw new AuthFlowError('PROFILE_NOT_FOUND');
      }
      if (err.code === 'ACCOUNT_SUSPENDED') {
        await signOutFirebaseBrowser();
        throw new AuthFlowError('ACCOUNT_SUSPENDED');
      }
      // Revoked/invalid session: drop the local Firebase session so the next attempt starts clean
      // (otherwise the login page would keep resuming a dead session).
      if (err.status === 401) {
        await signOutFirebaseBrowser();
      }
    }
    throw err;
  }

  // Only honour `next` when it points strictly inside the account's own portal.
  return { me, destination: choose(resolvePortalHome(me, locale)) };
}
