import { beforeEach, describe, expect, it } from 'vitest';
import { COLLECTIONS, type AppointmentDoc } from '../../src/firebase/firestore-types.js';
import { addDays, cairoDate } from '../../src/shared/cairo-time.js';
import { at, book, inTwoDays, key, openClinic, visit } from '../helpers/shop.js';
import { World } from '../helpers/world.js';

describe('A follow-up needs a recent examination by the same doctor', () => {
  let w: World;
  let doctor: string;
  let secretary: string;
  let patient: string;
  const today = cairoDate();
  beforeEach(async () => {
    w = new World();
    ({ doctor, secretary } = await openClinic(w));
    patient = w.patient();
  });

  /** An examination `ago` days back, through the real booking and then moved into the past. */
  async function exam(ago: number, over: Partial<AppointmentDoc> = {}, by = doctor) {
    const id = await book(w, patient, by, at('09:00', addDays(today, 5)));
    const date = addDays(today, -ago);
    await w.deps.db!.collection(COLLECTIONS.appointments).doc(id).update({ status: 'completed', date, starts_at: at('09:00', date), ends_at: at('09:30', date), ...over });
    return id;
  }
  const ask = async (who = patient, by = doctor) => (await w.call('get', `/appointments/followup-eligibility?doctorId=${by}`, who)).body;
  const tryBook = (day = inTwoDays(), time = '12:00', by = doctor) => w.call('post', '/appointments', patient, { doctor_id: by, starts_at: at(time, day), visit_type: 'follow_up' }, key());
  async function refused(reason: string, day?: string, by = doctor) {
    const res = await tryBook(day, '12:00', by);
    expect([res.status, res.body.code, res.body.detail]).toEqual([422, 'APPT_FOLLOW_UP_NOT_ALLOWED', reason]);
  }

  it('refuses without any earlier examination', async () => {
    expect(await ask()).toEqual({ eligible: false, reason: 'no_exam', lastExamDate: null, validUntil: null, remainingDays: 0, alreadyUsed: false, windowDays: 14 });
    await refused('no_exam');
  });

  it('refuses after an examination with another doctor', async () => {
    const other = await openClinic(w);
    await exam(2, {}, other.doctor);
    expect((await ask()).reason).toBe('no_exam');
    await refused('no_exam');
    expect((await ask(patient, other.doctor)).eligible).toBe(true);
  });

  it.each([['booked', 'exam_not_completed'], ['checked_in', 'exam_not_completed'], ['cancelled', 'no_exam'], ['no_show', 'no_exam']] as const)('an examination that is only %s does not count', async (status, reason) => {
    await exam(status === 'booked' ? -5 : 1, { status });
    expect(await ask()).toMatchObject({ eligible: false, reason });
    await refused(reason);
  });

  it('allows it inside the window, until the last day and not one day longer', async () => {
    await exam(4);
    expect(await ask()).toEqual({ eligible: true, reason: null, lastExamDate: addDays(today, -4), validUntil: addDays(today, 10), remainingDays: 10, alreadyUsed: false, windowDays: 14 });
    await refused('date_after_window', addDays(today, 11));
    const ok = await tryBook(addDays(today, 10));
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
    expect(ok.body).toMatchObject({ visit_type: 'follow_up', fee_egp: 150 });
  });

  it('ends one day after the window', async () => {
    const id = await exam(14);
    expect(await ask()).toMatchObject({ eligible: true, remainingDays: 0, validUntil: today });
    await w.deps.db!.collection(COLLECTIONS.appointments).doc(id).update({ date: addDays(today, -15) });
    expect(await ask()).toMatchObject({ eligible: false, reason: 'expired' });
    await refused('expired');
  });

  it('allows one follow-up for each examination; a cancelled one gives the right back', async () => {
    await exam(3);
    const first = (await tryBook()).body.id as string;
    expect(await ask()).toMatchObject({ eligible: false, reason: 'already_used', alreadyUsed: true });
    await refused('already_used', addDays(today, 3));
    expect((await w.call('post', `/appointments/${first}/cancel`, patient, {})).status).toBe(200);
    expect((await ask()).eligible).toBe(true);
    await w.deps.db!.collection(COLLECTIONS.appointments).doc(first).update({ status: 'completed' });
    expect((await ask()).reason).toBe('already_used');
  });

  it('two requests at the same moment cannot use one examination twice', async () => {
    await exam(3);
    const both = await Promise.all([tryBook(inTwoDays(), '12:00'), tryBook(inTwoDays(), '15:00')]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 422]);
  });

  it('the doctor shortens the window from 14 to 7 days, offers two follow-ups, or none', async () => {
    await exam(10);
    expect((await ask()).eligible).toBe(true);
    const settings = (await w.call('get', '/clinic/settings', doctor)).body.settings;
    const set = (over: object) => w.call('put', '/clinic/settings', doctor, { ...settings, ...over });
    expect((await set({ follow_up_days: 7 })).status).toBe(200);
    expect(await ask()).toMatchObject({ eligible: false, reason: 'expired', windowDays: 7 });
    await refused('expired');
    await set({ follow_up_limit: 2 });
    expect((await tryBook()).status).toBe(201);
    expect((await ask()).eligible).toBe(true);
    await set({ follow_up_limit: 0 });
    expect((await ask()).reason).toBe('not_offered');
    for (const days of [2, 31]) expect((await set({ follow_up_days: days })).status).toBe(422);
  });

  it('a patient cannot get around it by changing or moving a visit, and the clinic may decide otherwise', async () => {
    const id = await book(w, patient, doctor);
    const change = (who: string, visit_type: string) => w.call('post', `/appointments/${id}/visit-type`, who, { visit_type });
    expect((await change(patient, 'follow_up')).body.code).toBe('APPT_FOLLOW_UP_NOT_ALLOWED');
    expect((await change(secretary, 'follow_up')).status).toBe(200);
    expect(visit(w, id)).toMatchObject({ visit_type: 'follow_up', fee_egp: 150, follow_up_granted: true });
    // What the clinic gave can be moved.
    expect((await w.call('post', `/appointments/${id}/reschedule`, patient, { starts_at: at('13:00', addDays(today, 20)) })).status).toBe(200);

    patient = w.patient();
    await exam(3);
    const own = (await tryBook()).body.id as string;
    const move = (day: string) => w.call('post', `/appointments/${own}/reschedule`, patient, { starts_at: at('14:00', day) });
    expect((await move(addDays(today, 12))).body.detail).toBe('date_after_window');
    expect((await move(addDays(today, 8))).status).toBe(200);
  });
});
