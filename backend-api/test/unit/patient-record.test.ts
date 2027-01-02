import { LabReportsResponseSchema, PublicRxResponseSchema, SignInsResponseSchema, VitalsResponseSchema, AccessLogResponseSchema } from '@smarthealth/contracts';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { COLLECTIONS, type PrescriptionItemDoc } from '../../src/firebase/firestore-types.js';
import { deviceName } from '../../src/modules/auth/sign-ins.js';
import { levelOf } from '../../src/modules/record/levels.js';
import { publicRxUrl } from '../../src/modules/prescriptions/public.js';
import { createAuthContextService } from '../../src/security/auth-context.js';
import { openClinic, prescribe } from '../helpers/shop.js';
import { World } from '../helpers/world.js';

const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(900_000, 65)]);
const grant = (w: World, patient: string, doctor: string) =>
  w.db.seed(COLLECTIONS.accessGrants, 'g1', { id: 'g1', patient_id: patient, doctor_id: doctor, scope: 'read_only', status: 'active', grant_type: 'explicit', expires_at: '2099-01-01T00:00:00.000Z', granted_at: '2026-01-01T00:00:00.000Z' });

describe('measurements at home', () => {
  let w: World;
  let patient: string;
  let doctor: string;
  beforeEach(async () => {
    w = new World();
    ({ doctor } = await openClinic(w));
    patient = w.patient();
  });
  const add = (body: object) => w.call('post', '/patients/me/vitals', patient, body);

  it('keeps a reading encrypted and says where it stands', async () => {
    const saved = await add({ kind: 'bp', value: 185, value2: 95, note: 'after the stairs' });
    expect(saved.status).toBe(201);
    expect(saved.body).toMatchObject({ kind: 'bp', value: 185, value2: 95, level: 'urgent', note: 'after the stairs' });
    const row = w.db.row<Record<string, unknown>>(COLLECTIONS.vitals, saved.body.id)!;
    expect(JSON.stringify(row)).not.toContain('185');
    expect(JSON.stringify(row)).not.toContain('stairs');
    await add({ kind: 'sugar', value: 130, sugar_time: 'fasting', at: new Date(Date.now() - 3_600_000).toISOString() });
    const list = VitalsResponseSchema.parse((await w.call('get', '/patients/me/vitals', patient)).body).data;
    expect(list.map((v) => [v.kind, v.level])).toEqual([['bp', 'urgent'], ['sugar', 'high']]);
  });

  it('refuses numbers that cannot be, and a time in the future', async () => {
    for (const bad of [{ kind: 'bp', value: 120 }, { kind: 'bp', value: 80, value2: 120 }, { kind: 'spo2', value: 130 }, { kind: 'weight', value: 70, value2: 60 }, { kind: 'heart_rate', value: 70, sugar_time: 'fasting' }, { kind: 'weight', value: 70, at: '2099-01-01T00:00:00.000Z' }]) {
      expect((await add(bad)).status, JSON.stringify(bad)).toBe(422);
    }
  });

  it('only the patient and a doctor with access can read, and only the owner can remove', async () => {
    const { id } = (await add({ kind: 'weight', value: 70 })).body;
    const other = w.patient();
    expect((await w.call('delete', `/patients/me/vitals/${id}`, other)).status).toBe(404);
    expect((await w.call('get', `/doctor/patients/${patient}/vitals`, doctor)).status).toBe(403);
    grant(w, patient, doctor);
    expect((await w.call('get', `/doctor/patients/${patient}/vitals`, doctor)).body.data).toHaveLength(1);
    expect((await w.call('delete', `/patients/me/vitals/${id}`, patient)).status).toBe(204);
    expect((await w.call('get', '/patients/me/vitals', patient)).body.data).toEqual([]);
  });

  it('has limits for adults only', () => {
    const r = { value2: null, sugar_time: null } as const;
    expect(levelOf({ kind: 'spo2', value: 88, ...r }, true)).toBe('urgent');
    expect(levelOf({ kind: 'spo2', value: 97, ...r }, true)).toBe('ok');
    expect(levelOf({ kind: 'sugar', value: 50, ...r }, true)).toBe('urgent');
    expect(levelOf({ kind: 'sugar', value: 150, ...r }, true)).toBe('ok');
    expect(levelOf({ kind: 'bp', value: 120, value2: 80, sugar_time: null }, true)).toBe('ok');
    expect(levelOf({ kind: 'heart_rate', value: 130, ...r }, false)).toBeNull();
  });
});

