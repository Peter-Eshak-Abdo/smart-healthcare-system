import type { MedicationScheduleDto } from '@smarthealth/contracts';
import { describe, expect, it } from 'vitest';
import { doseKey, dosesOnDay, dosesToAlert, planOf, TIME_PLANS } from '@/lib/reminders/plan';

const plan = (change: Partial<MedicationScheduleDto> = {}): MedicationScheduleDto => ({
  id: 's1', name: 'Concor', dose: '1 tablet', times: ['09:00', '21:00'], every_days: 1, start_date: '2027-01-01', end_date: null,
  active: true, from_prescription: false, remind: true, snooze_minutes: 15, ...change,
});
const at = (iso: string) => Date.parse(iso);

describe('the plan of one day', () => {
  it('follows the Cairo clock in winter and in summer', () => {
    expect(dosesOnDay([plan()], '2027-01-02').map((d) => d.due_at)).toEqual(['2027-01-02T07:00:00.000Z', '2027-01-02T19:00:00.000Z']);
    expect(dosesOnDay([plan()], '2027-07-02')[0]!.due_at).toBe('2027-07-02T06:00:00.000Z');
  });
  it('leaves out paused, finished and weekly medicines that are not due', () => {
    expect(dosesOnDay([plan({ active: false }), plan({ end_date: '2027-01-01' })], '2027-01-02')).toEqual([]);
    expect(dosesOnDay([plan({ every_days: 7 })], '2027-01-07')).toEqual([]);
    expect(dosesOnDay([plan({ every_days: 7 })], '2027-01-08')).toHaveLength(2);
  });
});

describe('when to remind', () => {
  const doses = dosesOnDay([plan()], '2027-01-02');
  const [morning] = doses;
  const due = at(morning!.due_at);
  const answer = (status: string, snoozed_until: string | null = null) => [{ ...morning!, status, snoozed_until }];
  it('at the time, for an hour', () => {
    expect(dosesToAlert(doses, [], {}, due - 1)).toEqual([]);
    expect(dosesToAlert(doses, [], {}, due)).toEqual([morning]);
    expect(dosesToAlert(doses, [], {}, due + 3_600_000)).toEqual([]);
  });
  it('not after "taken" or "skip", and not when the reminder is off', () => {
    expect(dosesToAlert(doses, answer('taken'), {}, due)).toEqual([]);
    expect(dosesToAlert(doses, answer('skipped'), {}, due)).toEqual([]);
    expect(dosesToAlert(dosesOnDay([plan({ remind: false })], '2027-01-02'), [], {}, due)).toEqual([]);
  });
  it('again after "later", chosen here or on another device', () => {
    const later = due + 15 * 60_000;
    expect(dosesToAlert(doses, [], { [doseKey(morning!)]: later }, later - 1)).toEqual([]);
    expect(dosesToAlert(doses, [], { [doseKey(morning!)]: later }, later)).toEqual([morning]);
    expect(dosesToAlert(doses, answer('due', new Date(later).toISOString()), {}, later - 1)).toEqual([]);
  });
});

it('offers ready-made times and recognises them', () => {
  expect(TIME_PLANS.every8('06:30')).toEqual(['06:30', '14:30', '22:30']);
  expect(planOf(['22:30', '06:30', '14:30'])).toBe('every8');
  expect(planOf(['09:00', '21:00'])).toBe('every12');
  expect(planOf(['08:00'])).toBe('daily');
  expect(planOf(['08:00', '13:00'])).toBeNull();
});
