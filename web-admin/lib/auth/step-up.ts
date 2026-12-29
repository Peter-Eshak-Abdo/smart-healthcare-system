'use client';

import type { StepUpPurpose } from '@smarthealth/contracts';
import { apiFetch } from '@/lib/api/client';
import { ApiRequestError } from '@/lib/api/errors';
import type { StepUpToken } from '@/lib/auth/passkeys';

/**
 * Browser step-up ("confirm it's you") for sensitive patient actions (share code, pickup code).
 * Same protocol as the mobile app: a P-256 device key (non-extractable, kept in IndexedDB) is
 * registered once per user, then signs `SH-STEPUP-v1 \0 nonce \0 purpose \0 device_id`.
 */
const DB = 'smarthealth-device';
const STORE = 'keys';

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(key: string, value: unknown): Promise<void> {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

interface DeviceKey {
  deviceId: string;
  keyPair: CryptoKeyPair;
  registeredFor?: string;
}

async function deviceKey(): Promise<DeviceKey> {
  const existing = await idbGet<DeviceKey>('device');
  if (existing?.keyPair && existing.deviceId) return existing;
  const keyPair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const created: DeviceKey = { deviceId: crypto.randomUUID(), keyPair };
  await idbPut('device', created);
  return created;
}

const toB64 = (buf: ArrayBuffer | Uint8Array): string => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
const fromB64 = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

const tokenCache = new Map<string, { token: string; until: number }>();

export class StepUpCancelledError extends Error {
  constructor() {
    super('step_up_cancelled');
    this.name = 'StepUpCancelledError';
  }
}

/** The server accepts these tokens once, so keeping one would only make the next action fail. */
const SINGLE_USE: ReadonlySet<StepUpPurpose> = new Set(['logout_all', 'biometric_delete']);

function remember(purpose: StepUpPurpose, { step_up_token, expires_in }: StepUpToken): string {
  if (!SINGLE_USE.has(purpose)) {
    const ttl = Math.max(10, expires_in - 20);
    tokenCache.set(purpose, { token: step_up_token, until: Date.now() + ttl * 1000 });
  }
  return step_up_token;
}

/** How the user proved it is them: a passkey already yields the token, a password does not. */
export type Presence = { method: 'passkey'; token: StepUpToken } | { method: 'password' };

/**
 * Returns a step-up token for `purpose`. `confirmPresence` shows the dialog and resolves null if the
 * user cancels. After a password, this browser's registered device key signs the challenge.
 */
export async function obtainStepUpToken(
  userId: string,
  confirmPresence: () => Promise<Presence | null>,
  purpose: StepUpPurpose = 'pickup_token',
): Promise<string> {
  const hit = tokenCache.get(purpose);
  if (hit && hit.until > Date.now()) return hit.token;

  const presence = await confirmPresence();
  if (!presence) throw new StepUpCancelledError();
  if (presence.method === 'passkey') return remember(purpose, presence.token);

  const dk = await deviceKey();
  if (dk.registeredFor !== userId) {
    const spki = await crypto.subtle.exportKey('spki', dk.keyPair.publicKey);
    try {
      await apiFetch('/v1/auth/devices', {
        method: 'POST',
        body: {
          device_id: dk.deviceId,
          platform: 'web',
          model: navigator.userAgent.slice(0, 110) || 'web-browser',
          public_key_spki_b64: toB64(spki),
          key_algorithm: 'ES256',
          biometric_bound: false,
        },
      });
    } catch (e) {
      // Same device id already registered to this user (e.g. storage reset elsewhere) is fine.
      if (!(e instanceof ApiRequestError && e.status === 409)) throw e;
    }
    await idbPut('device', { ...dk, registeredFor: userId });
  }

  const ch = await apiFetch<{ challenge_id: string; nonce_b64: string }>('/v1/auth/step-up/challenge', {
    method: 'POST',
    body: { device_id: dk.deviceId, purpose },
  });
  const enc = new TextEncoder();
  const msg = new Uint8Array([
    ...enc.encode('SH-STEPUP-v1'), 0,
    ...fromB64(ch.nonce_b64), 0,
    ...enc.encode(purpose), 0,
    ...enc.encode(dk.deviceId),
  ]);
  // WebCrypto ECDSA returns raw r || s (IEEE P1363), which the backend accepts.
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, dk.keyPair.privateKey, msg);
  const verified = await apiFetch<StepUpToken>('/v1/auth/step-up/verify', {
    method: 'POST',
    body: { challenge_id: ch.challenge_id, device_id: dk.deviceId, signature_b64: toB64(sig) },
  });
  return remember(purpose, verified);
}
