import { beforeEach, describe, expect, it } from 'vitest';
import { getEgyptDrugCatalog } from '../../src/ai/rag/retriever.js';
import {
  COLLECTIONS,
  type AppointmentDoc,
  type MedicationScheduleDoc,
  type PrescriptionItemDoc,
} from '../../src/firebase/firestore-types.js';
import { scheduleDispensedItems } from '../../src/modules/medications/routes.js';
import { dosesOn, nextDose, timesFor } from '../../src/modules/medications/schedule.js';
import { alternativesTo, isOnMarket, normalizeStrength } from '../../src/modules/ref/medicines.js';
import { addDays, cairoDate, cairoToUtc } from '../../src/shared/cairo-time.js';
import { processReminders } from '../../src/workers/reminders.js';
import { World } from '../helpers/world.js';

const plan = (over: object = {}) => ({
  times: ['09:00', '21:00'],
  every_days: 1 as const,
  start_date: '2026-01-10',
  end_date: '2026-01-17',
  starts_at: '2026-01-10T08:00:00.000Z', // 10:00 in Cairo
  ends_at: '2026-01-17T08:00:00.000Z',
  ...over,
});

describe('Dose times', () => {
  it('gives a 7-day twice-daily course exactly 14 doses, whatever the hour it starts', () => {
    const all = Array.from({ length: 12 }, (_, i) => dosesOn(plan(), addDays('2026-01-08', i))).flat();
    expect(all).toHaveLength(14);
    expect(all[0]).toBe('2026-01-10T19:00:00.000Z');
    expect(all.at(-1)).toBe('2026-01-17T07:00:00.000Z');
  });

  it('walks forward dose by dose and stops at the end', () => {
    expect(nextDose(plan(), new Date('2026-01-10T19:00:00.000Z'))).toBe('2026-01-11T07:00:00.000Z');
    expect(nextDose(plan(), new Date('2026-01-17T07:00:00.000Z'))).toBeNull();
  });

  it('keeps the same clock time when summer time starts', () => {
    const p = plan({ start_date: '2026-04-20', starts_at: '2026-04-20T00:00:00.000Z', ends_at: null, end_date: null });
    expect(dosesOn(p, '2026-04-23')[0]).toBe('2026-04-23T07:00:00.000Z');
    expect(dosesOn(p, '2026-04-24')[0]).toBe('2026-04-24T06:00:00.000Z');
  });

  it('repeats a weekly dose on the same weekday only', () => {
    const p = plan({ every_days: 7, times: ['09:00'], starts_at: '2026-01-10T00:00:00.000Z', ends_at: null, end_date: null });
    expect(dosesOn(p, '2026-01-11')).toEqual([]);
    expect(nextDose(p, new Date('2026-01-10T07:00:00.000Z'))).toBe('2026-01-17T07:00:00.000Z');
  });

  it.each([
    ['every_x_hours', 8, ['00:00', '08:00', '16:00']],
    ['every_x_hours', 5, null],
    ['every_x_hours', null, null],
    ['as_needed', null, null],
    ['once', null, null],
    ['at_bedtime', null, ['22:00']],
  ] as const)('maps %s / %s', (frequency, frequency_interval_hours, expected) => {
    expect(timesFor({ frequency, frequency_interval_hours })).toEqual(expected);
  });
});

describe('Medicine alternatives', () => {
  const catalog = getEgyptDrugCatalog();

  it('compares strengths by value and refuses unknown ones', () => {
    expect(normalizeStrength('0.5 gm')).toBe(normalizeStrength('500 MG'));
    expect(normalizeStrength('1 gm')).toBe('1000mg');
    expect(normalizeStrength('125mg/5ml')).toBe('125mg/5ml');
    for (const unknown of ['Standard', '120 ml', '']) expect(normalizeStrength(unknown)).toBeNull();
  });

  it('never offers another strength, form, ingredient, or a product that left the market', () => {
    let checked = 0;
    for (const drug of [...catalog.values()].slice(0, 400)) {
      for (const alt of alternativesTo(drug, catalog.values())) {
        checked += 1;
        expect(isOnMarket(alt)).toBe(true);
        expect(alt.dosageForm).toBe(drug.dosageForm);
        expect([...alt.activeIngredients].sort()).toEqual([...drug.activeIngredients].sort());
        expect(normalizeStrength(alt.strength)).toBe(normalizeStrength(drug.strength));
      }
    }
    expect(checked).toBeGreaterThan(50);
  });
});

