/** Clinics work on Cairo wall time, which has had daylight saving again since 2023. */
export const CAIRO = 'Africa/Cairo';

const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: CAIRO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function wall(at: Date): { date: string; time: string } {
  const p = Object.fromEntries(parts.formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export const cairoDate = (at: Date = new Date()): string => wall(at).date;
export const cairoTime = (at: Date): string => wall(at).time;

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

/** The instant when Cairo clocks show `date time`, or null when the spring change skips that time. */
export function cairoToUtc(date: string, time: string): Date | null {
  const asUtc = Date.parse(`${date}T${time}:00Z`);
  for (const offsetHours of [2, 3]) {
    const at = new Date(asUtc - offsetHours * 3_600_000);
    const w = wall(at);
    if (w.date === date && w.time === time) return at;
  }
  return null;
}
