import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { COLLECTIONS, type AppointmentDoc } from '../../src/firebase/firestore-types.js';
import { buildQueue, type QueueRow } from '../../src/modules/clinic/queue.js';
import { cairoDate } from '../../src/shared/cairo-time.js';
import { at, book, key, openClinic, OTC, prescribe, RX, inTwoDays, visit } from '../helpers/shop.js';
import { CLINIC, World } from '../helpers/world.js';

const row = (over: Partial<QueueRow>): QueueRow => ({
  source: 'entry', id: 'x', kind: 'new', status: 'checked_in', name: 'N', company: null, product: null, starts_at: null, arrived_at: '2026-06-01T08:00:00.000Z', queue_number: 1, queue_order: null, priority_reason: null, must_move: false, fee_egp: 0,
  payment: null, started_at: null, ...over,
});
const rules = { queue_mode: 'fcfs' as const, minutes: { new: 20, follow_up: 10, rep: 5 }, rep_every: 2 };
const now = new Date('2026-06-01T10:00:00.000Z');

describe('The line of a clinic', () => {
  it('spaces representatives, puts urgent people first and adds up the minutes of each visit type', () => {
    const q = buildQueue(
      [
        row({ id: 'r1', kind: 'rep', queue_number: 1 }), row({ id: 'a', queue_number: 2 }), row({ id: 'b', kind: 'follow_up', queue_number: 3 }), row({ id: 'c', queue_number: 4 }), row({ id: 'r2', kind: 'rep', queue_number: 5 }),
        row({ id: 'u', queue_number: 6, priority_reason: 'Chest pain' }),
      ],
      rules, now, null,
    );
    expect(q.items.map((i) => i.id)).toEqual(['u', 'a', 'r1', 'b', 'c', 'r2']);
    expect(q.items.map((i) => i.wait_minutes)).toEqual([0, 20, 40, 45, 55, 75]);
    expect(q.counts).toMatchObject({ waiting: 6, new: 3, follow_up: 1, rep: 2 });
    expect(q.ends_at).toBe('2026-06-01T11:20:00.000Z');
  });

  it('follows the clock in time-slot mode, and a visit that runs over pushes everybody back', () => {
    const q = buildQueue(
      [
        row({ id: 'late', queue_number: 1, starts_at: '2026-06-01T11:00:00.000Z' }), row({ id: 'early', queue_number: 2, starts_at: '2026-06-01T09:30:00.000Z' }),
        row({ id: 'in', status: 'in_consultation', started_at: '2026-06-01T09:00:00.000Z' }), row({ id: 'later', status: 'booked', starts_at: '2026-06-01T13:00:00.000Z', queue_number: null }),
      ],
      { ...rules, queue_mode: 'time_slot' }, now, null,
    );
    expect(q.now_serving?.id).toBe('in');
    expect(q.items.map((i) => i.id)).toEqual(['in', 'early', 'late', 'later']);
    expect(q.items[1]!.wait_minutes).toBe(2);
    expect(q.items[3]!.eta).toBe('2026-06-01T13:00:00.000Z');
  });
});