describe('lab reports', () => {
  let w: World;
  let patient: string;
  let doctor: string;
  beforeEach(async () => {
    w = new World();
    ({ doctor } = await openClinic(w));
    patient = w.patient();
  });
  const send = (file: Buffer, over: object = {}, who = patient) => {
    const r = request(w.app).post('/v1/patients/me/lab-reports').set('Authorization', `Bearer ${who}`);
    for (const [k, v] of Object.entries({ title: 'Blood count', date: '2026-12-30', ...over })) void r.field(k, v as string);
    return r.attach('file', file, { filename: 'x.pdf', contentType: 'application/pdf' });
  };

  it('a file comes back exactly as it was sent, and is unreadable in the database', async () => {
    const saved = await send(PDF);
    expect(saved.status).toBe(201);
    expect(saved.body).toMatchObject({ title: 'Blood count', type: 'application/pdf', size: PDF.length, explanation: null });
    expect(w.db.rows(COLLECTIONS.labReportParts)).toHaveLength(3);
    expect(JSON.stringify(w.db.rows(COLLECTIONS.labReports))).not.toContain('Blood count');
    const back = await request(w.app).get(`/v1/patients/me/lab-reports/${saved.body.id}/file`).set('Authorization', `Bearer ${patient}`).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c)).on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect((back.body as Buffer).equals(PDF)).toBe(true);
    expect(back.headers['content-security-policy']).toContain('sandbox');
    expect(LabReportsResponseSchema.parse((await w.call('get', '/patients/me/lab-reports', patient)).body).data).toHaveLength(1);
    expect((await w.call('delete', `/patients/me/lab-reports/${saved.body.id}`, patient)).status).toBe(204);
    expect(w.db.rows(COLLECTIONS.labReportParts)).toHaveLength(0);
  });

  it('believes the first bytes of the file and nothing else', async () => {
    expect((await send(Buffer.from('<html><script>alert(1)</script></html>'))).status).toBe(422);
    expect((await send(Buffer.concat([PDF, Buffer.alloc(3 * 1024 * 1024)]))).status).toBe(413);
    expect((await send(PDF, { date: '2099-01-01' })).status).toBe(422);
  });

  it('a doctor needs access, and the patient sees who opened the file and where they work', async () => {
    const { id } = (await send(PDF)).body;
    expect((await w.call('get', `/doctor/patients/${patient}/lab-reports/${id}/file`, doctor)).status).toBe(403);
    grant(w, patient, doctor);
    expect((await w.call('get', `/doctor/patients/${patient}/lab-reports/${id}/file`, doctor)).status).toBe(200);
    expect((await w.call('get', `/patients/me/lab-reports/${id}/file`, w.patient())).status).toBe(404);
    const log = AccessLogResponseSchema.parse((await w.call('get', '/patients/me/access-log', patient)).body).data;
    expect(log[0]).toMatchObject({ action: 'LAB_REPORT_VIEWED', actor_role: 'doctor', facility: 'Clinic', reason: null });
  });

  it('asks for consent before an AI service sees the file, and has an answer without one', async () => {
    const { id } = (await send(PDF)).body;
    const refused = await w.call('post', `/patients/me/lab-reports/${id}/explain`, patient, { locale: 'en' });
    expect(refused.body.detail).toBe('consent_required');
    await w.call('post', '/patients/me/consents', patient, { type: 'ai_vision', version: '1.0', granted: true });
    const out = await w.call('post', `/patients/me/lab-reports/${id}/explain`, patient, { locale: 'en' });
    expect(out.status).toBe(200);
    expect(out.body.explanation).toMatchObject({ by_ai: false, locale: 'en' });
  });
});

