import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { COLLECTIONS, type AppointmentDoc } from '../../src/firebase/firestore-types.js';
import { slotsOn } from '../../src/modules/appointments/slots.js';
import { addDays, cairoDate, cairoToUtc, weekdayOf } from '../../src/shared/cairo-time.js';
import { CLINIC, World } from '../helpers/world.js';

const EVERY_DAY = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start: '09:00', end: '12:00' }));
const hours = (over: object = {}) => ({
  facility_id: CLINIC,
  accepting_bookings: true,
  slot_minutes: 30,
  fee_egp: 400,
  weekly: EVERY_DAY,
  closed_dates: [],
  ...over,
});
const tomorrow = () => addDays(cairoDate(), 1);
const at = (time: string, date = tomorrow()) => cairoToUtc(date, time)!.toISOString();

describe('Cairo clock', () => {
  it('uses +2 in winter, +3 in summer, and has no slot in the skipped spring hour', () => {
    expect(cairoToUtc('2026-01-10', '09:00')!.toISOString()).toBe('2026-01-10T07:00:00.000Z');
    expect(cairoToUtc('2026-07-10', '09:00')!.toISOString()).toBe('2026-07-10T06:00:00.000Z');
    // Last Friday of April: 00:00 becomes 01:00.
    expect(cairoToUtc('2026-04-24', '00:30')).toBeNull();
    const night = { weekly: [{ weekday: 5, start: '00:00', end: '02:00' }], closed_dates: [], slot_minutes: 30 };
    expect(slotsOn(night, '2026-04-24')).toHaveLength(2);
  });

  it('drops a slot that would run past closing time, and closed days', () => {
    const day = '2026-01-10';
    const h = { weekly: [{ weekday: weekdayOf(day), start: '09:00', end: '10:10' }], slot_minutes: 30, closed_dates: [] };
    expect(slotsOn(h, day)).toHaveLength(2);
    expect(slotsOn({ ...h, closed_dates: [day] }, day)).toHaveLength(0);
  });
});

