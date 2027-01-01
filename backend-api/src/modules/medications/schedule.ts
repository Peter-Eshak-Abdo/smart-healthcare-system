import type { AdherenceDto } from '@smarthealth/contracts';
import type { DoseLogDoc, MedicationScheduleDoc, PrescriptionItemDoc } from '../../firebase/firestore-types.js';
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

export const DEFAULT_SNOOZE_MINUTES = 10;

type Reminding = Plan & Pick<MedicationScheduleDoc, 'active' | 'remind' | 'snoozed'>;

/** When the phone should ring next: the coming dose or a snoozed one, whichever is first. */
export function nextReminder(s: Reminding, after: Date): string | null {
  if (!s.active) return null;
  const dose = s.remind === false ? null : nextDose(s, after);
  const again = s.snoozed && s.snoozed.until > after.toISOString() ? s.snoozed.until : null;
  return [dose, again].filter((at) => at !== null).sort()[0] ?? null;
}

/** Doses planned, taken and refused per day. A dose counts once its time has come. */
export function adherence(
  plans: Array<Plan & { id: string }>,
  logs: Array<Pick<DoseLogDoc, 'schedule_id' | 'due_at' | 'status'>>,
  dates: string[],
  now: Date,
): AdherenceDto {
  const answers = new Map(logs.map((l) => [`${l.schedule_id} ${l.due_at}`, l.status]));
  const nowIso = now.toISOString();
  const days = dates.map((date) => {
    const doses = plans.flatMap((p) => dosesOn(p, date).map((at) => ({ at, status: answers.get(`${p.id} ${at}`) })));
    return {
      date,
      planned: doses.filter((d) => d.at <= nowIso || d.status).length,
      taken: doses.filter((d) => d.status === 'taken').length,
      skipped: doses.filter((d) => d.status === 'skipped').length,
    };
  });
  let streak = 0;
  for (const [i, day] of [...days].reverse().entries()) {
    if (day.planned > 0 && day.taken === day.planned) streak += 1;
    else if (i > 0 && day.planned > 0) break; // today may still be made good
  }
  return { days, streak };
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
