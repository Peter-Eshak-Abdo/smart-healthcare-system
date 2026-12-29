'use client';

import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { getFirebaseBrowserAuth } from '@/lib/firebase/client';

/** Checks the password again and refreshes the token, so `auth_time` counts as a recent sign-in. */
export async function reauthenticateWithPassword(password: string): Promise<void> {
  const user = getFirebaseBrowserAuth()?.currentUser;
  if (!user?.email) throw Object.assign(new Error('signed_out'), { code: 'auth/user-token-expired' });
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  await user.getIdToken(true);
}
