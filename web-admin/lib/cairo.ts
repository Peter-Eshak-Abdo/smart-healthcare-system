/** Clinics and dose times follow the Cairo clock, whatever time zone the browser is in. */
export const CAIRO = 'Africa/Cairo';

export const cairoDate = (at: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: CAIRO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function cairoFormat(locale: string) {
  const tag = locale === 'en' ? 'en-GB' : 'ar-EG';
  const at = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(tag, { timeZone: CAIRO, ...options }).format(new Date(iso));
  return {
    time: (iso: string) => at(iso, { hour: 'numeric', minute: '2-digit', hour12: true }),
    when: (iso: string) => at(iso, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }),
    dayShort: (iso: string) => at(iso, { day: 'numeric', month: 'short' }),
    day: (iso: string) => at(iso, { weekday: 'long', day: 'numeric', month: 'long' }),
    /** For a plain `YYYY-MM-DD`; noon keeps it on the same day in every zone. */
    dayOf: (date: string) => at(`${date}T10:00:00Z`, { weekday: 'short', day: 'numeric', month: 'short' }),
  };
}

const wall = new Intl.DateTimeFormat('en-CA', { timeZone: CAIRO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** The instant when Cairo clocks show `date time`, or null when the spring change skips that time. Same as the API. */
export function cairoToUtc(date: string, time: string): Date | null {
  const asUtc = Date.parse(`${date}T${time}:00Z`);
  for (const offsetHours of [2, 3]) {
    const at = new Date(asUtc - offsetHours * 3_600_000);
    const p = Object.fromEntries(wall.formatToParts(at).map((x) => [x.type, x.value]));
    if (`${p.year}-${p.month}-${p.day}` === date && `${p.hour}:${p.minute}` === time) return at;
  }
  return null;
}