describe('The clinic and its secretary', () => {
  let w: World;
  let doctor: string;
  let secretary: string;
  let patient: string;
  const post = (path: string, as: string, body: object = {}) => w.call('post', path, as, body, key());

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(at('08:00')) });
    onTestFinished(() => void vi.useRealTimers());
    w = new World();
    patient = w.patient();
    ({ doctor, secretary } = await openClinic(w));
  });

  it('runs the day: arrival, next patient, urgent case, order by hand, and the patient sees the waiting time', async () => {
    const mine = await book(w, patient, doctor, at('10:00', cairoDate()));
    expect((await post(`/clinic/queue/appointment/${mine}/status`, secretary, { status: 'checked_in' })).status).toBe(200);
    await post('/clinic/queue/walk-ins', secretary, { name: 'Walk In', visit_type: 'follow_up' });
    const rep = await post('/clinic/queue/reps', secretary, { name: 'Rep', company: 'Pharco', product: 'New tablet' });
    expect(rep.body.items.find((i: { kind: string }) => i.kind === 'rep')).toMatchObject({ company: 'Pharco', fee_egp: 0 });
    const walkIn = rep.body.items.find((i: { name: string }) => i.name === 'Walk In');
    expect(walkIn).toMatchObject({ fee_egp: 150, minutes: 10 });
    // Names of walk-ins are not readable in the database.
    expect(JSON.stringify(w.db.rows(COLLECTIONS.queueEntries))).not.toContain('Walk In');

    expect((await post(`/clinic/queue/entry/${walkIn.id}/priority`, secretary, { urgent: true })).status).toBe(422);
    const urgent = await post(`/clinic/queue/entry/${walkIn.id}/priority`, secretary, { urgent: true, reason: 'High fever' });
    expect(urgent.body.items[0].id).toBe(walkIn.id);
    const place = (await w.call('get', `/appointments/${mine}/queue`, patient)).body;
    expect(place).toMatchObject({ status: 'checked_in', ahead_of_you: 1 });
    expect(JSON.stringify(place)).not.toContain('Walk In');

    const called = await post('/clinic/queue/next', doctor);
    expect(called.body.now_serving.id).toBe(walkIn.id);
    const again = await post('/clinic/queue/next', secretary);
    expect(again.body.now_serving.id).toBe(mine);
    expect(again.body.counts.done).toBe(1);
    expect(w.auditActions()).toEqual(expect.arrayContaining(['QUEUE_PRIORITY_CHANGED', 'QUEUE_REP_ADDED', 'QUEUE_WALK_IN_ADDED']));
  });

  it('moves somebody in the line by hand', async () => {
    for (const name of ['First', 'Second', 'Third']) await post('/clinic/queue/walk-ins', secretary, { name });
    const items = (await w.call('get', '/clinic/queue', secretary)).body.items as Array<{ id: string; name: string }>;
    const id = (n: string) => items.find((i) => i.name === n)!.id;
    const moved = await post(`/clinic/queue/entry/${id('Third')}/move`, secretary, { after: { source: 'entry', id: id('First') } });
    expect(moved.body.items.map((i: { name: string }) => i.name)).toEqual(['First', 'Third', 'Second']);
  });

  it('a secretary never reaches notes, prescriptions or the doctor’s own pages', async () => {
    const rx = await prescribe(w, doctor, patient);
    for (const [method, path, body] of [
      ['get', `/doctor/patients/${patient}/timeline`], ['get', `/prescriptions/${rx.id}`], ['get', '/doctor/formulary'], ['get', '/clinic/team'], ['get', '/clinic/dashboard'], ['get', `/patients/${patient}/timeline`],
      ['post', '/prescriptions', {}], ['put', '/clinic/settings', {}], ['get', '/admin/finance'], ['get', '/pharmacy/orders'],
    ] as const) {
      const res = await w.call(method, path, secretary, body, key());
      expect([403, 404], `${method} ${path} → ${res.status}`).toContain(res.status);
    }
    expect((await w.call('get', '/clinic/queue', secretary)).status).toBe(200);
    // Another clinic's list is not found, whatever the id.
    const other = await openClinic(w);
    const visitId = await book(w, patient, doctor, at('11:00', cairoDate()));
    expect((await post(`/clinic/queue/appointment/${visitId}/status`, other.secretary, { status: 'checked_in' })).status).toBe(404);
  });

  it('the doctor makes, limits and switches off an account of a secretary', async () => {
    const body = { full_name: 'New Secretary', email: 'sec@example.test', password: 'Strong-Pass-2026', permissions: ['queue'] };
    const made = await post('/clinic/team', doctor, body);
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    expect(made.body).toMatchObject({ role: 'secretary', active: true, permissions: ['queue'] });
    expect(JSON.stringify(made.body)).not.toContain(body.password);
    expect((await w.call('get', '/clinic/team', doctor)).body.data).toHaveLength(2);
    const off = await w.call('patch', `/clinic/team/${made.body.id}`, doctor, { active: false });
    expect(off.body.active).toBe(false);
    const rival = w.user('doctor');
    expect((await w.call('patch', `/clinic/team/${made.body.id}`, rival, { active: true })).status).toBe(404);

    const limited = w.employee('secretary', doctor, ['queue']);
    expect((await w.call('get', '/clinic/queue', limited)).status).toBe(200);
    expect((await w.call('get', '/desk/payments', limited)).status).toBe(403);
    expect((await w.call('get', '/clinic/leaves', limited)).status).toBe(403);
  });

  it('a half-day leave blocks only its half, and reopening gives the time back', async () => {
    const day = inTwoDays();
    const leave = await post('/clinic/leaves', secretary, { date_from: day, date_to: day, part: 'morning' });
    expect(leave.status, JSON.stringify(leave.body)).toBe(201);
    expect((await post('/appointments', patient, { doctor_id: doctor, starts_at: at('10:00', day) })).status).toBeGreaterThanOrEqual(400);
    await book(w, patient, doctor, at('17:00', day));
    expect((await w.call('delete', `/clinic/leaves/${leave.body.data[0].id}`, doctor)).status).toBe(200);
    await book(w, w.patient(), doctor, at('10:00', day));
  });

  it('a follow-up is cheaper, and only for somebody who was here lately', async () => {
    const res = await post('/appointments', patient, { doctor_id: doctor, starts_at: at('12:00', cairoDate()), visit_type: 'follow_up' });
    expect(res.status).toBeGreaterThanOrEqual(400);
    const first = await book(w, patient, doctor, at('10:00', cairoDate()));
    await w.deps.db!.collection(COLLECTIONS.appointments).doc(first).update({ status: 'completed', completed_at: new Date().toISOString() } satisfies Partial<AppointmentDoc>);
    const id = await book(w, patient, doctor, at('12:00', cairoDate()), { visit_type: 'follow_up' });
    expect(visit(w, id).fee_egp).toBe(150);
  });

  it('shows the daily takings by method and by person', async () => {
    const a = await book(w, patient, doctor, at('10:00', cairoDate()));
    const p = (await post('/desk/payments', secretary, { subject_type: 'appointment', subject_id: a })).body;
    await post(`/desk/payments/${p.id}/collect`, secretary, { amount_egp: 400 });
    const up = (await w.call('get', '/desk/cash-up', secretary)).body;
    expect(up).toMatchObject({ totals: { cash_egp: 400, net_egp: 400, payments: 1 }, by_person: [{ id: secretary, cash_egp: 400 }] });
    expect((await w.call('get', '/clinic/dashboard', doctor)).body).toMatchObject({ revenue: { totals: { cash_egp: 400 } }, secretaries: 1 });
  });

  it('keeps the doctor’s own list of medicines and finds the others by group', async () => {
    const known = { drug_id: OTC.id, brand_name: 'typed wrong', default_dose: '1 tablet', favorite: true };
    const list = await post('/doctor/formulary', doctor, known);
    expect(list.status, JSON.stringify(list.body)).toBe(201);
    expect(list.body.data[0]).toMatchObject({ active_ingredient: OTC.genericNameEn, company: OTC.manufacturer, favorite: true });
    const own = await post('/doctor/formulary', doctor, { drug_id: null, brand_name: 'My cream', rep_name: 'Hany', rep_phone: '0100' });
    expect(own.body.data).toHaveLength(2);
    const id = own.body.data[1].id;
    expect((await w.call('delete', `/doctor/formulary/${id}`, doctor)).body.data).toHaveLength(1);
    expect((await w.call('get', '/doctor/formulary', w.user('doctor'))).body.data).toHaveLength(0);

    for (const by of ['ingredient', 'company', 'category', 'form']) {
      const groups = (await w.call('get', `/ref/drugs/browse?by=${by}`, doctor)).body.groups;
      expect(groups.length).toBeGreaterThan(1);
      const inside = (await w.call('get', `/ref/drugs/browse?by=${by}&value=${encodeURIComponent(groups[0].value)}`, doctor)).body.data;
      expect(inside.length).toBeGreaterThan(0);
      const prices = inside.map((d: { price_egp: number | null }) => d.price_egp ?? 0);
      expect(prices[0]).toBeLessThanOrEqual(prices.at(-1)!);
    }
  });

  it('splits the history into my visits, with what changed, and everybody’s, with the medicines of others', async () => {
    const colleague = w.user('doctor');
    const encounter = (id: string, doctorId: string, daysAgo: number, names: string[], prescription_ids: string[] = []) =>
      w.db.seed(COLLECTIONS.encounters, id, {
        patient_id: patient, doctor_id: doctorId, doctor_name: `Dr ${doctorId === doctor ? 'Me' : 'Other'}`, doctor_specialty_code: null, facility_id: CLINIC, facility_name: 'Clinic', encounter_type: 'outpatient', status: 'finalized', visibility: 'normal', addenda: [],
        diagnoses: names.map((n) => ({ code: n, name_en: n, name_ar: n })), prescription_ids, started_at: new Date(Date.now() - daysAgo * 86_400_000).toISOString(), ended_at: null, version: 1,
      });
    w.grant(patient, doctor);
    encounter('e1', doctor, 30, ['Hypertension', 'Cough']);
    encounter('e2', doctor, 2, ['Hypertension', 'Diabetes']);
    await prescribe(w, colleague, patient, RX);
    const t = (await w.call('get', `/doctor/patients/${patient}/timeline`, doctor)).body;
    expect(t.mine.map((v: { id: string }) => v.id)).toEqual(['e2', 'e1']);
    expect(t.all).toHaveLength(3);
    expect(t.comparison).toMatchObject({ days_between: 28, new_diagnoses: ['Diabetes'], gone_diagnoses: ['Cough'] });
    expect(t.other_doctors_medicines).toHaveLength(1);
    expect((await w.call('get', `/doctor/patients/${patient}/timeline`, w.user('doctor'))).status).toBe(403);
  });
});
