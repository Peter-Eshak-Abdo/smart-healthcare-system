'use client';

import type { z } from 'zod';
import type { EmergencyCardResponseSchema } from '@smarthealth/contracts';
import { apiFetch } from '@/lib/api/client';
import { load, save, type Saved } from './vault';

export type EmergencyCard = z.infer<typeof EmergencyCardResponseSchema>;

/** Saved under its own name, so that it can outlive a sign-out when the patient asked for that. */
export const CARD = 'emergency-card';
export const KEEP = 'emergency-card-keep';
const CHANGED = 'sh:card-saved';

export const savedCard = (): Promise<Saved<EmergencyCard> | null> => load<EmergencyCard>(CARD);
export const keepsCard = async (): Promise<boolean> => (await load<boolean>(KEEP))?.value === true;
export const setKeepsCard = (keep: boolean): Promise<void> => save(KEEP, keep);

/** Gets the newest card and saves it on this device. Throws what the API throws. */
export async function refreshCard(): Promise<EmergencyCard> {
  const card = await apiFetch<EmergencyCard>('/v1/patients/me/emergency-card');
  await save(CARD, card);
  window.dispatchEvent(new Event(CHANGED));
  return card;
}

export function onCardSaved(tell: () => void): () => void {
  window.addEventListener(CHANGED, tell);
  return () => window.removeEventListener(CHANGED, tell);
}
