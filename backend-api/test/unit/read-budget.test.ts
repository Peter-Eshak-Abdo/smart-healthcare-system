import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DAILY_READ_LIMIT } from '../../src/firebase/read-meter.js';
import { Day, type Client } from '../helpers/day.js';

/**
 * What version 1.1.0 read for the same visits, measured with this file on its code (30 December 2026). Do not change
 * these numbers; they are what the improvement is compared with.
 */
const BEFORE = { patient: 822, doctor: 1233, pharmacist: 30, admin: 1040, 'idle hour': 240 };
const BEFORE_DAY = 12 * (BEFORE.patient + BEFORE.doctor) + 4 * (BEFORE.pharmacist + BEFORE.admin) + 24 * BEFORE['idle hour'];

const CLIENT: Client = { staleSeconds: 30, healthSeconds: 60 };
const table: Record<string, object> = {};

/** `npm run db:reads` prints the table. */
afterAll(() => {
  // eslint-disable-next-line no-console -- the table is the purpose of the command
  if (process.env.READS_REPORT) console.table(table);
});
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-03T08:00:00Z') }));
afterEach(() => vi.useRealTimers());

const note = (name: string, before: number, after: number) => {
  table[name] = { 'version 1.1.0': before, now: after, saved: `${Math.round((1 - after / before) * 100)}%` };
  return 1 - after / before;
};

/** A change that makes a page read much more fails here, long before the free limit of the real database is reached. */
describe('database reads', () => {
  it.each(['patient', 'doctor', 'pharmacist', 'admin'] as const)('a second visit of a %s costs less than a third', async (role) => {
    const day = await new Day(true).prepare();
    note(`${role}, first visit after a restart`, BEFORE[role], await day.cost(() => day.sessions[role](CLIENT)));
    const again = await day.cost(() => day.sessions[role](CLIENT));
    expect(note(`${role}, next visit`, BEFORE[role], again)).toBeGreaterThan(0.7);
  });

  it('the background workers cost almost nothing while nobody is there', async () => {
    const day = await new Day(true).prepare();
    await day.idleHour();
    expect(note('one hour without visitors', BEFORE['idle hour'], await day.cost(() => day.idleHour()))).toBeGreaterThan(0.9);
  });

  it('a whole day costs less than 30% of before, far below the free limit', async () => {
    const day = await new Day(true).prepare();
    const reads = await day.cost(() => day.whole(CLIENT));
    expect(note('a whole day, 32 visits', BEFORE_DAY, reads)).toBeGreaterThan(0.7);
    expect(reads).toBeLessThan(DAILY_READ_LIMIT / 4);
  }, 30_000);
});
