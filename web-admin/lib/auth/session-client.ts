'use client';

import type { MeResponse } from '@smarthealth/contracts';
import type { User } from 'firebase/auth';
import { apiFetch } from '@/lib/api/client';
import { ApiRequestError } from '@/lib/api/errors';
import {
  AuthFlowError,
  isPathWithinPortal,
  resolvePortalHome,
  safeNextPath,
  type WebLocale,
} from '@/lib/auth/portal';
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
): Promise<{ me: MeResponse; destination: string }> {
  const token = await user.getIdToken(true);
  await syncFirebaseSessionCookie(token);

  let me: MeResponse;
  try {
    me = await apiFetch<MeResponse>('/v1/me', { locale });
  } catch (err) {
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

  const home = resolvePortalHome(me, locale);
  const nextPath = safeNextPath(next);
  // Only honour `next` when it points strictly inside the account's own portal.
  const destination = nextPath && isPathWithinPortal(nextPath, home) ? nextPath : home;
  return { me, destination };
}