describe('Medicine reminders', () => {
  let w: World;
  let patient: string;
  const base = '/patients/me';
  const create = (as: string, over: object = {}) =>
    w.call('post', `${base}/medication-schedules`, as, { name: 'Concor 5mg', dose: 'قرص واحد', times: ['09:00'], ...over });
  const row = (id: string) => w.db.row<MedicationScheduleDoc>(COLLECTIONS.medicationSchedules, id)!;
  const outbox = () => w.db.rows<{ template: string; payload: object }>(COLLECTIONS.outboxEvents);

  beforeEach(() => {
    w = new World();
    patient = w.patient();
  });

  it('shows patients the price with its date', async () => {
    const res = await w.call('get', '/ref/drugs?query=concor&limit=5', patient);
    expect(res.status).toBe(200);
    expect(res.body.prices_as_of).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(res.body.data[0].price_egp).toBeGreaterThan(0);
    const alt = await w.call('get', `/ref/drugs?equivalent_to=${res.body.data[0].id}`, patient);
    expect(alt.status).toBe(200);
    expect((await w.call('get', '/ref/drugs?equivalent_to=nope', patient)).status).toBe(404);
  });

  it('stores the medicine name encrypted and keeps it from other patients', async () => {
    const id = (await create(patient)).body.id as string;
    expect(JSON.stringify(row(id))).not.toMatch(/Concor|قرص/);
    const other = w.patient();
    expect((await w.call('get', `${base}/medication-schedules`, other)).body.data).toEqual([]);
    expect((await w.call('patch', `${base}/medication-schedules/${id}`, other, { active: false })).status).toBe(404);
    expect((await w.call('delete', `${base}/medication-schedules/${id}`, other)).status).toBe(404);
    expect((await w.call('delete', `${base}/medication-schedules/${id}`, patient)).status).toBe(204);
  });

  it('rejects duplicate times and a course that ends before it starts', async () => {
    expect((await create(patient, { times: ['09:00', '09:00'] })).status).toBe(422);
    expect((await create(patient, { times: ['25:00'] })).status).toBe(422);
    expect((await create(patient, { end_date: '2020-01-01' })).body.detail).toBe('end_date_before_start');
  });

  it('records, changes and takes back a dose, but not one that does not exist', async () => {
    const id = (await create(patient)).body.id as string;
    const today = cairoDate();
    const due_at = cairoToUtc(today, '09:00')!.toISOString();
    // The schedule started long ago and "now" is not tied to the hour the suite runs.
    w.db.seed(COLLECTIONS.medicationSchedules, id, { ...row(id), start_date: addDays(today, -5), starts_at: '2020-01-01T00:00:00.000Z' });
    const yesterday = cairoToUtc(addDays(today, -1), '09:00')!.toISOString();
    const put = (at: string, status: string | null) =>
      w.call('put', `${base}/doses`, patient, { schedule_id: id, due_at: at, status });
    const statusOf = async () =>
      (await w.call('get', `${base}/doses?date=${addDays(today, -1)}`, patient)).body.data[0].status as string;

    expect(await statusOf()).toBe('missed');
    expect((await put(yesterday, 'taken')).status).toBe(204);
    expect(await statusOf()).toBe('taken');
    await put(yesterday, null);
    expect(await statusOf()).toBe('missed');
    expect((await put(new Date(Date.parse(due_at) + 60_000).toISOString(), 'taken')).body.detail).toBe('no_such_dose');
    expect((await put(cairoToUtc(addDays(today, 2), '09:00')!.toISOString(), 'taken')).body.detail).toBe('dose_not_due_yet');
  });

  it('sends each due reminder once, even with two workers, and names no medicine', async () => {
    const id = (await create(patient)).body.id as string;
    const due = Date.parse(row(id).next_due_at!);
    expect(await processReminders(w.deps.db!, new Date(due - 1000))).toBe(0);
    const now = new Date(due + 1000);
    const sent = await Promise.all([processReminders(w.deps.db!, now), processReminders(w.deps.db!, now)]);
    expect(sent[0]! + sent[1]!).toBe(1);
    const events = outbox().filter((e) => e.template === 'medication_reminder');
    expect(events).toHaveLength(1);
    expect(JSON.stringify(events)).not.toContain('Concor');
    expect(Date.parse(row(id).next_due_at!)).toBeGreaterThan(now.getTime());
  });

  it('skips reminders that are hours late instead of sending them in a burst', async () => {
    const id = (await create(patient)).body.id as string;
    const late = new Date(Date.parse(row(id).next_due_at!) + 5 * 3_600_000);
    expect(await processReminders(w.deps.db!, late)).toBe(0);
    expect(Date.parse(row(id).next_due_at!)).toBeGreaterThan(late.getTime());
  });

  it('stays silent when reminders are off for a medicine, and keeps the medicine in the list', async () => {
    const id = (await create(patient)).body.id as string;
    expect((await w.call('patch', `${base}/medication-schedules/${id}`, patient, { remind: false, snooze_minutes: 15 })).body).toMatchObject({
      active: true,
      remind: false,
      snooze_minutes: 15,
    });
    expect(row(id).next_due_at).toBeNull();
    await w.call('patch', `${base}/medication-schedules/${id}`, patient, { remind: true });
    expect(row(id).next_due_at).not.toBeNull();
    expect(row(id).snooze_minutes).toBe(15);
  });

  describe('snoozing', () => {
    let id: string;
    let due_at: string;
    const snooze = (body: object = {}, as = patient) =>
      w.call('post', `${base}/doses/snooze`, as, { schedule_id: id, due_at, ...body });

    beforeEach(async () => {
      id = (await create(patient)).body.id as string;
      const day = addDays(cairoDate(), -1);
      due_at = cairoToUtc(day, '09:00')!.toISOString();
      w.db.seed(COLLECTIONS.medicationSchedules, id, { ...row(id), start_date: addDays(day, -5), starts_at: '2020-01-01T00:00:00.000Z' });
    });

    it('rings once more after the chosen minutes, then goes back to the plan', async () => {
      const res = await snooze({ minutes: 5 });
      expect(res.status).toBe(200);
      const until = Date.parse(res.body.snoozed_until);
      expect(until - Date.now()).toBeGreaterThan(4 * 60_000);
      expect(Date.parse(row(id).next_due_at!)).toBeLessThanOrEqual(until);
      expect((await w.call('get', `${base}/doses?date=${cairoDate(new Date(due_at))}`, patient)).body.data[0].snoozed_until).toBe(res.body.snoozed_until);
      w.db.seed(COLLECTIONS.medicationSchedules, id, { ...row(id), next_due_at: res.body.snoozed_until });
      expect(await processReminders(w.deps.db!, new Date(until + 1000))).toBe(1);
      expect(outbox().at(-1)!.payload).toMatchObject({ due_at });
      expect(row(id).snoozed).toBeNull();
      expect(Date.parse(row(id).next_due_at!)).toBeGreaterThan(until);
    });

    it('does not ring again for a dose that was taken meanwhile', async () => {
      await snooze({ minutes: 5 });
      await w.call('put', `${base}/doses`, patient, { schedule_id: id, due_at, status: 'taken' });
      expect(row(id).snoozed).toBeNull();
    });

    it('refuses an unknown dose and another patient', async () => {
      expect((await snooze({ due_at: '2026-01-01T00:00:00.000Z' })).body.detail).toBe('no_such_dose');
      expect((await snooze({}, w.patient())).status).toBe(404);
      expect((await snooze({ minutes: 1 })).status).toBe(422);
    });
  });

  it('counts planned and taken doses of the week, and the days in a row without a gap', async () => {
    const id = (await create(patient)).body.id as string;
    const today = cairoDate();
    w.db.seed(COLLECTIONS.medicationSchedules, id, { ...row(id), start_date: addDays(today, -30), starts_at: '2020-01-01T00:00:00.000Z' });
    const mark = (back: number, status: string) =>
      w.call('put', `${base}/doses`, patient, { schedule_id: id, due_at: cairoToUtc(addDays(today, -back), '09:00')!.toISOString(), status });
    await Promise.all([mark(1, 'taken'), mark(2, 'taken'), mark(3, 'skipped')]);
    const { body } = await w.call('get', `${base}/adherence`, patient);
    expect(body.days).toHaveLength(7);
    expect(body.days[5]).toMatchObject({ date: addDays(today, -1), planned: 1, taken: 1 });
    expect(body.days[3]).toMatchObject({ planned: 1, taken: 0, skipped: 1 });
    expect(body.streak).toBe(2);
    expect((await w.call('get', `${base}/adherence`, w.patient())).body.days.every((d: { planned: number }) => d.planned === 0)).toBe(true);
  });

  it('stops when the patient pauses the schedule', async () => {
    const id = (await create(patient)).body.id as string;
    const due = new Date(Date.parse(row(id).next_due_at!) + 1000);
    await w.call('patch', `${base}/medication-schedules/${id}`, patient, { active: false });
    expect(row(id).next_due_at).toBeNull();
    expect(await processReminders(w.deps.db!, due)).toBe(0);
  });

  it('reminds about a visit once, and not about a cancelled one', async () => {
    const visit = (status: string) => ({
      patient_id: patient,
      status,
      reminder_at: new Date(Date.now() - 1000).toISOString(),
      starts_at: new Date(Date.now() + 3_600_000).toISOString(),
    });
    w.db.seed(COLLECTIONS.appointments, 'a1', visit('booked')).seed(COLLECTIONS.appointments, 'a2', visit('cancelled'));
    expect(await processReminders(w.deps.db!)).toBe(1);
    expect(await processReminders(w.deps.db!)).toBe(0);
    expect(w.db.row<AppointmentDoc>(COLLECTIONS.appointments, 'a1')!.reminder_at).toBeNull();
  });

  it('creates schedules from a dispensed prescription without duplicating or overwriting them', async () => {
    const item = (id: string, over: object = {}) =>
      ({
        id,
        patient_id: patient,
        drug_brand_name: 'Augmentin 1g',
        dispensed_name: 'Hibiotic 1g',
        dose: '1 tablet',
        frequency: 'twice_daily',
        frequency_interval_hours: null,
        duration_days: 7,
        ...over,
      }) as unknown as PrescriptionItemDoc & { dispensed_name: string };
    const items = [item('i1'), item('i2', { frequency: 'as_needed' }), item('i3', { patient_id: 'someone-else' })];
    const run = () => scheduleDispensedItems(w.deps.db!, w.deps.fieldCipher, patient, items);
    expect(await run()).toBe(1);
    await w.call('patch', `${base}/medication-schedules/rx_i1`, patient, { times: ['10:00', '22:00'] });
    expect(await run()).toBe(0);
    const [s] = (await w.call('get', `${base}/medication-schedules`, patient)).body.data;
    // The reminder names the brand the patient was actually given.
    expect(s).toMatchObject({ name: 'Hibiotic 1g', times: ['10:00', '22:00'], from_prescription: true });
  });
});
