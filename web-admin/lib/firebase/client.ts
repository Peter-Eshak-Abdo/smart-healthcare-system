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

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
};

/** e.g. `127.0.0.1:9099` — local E2E / demo against the Firebase Auth emulator only. */
const AUTH_EMULATOR_HOST = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST ?? '';
const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';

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
    if (!user) return;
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
  await fetch('/api/auth/session', { method: 'DELETE' }).catch(() => undefined);
  try {
    window.sessionStorage.clear();
  } catch {
    // storage may be unavailable (privacy mode)
  }
}
