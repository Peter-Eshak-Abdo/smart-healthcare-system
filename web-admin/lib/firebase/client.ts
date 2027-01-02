'use client';

import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  onIdTokenChanged,
  signOut as fbSignOut,
  type Auth,
  type MultiFactorResolver,
} from 'firebase/auth';

import { setLeaving } from '@/lib/auth/session-ended';
import { SIGNED_OUT } from '@/lib/auth/signed-out';
import { BROWSER_API_BASE, AUTH_EMULATOR_HOST, FIREBASE_WEB_CONFIG } from '@/lib/env';

// Sanitised (trailing commas / quotes stripped) — see lib/env.ts.
const firebaseConfig = FIREBASE_WEB_CONFIG;
const API_BASE = BROWSER_API_BASE;

let pendingResolver: MultiFactorResolver | null = null;
let cachedAuth: Auth | null = null;

export function setPendingMfaResolver(resolver: MultiFactorResolver | null): void {
  pendingResolver = resolver;
}

export function getPendingMfaResolver(): MultiFactorResolver | null {
  return pendingResolver;
}

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

export function getFirebaseBrowserApp(): FirebaseApp | null {
  if (typeof window === 'undefined' || !isFirebaseConfigured()) {
    return null;
  }
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

export function getFirebaseBrowserAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;
  const app = getFirebaseBrowserApp();
  if (!app) return null;
  const auth = getAuth(app);
  if (AUTH_EMULATOR_HOST) {
    connectAuthEmulator(auth, `http://${AUTH_EMULATOR_HOST}`, { disableWarnings: true });
  }
  cachedAuth = auth;
  return auth;
}

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | undefined> {
  const auth = getFirebaseBrowserAuth();
  if (!auth) return undefined;
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return undefined;
  return user.getIdToken(forceRefresh);
}

/** Stores the ID token in the HTTP-only `sh_id_token` cookie read by Server Components. */
export async function syncFirebaseSessionCookie(idToken: string): Promise<void> {
  const res = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  if (!res.ok) {
    throw Object.assign(new Error('session_cookie_rejected'), { code: 'auth/invalid-credential' });
  }
}

/**
 * Keeps the server cookie in sync with Firebase's automatic hourly token refresh, so Server
 * Components never see an expired token while the tab is open. Returns an unsubscribe fn.
 */
export function startSessionCookieSync(): () => void {
  const auth = getFirebaseBrowserAuth();
  if (!auth) return () => undefined;
  let lastToken: string | null = null;
  return onIdTokenChanged(auth, (user) => {
    if (!user) {
      window.dispatchEvent(new Event(SIGNED_OUT));
      return;
    }
    void user
      .getIdToken()
      .then(async (token) => {
        if (token === lastToken) return;
        lastToken = token;
        await syncFirebaseSessionCookie(token);
      })
      .catch(() => undefined);
  });
}

/**
 * Full logout: revoke on the backend (bumps session_epoch + refresh-token revocation),
 * sign out of Firebase, clear the HTTP-only cookie and any client storage.
 */
export async function signOutFirebaseBrowser(): Promise<void> {
  setLeaving(true);
  const auth = getFirebaseBrowserAuth();
  const token = await auth?.currentUser?.getIdToken().catch(() => undefined);
  if (token) {
    await fetch(`${API_BASE}/v1/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'X-Client': 'web/1.0.0' },
    }).catch(() => undefined);
  }
  if (auth) {
    await fbSignOut(auth).catch(() => undefined);
  }
  window.dispatchEvent(new Event(SIGNED_OUT));
  await fetch('/api/auth/session', { method: 'DELETE' }).catch(() => undefined);
  await import('@/lib/offline/vault').then((m) => m.clearVault()).catch(() => undefined);
  await import('@/lib/notifications/push').then((m) => m.unlinkPush()).catch(() => undefined);
  try {
    window.sessionStorage.clear();
  } catch {
    // storage may be unavailable (privacy mode)
  }
}