describe('the public check of a printed prescription', () => {
  it('shows who wrote it and whether it is genuine, and nothing about the patient', async () => {
    const w = new World();
    const { doctor } = await openClinic(w);
    const patient = w.patient();
    const rx = await prescribe(w, doctor, patient);
    const code = publicRxUrl(w.deps, rx.id).split('/').pop()!;
    const look = (c: string) => request(w.app).get(`/v1/public/prescriptions/${c}`);
    const good = await look(code);
    expect(PublicRxResponseSchema.parse(good.body)).toMatchObject({ valid: true, signature_intact: true, status: 'pending', medicines: 1 });
    const detail = (await w.call('get', `/patients/me/prescriptions/${rx.id}`, patient)).body;
    expect(detail.verify_url).toBe(publicRxUrl(w.deps, rx.id));
    for (const secret of [patient, detail.patient.full_name, detail.patient.mrn, detail.items[0].drug.brand_name]) expect(good.text).not.toContain(secret);
    expect((await look(`${rx.id}_${'0'.repeat(24)}`)).body).toMatchObject({ valid: false, doctor_name: null });
    // Somebody changed the dose in the database.
    const item = w.db.rows<PrescriptionItemDoc>(COLLECTIONS.prescriptionItems)[0]!;
    await w.deps.db!.collection(COLLECTIONS.prescriptionItems).doc(item.id).update({ dose: '9 tablets' });
    expect((await look(code)).body).toMatchObject({ valid: true, signature_intact: false });
  });
});

describe('messages that only pretend to come from the payment company', () => {
  it('closes the door for the sender after twenty forged ones', async () => {
    const w = new World();
    const forged = () => request(w.app).post('/v1/payments/webhooks/sandbox').set('x-smarthealth-signature', 'nonsense').send({ type: 'payment', id: 'x' });
    for (let i = 0; i < 20; i += 1) expect((await forged()).status).toBe(401);
    expect((await forged()).status).toBe(429);
  });
});

describe('where the account is signed in', () => {
  it('lists the devices, ends one of them at once, and leaves the others', async () => {
    const w = new World();
    const patient = w.patient();
    const base = w.deps.verifyJwt;
    const app = buildApp(w.deps.env, {
      deps: {
        ...w.deps,
        // The time of the sign-in is part of the test token.
        verifyJwt: async (token) => ({ ...(await base(token.split('~')[0]!)), auth_time: Number(token.split('~')[1]) }),
        authContext: createAuthContextService(w.deps.db!, null),
      },
    });
    const now = Math.floor(Date.now() / 1000);
    const as = (time: number) => ({ Authorization: `Bearer ${patient}~${time}` });
    const me = (time: number, agent: string) => request(app).get('/v1/me').set(as(time)).set('User-Agent', agent);
    await me(now - 500, 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36').expect(200);
    await me(now, 'Mozilla/5.0 (Linux; Android 15) Chrome/130.0 Mobile Safari/537.36').expect(200);
    const list = SignInsResponseSchema.parse((await request(app).get('/v1/auth/sessions').set(as(now))).body).data;
    expect(list.map((s) => [s.device, s.current]).sort()).toEqual([['Chrome · Android', true], ['Chrome · Windows', false]]);
    const old = list.find((s) => !s.current)!;
    await request(app).delete(`/v1/auth/sessions/${list.find((s) => s.current)!.id}`).set(as(now)).expect(422);
    await request(app).delete(`/v1/auth/sessions/${old.id}`).set(as(now)).expect(204);
    await me(now - 500, 'x').expect(401);
    await me(now, 'x').expect(200);
    await me(now - 900, 'Mozilla/5.0 (iPhone) Safari/604').expect(200);
    const left = await request(app).post('/v1/auth/sessions/end-others').set(as(now)).expect(200);
    expect(left.body.data).toHaveLength(1);
    await me(now - 900, 'x').expect(401);
  });

  it('names a device without its version or address', () => {
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36 Edg/130.0', 'web')).toBe('Edge · Windows');
    expect(deviceName('Dart/3.11 (dart:io)', 'app')).toBe('SmartHealth app');
    expect(deviceName('', 'web')).toBe('Unknown device');
  });
});