describe('Appointments', () => {
  let w: World;
  let doctor: string;
  let patient: string;
  const key = () => ({ 'Idempotency-Key': randomUUID() });
  const book = (as: string, starts_at: string, over: object = {}) =>
    w.call('post', '/appointments', as, { doctor_id: doctor, starts_at, ...over }, key());
  const row = (id: string) => w.db.row<AppointmentDoc>(COLLECTIONS.appointments, id)!;
  const setStatus = (id: string, status: string, as = doctor) =>
    w.call('post', `/doctor/appointments/${id}/status`, as, { status });

  /** Puts an existing booking on today's list, an hour ago, as the clinic flow needs. */
  const moveToToday = (id: string) => {
    const past = new Date(Date.now() - 1000).toISOString();
    Object.assign(row(id), { date: cairoDate(), starts_at: past });
    w.db.seed(COLLECTIONS.appointments, id, { ...row(id), date: cairoDate(), starts_at: past });
  };

  beforeEach(async () => {
    w = new World();
    doctor = w.user('doctor', { specialtyCode: 'cardiology' });
    patient = w.patient();
    expect((await w.call('put', '/doctor/schedule', doctor, hours())).status).toBe(200);
  });

  it('finds the doctor by name whatever the spelling, and hides one whose licence was suspended', async () => {
    w.db.seed(COLLECTIONS.specialtiesReference, 'cardiology', { code: 'cardiology', name_en: 'Cardiology', name_ar: 'قلب وأوعية' });
    const find = (q: string) => w.call('get', `/doctors?query=${encodeURIComponent(q)}`, patient);
    expect((await find('قلب واوعيه')).body.data).toHaveLength(1);
    expect((await find('Dr. Test cardio')).body.data).toHaveLength(1);
    expect((await find('dentist')).body.data).toHaveLength(0);
    expect(JSON.stringify((await find('test')).body)).not.toMatch(/phone|email|license/);

    const licence = { practitioner_type: 'doctor', license_status: 'suspended', license_expires_at: '2099-01-01' };
    // Changed outside this server: the search may lag behind, a booking may not.
    w.db.seed(COLLECTIONS.practitioners, doctor, licence);
    expect((await book(patient, at('09:00'))).status).toBe(404);
    // Changed by this server, like every suspension: the search follows at once.
    await w.deps.db!.collection(COLLECTIONS.practitioners).doc(doctor).set(licence);
    expect((await find('test')).body.data).toHaveLength(0);
  });

  it('books a free slot, which then disappears from the list', async () => {
    const res = await book(patient, at('09:30'), { reason: 'صداع مستمر' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'booked', reason: 'صداع مستمر', fee_egp: 400, queue_number: null });
    expect(row(res.body.id).reason_enc).not.toContain('صداع');

    const slots = await w.call('get', `/doctors/${doctor}/slots?from=${tomorrow()}&days=1`, patient);
    expect(slots.body.days[0].slots).toHaveLength(5);
    expect(slots.body.days[0].slots).not.toContain(at('09:30'));
    expect(w.auditActions()).toContain('APPOINTMENT_BOOKED');
  });

  it('gives a contested slot to exactly one of many people booking at once', async () => {
    const people = Array.from({ length: 8 }, () => w.patient());
    const results = await Promise.all(people.map((p) => book(p, at('10:00'))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.body.code === 'APPT_SLOT_TAKEN')).toHaveLength(7);
  });

  it('refuses a patient two overlapping visits, even with different doctors and slot lengths', async () => {
    const first = doctor;
    expect((await book(patient, at('09:30'))).status).toBe(201);
    doctor = w.user('doctor');
    await w.call('put', '/doctor/schedule', doctor, hours({ slot_minutes: 45 }));
    expect((await book(patient, at('09:45'))).body.code).toBe('APPT_PATIENT_CONFLICT');
    doctor = first;
  });

  it('still protects old bookings after the doctor changes the slot length', async () => {
    await book(patient, at('09:30'));
    const res = await w.call('put', '/doctor/schedule', doctor, hours({ slot_minutes: 20 }));
    expect(res.body.conflicting_appointments).toBe(1);
    expect((await book(w.patient(), at('09:20'))).body.code).toBe('APPT_SLOT_TAKEN');
    expect((await book(w.patient(), at('10:00'))).status).toBe(201);
  });

  it.each([
    ['a time between slots', () => at('09:10'), 'outside_working_hours'],
    ['after closing', () => at('12:00'), 'outside_working_hours'],
    ['the past', () => at('09:00', addDays(cairoDate(), -1)), 'too_soon'],
    ['months ahead', () => at('09:00', addDays(cairoDate(), 90)), 'too_far_ahead'],
  ])('rejects %s', async (_name, when, detail) => {
    const res = await book(patient, when());
    expect([res.status, res.body.code, res.body.detail]).toEqual([422, 'APPT_NOT_AVAILABLE', detail]);
  });

  it('limits how many visits one person can hold, and cancelling frees the slot', async () => {
    const ids: string[] = [];
    for (const t of ['09:00', '09:30', '10:00', '10:30', '11:00']) ids.push((await book(patient, at(t))).body.id);
    expect((await book(patient, at('11:30'))).body.code).toBe('APPT_LIMIT_REACHED');
    expect((await w.call('post', `/appointments/${ids[0]}/cancel`, patient)).body.status).toBe('cancelled');
    expect((await book(w.patient(), at('09:00'))).status).toBe(201);
  });

  it('reschedules into a free slot only', async () => {
    const mine = (await book(patient, at('09:00'))).body.id as string;
    await book(w.patient(), at('10:00'));
    const move = (t: string, as = patient) =>
      w.call('post', `/appointments/${mine}/reschedule`, as, { starts_at: at(t) });
    expect((await move('10:00')).body.code).toBe('APPT_SLOT_TAKEN');
    expect((await move('11:00', w.patient())).status).toBe(404);
    expect((await move('11:00')).body.starts_at).toBe(at('11:00'));
    expect((await book(w.patient(), at('09:00'))).status).toBe(201);
  });

  it("keeps other people's appointments out of reach", async () => {
    const id = (await book(patient, at('09:00'))).body.id as string;
    const other = w.patient();
    const otherDoctor = w.user('doctor');
    expect((await w.call('post', `/appointments/${id}/cancel`, other)).status).toBe(404);
    expect((await setStatus(id, 'cancelled', otherDoctor)).status).toBe(404);
    expect((await w.call('get', '/appointments', other)).body.data).toEqual([]);
    expect((await w.call('get', `/doctor/appointments?date=${tomorrow()}`, otherDoctor)).body.data).toEqual([]);
    for (const role of ['pharmacist', 'paramedic', 'admin'] as const) {
      const as = w.user(role, { aal: 'aal2' });
      expect((await w.call('get', '/appointments', as)).status).toBe(403);
      expect((await w.call('get', '/doctor/appointments', as)).status).toBe(403);
    }
  });

  it('numbers patients by arrival and tells each one how many are ahead', async () => {
    const second = w.patient();
    const a = (await book(patient, at('09:00'))).body.id as string;
    const b = (await book(second, at('09:30'))).body.id as string;
    expect((await w.call('post', `/appointments/${a}/check-in`, patient)).body.detail).toBe('not_today');
    [a, b].forEach(moveToToday);

    // The later booking arrives first.
    expect((await w.call('post', `/appointments/${b}/check-in`, second)).body).toMatchObject({ queue_number: 1, ahead_of_you: 0 });
    expect((await w.call('post', `/appointments/${a}/check-in`, patient)).body).toMatchObject({ queue_number: 2, ahead_of_you: 1 });
    expect((await w.call('post', `/appointments/${a}/check-in`, patient)).body.code).toBe('APPT_STATE_INVALID');
    await setStatus(b, 'in_consultation');
    await setStatus(b, 'completed');
    expect((await w.call('get', '/appointments', patient)).body.data[0].ahead_of_you).toBe(0);
  });

  it('opens the record only when the visit starts, only with consent, and only for a day', async () => {
    const shared = (await book(patient, at('09:00'), { share_record: true })).body.id as string;
    const quiet = w.patient();
    const closed = (await book(quiet, at('09:30'))).body.id as string;
    const summary = (p: string) => w.call('get', `/doctor/patients/${p}/summary`, doctor);
    expect((await summary(patient)).status).toBe(403);

    for (const id of [shared, closed]) {
      moveToToday(id);
      expect((await setStatus(id, 'in_consultation')).body.code).toBe('APPT_STATE_INVALID');
      await setStatus(id, 'checked_in');
      expect((await setStatus(id, 'in_consultation')).status).toBe(200);
    }
    expect((await summary(quiet)).status).toBe(403);
    expect((await summary(patient)).status).toBe(200);
    const [grant] = w.db.rows<{ expires_at: string; grant_type: string }>(COLLECTIONS.accessGrants);
    expect(grant!.grant_type).toBe('encounter');
    expect(Date.parse(grant!.expires_at) - Date.now()).toBeLessThanOrEqual(24 * 3_600_000);
    expect(w.auditActions()).toContain('ACCESS_GRANT_CREATED');
  });

  it('only lets a doctor publish hours at their own clinic, without overlaps', async () => {
    const put = (body: object) => w.call('put', '/doctor/schedule', doctor, body);
    expect((await put(hours({ facility_id: 'fac-elsewhere' }))).status).toBe(403);
    const clash = [{ weekday: 1, start: '09:00', end: '12:00' }, { weekday: 1, start: '11:00', end: '13:00' }];
    expect((await put(hours({ weekly: clash }))).status).toBe(422);
    expect((await put(hours({ weekly: [{ weekday: 1, start: '12:00', end: '09:00' }] }))).status).toBe(422);
    expect((await w.call('put', '/doctor/schedule', patient, hours())).status).toBe(403);
  });
});
