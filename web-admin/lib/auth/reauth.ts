'use client';

import {
  EmailAuthProvider,
  getMultiFactorResolver,
  reauthenticateWithCredential,
  TotpMultiFactorGenerator,
  type MultiFactorError,
  type MultiFactorResolver,
} from 'firebase/auth';
import { getFirebaseBrowserAuth } from '@/lib/firebase/client';

export type ReauthResult = { status: 'ok' } | { status: 'mfa'; resolver: MultiFactorResolver };

/**
 * Re-authenticates the CURRENT user in place (no sign-out, no navigation), so unsaved drafts in the
 * page survive. Password first; if the account has TOTP MFA, the caller continues with
 * [reauthWithTotp] using the returned resolver.
 */
export async function reauthWithPassword(password: string): Promise<ReauthResult> {
  const auth = getFirebaseBrowserAuth();
  const user = auth?.currentUser;
  if (!auth || !user?.email) throw new Error('not_signed_in');
  try {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
    return { status: 'ok' };
  } catch (err) {
    if ((err as { code?: string }).code === 'auth/multi-factor-auth-required') {
      return { status: 'mfa', resolver: getMultiFactorResolver(auth, err as MultiFactorError) };
    }
    throw err;
  }
}

export async function reauthWithTotp(resolver: MultiFactorResolver, code: string): Promise<void> {
  const hint = resolver.hints.find((h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID);
  if (!hint) throw new Error('totp_not_enrolled');
  await resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code.trim()));
}
