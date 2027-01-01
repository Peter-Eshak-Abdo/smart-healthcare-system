import type { MedicationScheduleDto } from '@smarthealth/contracts';
import { cairoDate, cairoToUtc } from '@/lib/cairo';

export interface PlannedDose {
  schedule_id: string;
  name: string;
  dose: string;
  due_at: string;
  remind: boolean;
  snooze_minutes: number;
}

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/** The doses of one Cairo day, worked out on this device from the saved plan. */
export function dosesOnDay(schedules: MedicationScheduleDto[], day = cairoDate()): PlannedDose[] {
  return schedules
    .filter((s) => s.active && day >= s.start_date && (!s.end_date || day <= s.end_date))
    .filter((s) => (dayNumber(day) - dayNumber(s.start_date)) % s.every_days === 0)
    .flatMap((s) =>
      s.times.flatMap((time) => {
        const due = cairoToUtc(day, time);
        return due
          ? [{ schedule_id: s.id, name: s.name, dose: s.dose, due_at: due.toISOString(), remind: s.remind !== false, snooze_minutes: s.snooze_minutes ?? 10 }]
          : [];
      }),
    )
    .sort((a, b) => a.due_at.localeCompare(b.due_at));
}

const clockAfter = (time: string, minutes: number) => {
  const [h = 0, m = 0] = time.split(':').map(Number);
  const at = (h * 60 + m + minutes) % 1440;
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
};

/** Ready-made plans, counted from the first time so that "every 8 hours" keeps the hour the person likes. */
export const TIME_PLANS = {
  daily: (first: string) => [first],
  every12: (first: string) => [first, clockAfter(first, 720)].sort(),
  every8: (first: string) => [first, clockAfter(first, 480), clockAfter(first, 960)].sort(),
} as const;
export type TimePlan = keyof typeof TIME_PLANS;

/** The ready-made plan that these times follow, or null for the person's own times. */
export function planOf(times: string[]): TimePlan | null {
  const sorted = [...times].sort();
  const plans = Object.keys(TIME_PLANS) as TimePlan[];
  return plans.find((p) => TIME_PLANS[p](sorted[0] ?? '09:00').join() === sorted.join()) ?? null;
}

/** A reminder that is older than this is not shown any more; the dose stays in the list as "not recorded". */
export const ALERT_WINDOW_MS = 60 * 60_000;

export interface DoseAnswer {
  schedule_id: string;
  due_at: string;
  status: string | null;
  snoozed_until?: string | null;
}
export const doseKey = (d: { schedule_id: string; due_at: string }) => `${d.schedule_id}|${d.due_at}`;

/** The doses to remind of right now: due, not answered, not put off, reminder on. */
export function dosesToAlert(planned: PlannedDose[], answers: DoseAnswer[], later: Record<string, number>, now = Date.now()): PlannedDose[] {
  const byKey = new Map(answers.map((a) => [doseKey(a), a]));
  return planned.filter((d) => {
    const answer = byKey.get(doseKey(d));
    if (answer?.status === 'taken' || answer?.status === 'skipped') return false;
    const again = Math.max(later[doseKey(d)] ?? 0, answer?.snoozed_until ? Date.parse(answer.snoozed_until) : 0);
    if (!d.remind && again === 0) return false;
    const at = Math.max(Date.parse(d.due_at), again);
    return at <= now && now - at < ALERT_WINDOW_MS;
  });
}
