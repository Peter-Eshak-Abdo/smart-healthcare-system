'use client';

import type { DoseDto } from '@smarthealth/contracts';
import type { QueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';
import { isOffline } from '@/lib/net/status';
import { queueDose } from '@/lib/offline/dose-queue';
import { doseKey } from './plan';

type Dose = { schedule_id: string; due_at: string };
const LATER = 'sh-dose-later';

export function laterTimes(): Record<string, number> {
  try {
    const all = JSON.parse(window.localStorage.getItem(LATER) ?? '{}') as Record<string, number>;
    // Yesterday's entries are of no use to anybody.
    return Object.fromEntries(Object.entries(all).filter(([, at]) => at > Date.now() - 86_400_000));
  } catch {
    return {};
  }
}

function patchDoses(client: QueryClient, dose: Dose, change: Partial<DoseDto>): void {
  client.setQueryData<DoseDto[]>(['doses'], (list) => list?.map((d) => (doseKey(d) === doseKey(dose) ? { ...d, ...change } : d)));
}

/** "Taken", "skip" or undo. Without internet it waits on this device. Returns whether it is still waiting. */
export async function recordDose(client: QueryClient, { schedule_id, due_at }: Dose, status: 'taken' | 'skipped' | null): Promise<boolean> {
  const answer = { schedule_id, due_at, status };
  const waiting = isOffline();
  if (waiting) await queueDose(answer);
  else await apiFetch('/v1/patients/me/doses', { method: 'PUT', body: answer });
  patchDoses(client, answer, { status: status ?? 'due', snoozed_until: null });
  if (!waiting) {
    void client.invalidateQueries({ queryKey: ['doses'] });
    void client.invalidateQueries({ queryKey: ['adherence'] });
  }
  return waiting;
}

/** This device reminds again even when the server cannot be told; the server then reminds the other devices. */
export async function snoozeDose(client: QueryClient, { schedule_id, due_at }: Dose, minutes: number): Promise<void> {
  const until = Date.now() + minutes * 60_000;
  window.localStorage.setItem(LATER, JSON.stringify({ ...laterTimes(), [doseKey({ schedule_id, due_at })]: until }));
  patchDoses(client, { schedule_id, due_at }, { snoozed_until: new Date(until).toISOString() });
  if (!isOffline()) await apiFetch('/v1/patients/me/doses/snooze', { method: 'POST', body: { schedule_id, due_at, minutes } }).catch(() => undefined);
}
