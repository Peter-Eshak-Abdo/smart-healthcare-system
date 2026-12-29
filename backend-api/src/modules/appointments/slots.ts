import type { ScheduleWindow } from '@smarthealth/contracts';
import { cairoToUtc, weekdayOf } from '../../shared/cairo-time.js';

export interface BookableHours {
  weekly: ScheduleWindow[];
  closed_dates: string[];
  slot_minutes: number;
}

const toMinutes = (clock: string): number => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
const toClock = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Every slot start the doctor offers on a Cairo calendar day, booked or not. */
export function slotsOn(hours: BookableHours, date: string): Date[] {
  if (hours.closed_dates.includes(date)) return [];
  const weekday = weekdayOf(date);
  const out: Date[] = [];
  for (const w of hours.weekly) {
    if (w.weekday !== weekday) continue;
    const end = toMinutes(w.end);
    for (let m = toMinutes(w.start); m + hours.slot_minutes <= end; m += hours.slot_minutes) {
      const at = cairoToUtc(date, toClock(m));
      if (at) out.push(at);
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime());
}

export const overlaps = (
  a: { starts_at: string; ends_at: string },
  b: { starts_at: string; ends_at: string },
): boolean => a.starts_at < b.ends_at && b.starts_at < a.ends_at;
