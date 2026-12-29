'use client';

import {
  browserSupportsWebAuthn,
  platformAuthenticatorIsAvailable,
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import type { StepUpPurpose } from '@smarthealth/contracts';
import { apiFetch } from '@/lib/api/client';

export interface Passkey {
  id: string;
  label: string;
  created_at: string;
  last_used_at: string | null;
}

export interface StepUpToken {
  step_up_token: string;
  expires_in: number;
}

interface Options<T> {
  challenge_id: string;
  options: T;
}

/** True when this device can check a fingerprint, a face or a PIN for the browser. */
export async function passkeysAvailable(): Promise<boolean> {
  return browserSupportsWebAuthn() && (await platformAuthenticatorIsAvailable().catch(() => false));
}

export const listPasskeys = () =>
  apiFetch<{ data: Passkey[] }>('/v1/auth/passkeys').then((r) => r.data);

/** Needs a sign-in within the last 5 minutes. */
export async function addPasskey(label: string): Promise<Passkey> {
  const { challenge_id, options } = await apiFetch<Options<PublicKeyCredentialCreationOptionsJSON>>(
    '/v1/auth/passkeys/options',
    { method: 'POST', body: {} },
  );
  const credential = await startRegistration({ optionsJSON: options });
  return apiFetch<Passkey>('/v1/auth/passkeys', { method: 'POST', body: { challenge_id, label, credential } });
}

export const removePasskey = (id: string) =>
  apiFetch(`/v1/auth/passkeys/${encodeURIComponent(id)}`, { method: 'DELETE' });

export async function stepUpWithPasskey(purpose: StepUpPurpose): Promise<StepUpToken> {
  const { challenge_id, options } = await apiFetch<Options<PublicKeyCredentialRequestOptionsJSON>>(
    '/v1/auth/step-up/passkey/options',
    { method: 'POST', body: { purpose } },
  );
  const credential = await startAuthentication({ optionsJSON: options });
  return apiFetch<StepUpToken>('/v1/auth/step-up/passkey/verify', {
    method: 'POST',
    body: { challenge_id, credential },
  });
}
