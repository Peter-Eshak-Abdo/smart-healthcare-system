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
