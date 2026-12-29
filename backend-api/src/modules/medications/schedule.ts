import type { MedicationScheduleDoc, PrescriptionItemDoc } from '../../firebase/firestore-types.js';
import { addDays, cairoDate, cairoToUtc } from '../../shared/cairo-time.js';

type Plan = Pick<MedicationScheduleDoc, 'times' | 'every_days' | 'start_date' | 'end_date' | 'starts_at' | 'ends_at'>;

const daysBetween = (a: string, b: string): number => (Date.parse(b) - Date.parse(a)) / 86_400_000;

/** Dose instants of one Cairo calendar day. Doses from before the plan existed were never due. */
export function dosesOn(plan: Plan, date: string): string[] {
  if (date < plan.start_date || (plan.end_date && date > plan.end_date)) return [];
  if (daysBetween(plan.start_date, date) % plan.every_days !== 0) return [];
  return plan.times
    .flatMap((t) => cairoToUtc(date, t)?.toISOString() ?? [])
    .filter((at) => at >= plan.starts_at && (!plan.ends_at || at < plan.ends_at))
    .sort();
}

/** The first dose strictly after `after`, or null when the course is over. */
export function nextDose(plan: Plan, after: Date): string | null {
  const from = cairoDate(after) > plan.start_date ? cairoDate(after) : plan.start_date;
  const iso = after.toISOString();
  // One period plus a day is enough, even when a dose falls in the hour that spring skips.
  for (let i = 0; i <= plan.every_days * 2; i += 1) {
    const hit = dosesOn(plan, addDays(from, i)).find((at) => at > iso);
    if (hit) return hit;
  }
  return null;
}

const TIMES: Partial<Record<PrescriptionItemDoc['frequency'], string[]>> = {
  once_daily: ['09:00'],
  twice_daily: ['09:00', '21:00'],
  three_times_daily: ['08:00', '15:00', '22:00'],
  four_times_daily: ['08:00', '13:00', '18:00', '23:00'],
  at_bedtime: ['22:00'],
  weekly: ['09:00'],
};

/**
 * Clock times for a prescribed frequency, or null when there is nothing sensible to schedule
 * ("when needed", a single dose, or an interval that does not divide the day evenly).
 */
export function timesFor(item: Pick<PrescriptionItemDoc, 'frequency' | 'frequency_interval_hours'>): string[] | null {
  if (item.frequency !== 'every_x_hours') return TIMES[item.frequency] ?? null;
  const every = item.frequency_interval_hours ?? 0;
  if (every < 3 || 24 % every !== 0) return null;
  return Array.from({ length: 24 / every }, (_, i) => `${String((8 + i * every) % 24).padStart(2, '0')}:00`).sort();
}
