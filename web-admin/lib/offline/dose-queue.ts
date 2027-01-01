'use client';

import { load, save } from './vault';

/** "Taken" pressed without internet. Sent when the connection is back; the newest answer for a dose wins. */
export interface QueuedDose {
  schedule_id: string;
  due_at: string;
  status: 'taken' | 'skipped' | null;
}
const NAME = 'dose-queue';
const same = (a: QueuedDose, b: QueuedDose) => a.schedule_id === b.schedule_id && a.due_at === b.due_at;

export const queuedDoses = async (): Promise<QueuedDose[]> => (await load<QueuedDose[]>(NAME))?.value ?? [];

export async function queueDose(dose: QueuedDose): Promise<void> {
  const rest = (await queuedDoses()).filter((d) => !same(d, dose));
  await save(NAME, [...rest, dose]);
}

export async function flushDoses(send: (dose: QueuedDose) => Promise<unknown>): Promise<number> {
  let sent = 0;
  for (const dose of await queuedDoses()) {
    try {
      await send(dose);
    } catch (err) {
      // The server refused it (the plan was changed meanwhile): drop it. Still no connection: keep the rest.
      const status = (err as { status?: number }).status ?? 0;
      if (status < 400 || status >= 500) break;
    }
    await save(NAME, (await queuedDoses()).filter((d) => !same(d, dose) || d.status !== dose.status));
    sent += 1;
  }
  return sent;
}
