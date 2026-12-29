import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { describe, expect, it } from 'vitest';
import { matchFaceTemplates } from '../../src/firebase/biometric-match.js';
import { pickBestGrant } from '../../src/firebase/firestore-helpers.js';
import { COLLECTIONS, type AccessGrantDoc } from '../../src/firebase/firestore-types.js';
import { computeShareCodeHmac } from '../../src/modules/access/routes.js';
import { allocateRxNumber } from '../../src/modules/prescriptions/routes.js';
import { verifyAuditChain, writeAuditLog } from '../../src/security/audit.js';
import { FakeDb } from '../helpers/fake-db.js';
import { CLINIC, PHARMACY, World } from '../helpers/world.js';

const DRUG = {
  brand_name: 'Panadol 500mg',
  generic_name: 'Paracetamol',
  active_ingredient: 'Paracetamol',
  strength: '500mg',
  dosage_form: 'tablet',
  base_unit: 'tablet',
  atc_code: 'N02BE01',
  is_controlled: false,
  is_active: true,
};

function seedEncounter(w: World, patientId: string, doctorId: string, over: object = {}): string {
  const id = randomUUID();
  w.db.seed(COLLECTIONS.encounters, id, {
    patient_id: patientId,
    doctor_id: doctorId,
    doctor_name: 'Dr',
    doctor_specialty_code: null,
    facility_id: CLINIC,
    facility_name: 'Clinic',
    encounter_type: 'outpatient',
    status: 'open',
    visibility: 'normal',
    diagnoses: [],
    addenda: [],
    prescription_ids: [],
    started_at: new Date().toISOString(),
    ended_at: null,
    version: 1,
    ...over,
  });
  return id;
}

const issueBody = (patientId: string, encounterId: string) => ({
  patient_id: patientId,
  encounter_id: encounterId,
  items: [
    {
      client_key: 'a',
      drug_id: 'drug-paracetamol-500',
      dose: '1 tablet',
      route: 'oral',
      frequency: 'twice_daily',
      duration_days: 5,
      quantity: 10,
      quantity_unit: 'tablet',
    },
  ],
});

describe('doctor access follows the patient’s consent', () => {
  it('refuses a safety check for a patient who never granted access', async () => {
    const w = new World();
    const doctor = w.user('doctor');
    const patient = w.patient();
    const body = { patient_id: patient, items: [{ client_key: 'a', drug_id: 'drug-paracetamol-500' }] };

    const denied = await w.call('post', '/prescriptions/check', doctor, body);
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('ACCESS_GRANT_REQUIRED');

    w.grant(patient, doctor, { scope: 'read_only' });
    expect((await w.call('post', '/prescriptions/check', doctor, body)).status).toBe(200);
  });

  it('stops prescribing, editing and diagnosing once the grant is revoked', async () => {
    const w = new World();
    w.db.seed(COLLECTIONS.drugReference, 'drug-paracetamol-500', DRUG);
    const doctor = w.user('doctor');
    const patient = w.patient();
    const grant = w.grant(patient, doctor);
    const enc = seedEncounter(w, patient, doctor);
    const idem = () => ({ 'Idempotency-Key': randomUUID() });

    const ok = await w.call('post', '/prescriptions', doctor, issueBody(patient, enc), idem());
    expect(ok.status).toBe(201);
    expect(w.db.row<{ prescription_ids: string[] }>(COLLECTIONS.encounters, enc)?.prescription_ids).toHaveLength(1);

    expect((await w.call('delete', `/patients/me/access-grants/${grant}`, patient)).status).toBe(204);

    const attempts = [
      await w.call('post', '/prescriptions', doctor, issueBody(patient, enc), idem()),
      await w.call('patch', `/doctor/encounters/${enc}`, doctor, { notes_internal: 'x' }),
      await w.call('post', `/doctor/encounters/${enc}/diagnoses`, doctor, {
        icd10_code: 'I10',
        is_primary: true,
        add_to_problem_list: true,
        is_chronic: true,
      }),
      await w.call('post', `/doctor/encounters/${enc}/addenda`, doctor, { text: 'late note' }),
    ];
    expect(attempts.map((r) => r.body.code)).toEqual(Array(4).fill('ACCESS_GRANT_REQUIRED'));
    expect(w.db.rows(COLLECTIONS.prescriptions)).toHaveLength(1);
  });

  it('allows only an addendum 24 hours after the encounter closed', async () => {
    const w = new World();
    const doctor = w.user('doctor');
    const patient = w.patient();
    w.grant(patient, doctor);
    const enc = seedEncounter(w, patient, doctor, {
      status: 'closed',
      ended_at: new Date(Date.now() - 25 * 3600_000).toISOString(),
    });
    const edit = await w.call('patch', `/doctor/encounters/${enc}`, doctor, { notes_internal: 'x' });
    expect([edit.status, edit.body.detail]).toEqual([409, 'edit_window_closed']);
    const add = await w.call('post', `/doctor/encounters/${enc}/addenda`, doctor, { text: 'late note' });
    expect(add.status).toBe(201);
  });

  it('keeps every note when addenda are written at the same time', async () => {
    const w = new World();
    const doctor = w.user('doctor');
    const patient = w.patient();
    w.grant(patient, doctor);
    const enc = seedEncounter(w, patient, doctor);
    await Promise.all(
      ['one', 'two', 'three'].map((text) =>
        w.call('post', `/doctor/encounters/${enc}/addenda`, doctor, { text }),
      ),
    );
    expect(w.db.row<{ addenda: unknown[] }>(COLLECTIONS.encounters, enc)?.addenda).toHaveLength(3);
  });

  it('prefers a valid read-write grant over expired and read-only ones', () => {
    const g = (over: Partial<AccessGrantDoc>) =>
      ({ status: 'active', scope: 'read_only', expires_at: '2030-01-01T00:00:00.000Z', ...over }) as AccessGrantDoc;
    const now = '2027-01-01T00:00:00.000Z';
    const expired = Array.from({ length: 8 }, () => g({ expires_at: '2026-01-01T00:00:00.000Z', scope: 'read_write' }));
    const best = pickBestGrant([...expired, g({}), g({ id: 'rw', scope: 'read_write' })], now);
    expect(best?.id).toBe('rw');
    expect(pickBestGrant(expired, now)).toBeNull();
  });
});

describe('share codes', () => {
  const setup = () => {
    const w = new World();
    const patient = w.patient({ mrn: 'SH-ABCD1234' });
    const hmac = computeShareCodeHmac(w.deps.keyring.blindIndexKey, 'SH-ABCD1234', '123456').toString('hex');
    w.db.seed(COLLECTIONS.shareCodes, 'code', {
      patient_id: patient,
      mrn: 'SH-ABCD1234',
      code_hmac: hmac,
      grant_duration_days: 7,
      scope: 'read_write',
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      redeemed_at: null,
    });
    return w;
  };
  const redeem = (w: World, doctor: string, code: string) =>
    w.call('post', '/doctor/access/redeem', doctor, { patient_mrn: 'SH-ABCD1234', code });

  it('gives one grant when two doctors redeem the same code together', async () => {
    const w = setup();
    const results = await Promise.all([redeem(w, w.user('doctor'), '123456'), redeem(w, w.user('doctor'), '123456')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 403]);
    expect(w.db.rows(COLLECTIONS.accessGrants)).toHaveLength(1);
  });

  it('refuses even the correct code after five wrong guesses', async () => {
    const w = setup();
    const doctor = w.user('doctor');
    for (let i = 0; i < 5; i += 1) await redeem(w, doctor, `00000${i}`);
    expect((await redeem(w, doctor, '123456')).status).toBe(429);
    expect(w.db.rows(COLLECTIONS.accessGrants)).toHaveLength(0);
  });
});

describe('pharmacy', () => {
  async function issued() {
    const w = new World();
    w.db.seed(COLLECTIONS.drugReference, 'drug-paracetamol-500', DRUG);
    const doctor = w.user('doctor');
    const patient = w.patient();
    const pharmacist = w.user('pharmacist');
    w.grant(patient, doctor);
    const enc = seedEncounter(w, patient, doctor);
    const rx = await w.call('post', '/prescriptions', doctor, issueBody(patient, enc), {
      'Idempotency-Key': randomUUID(),
    });
    const verification = randomUUID();
    w.db.seed(COLLECTIONS.verifySessions, verification, {
      prescription_id: rx.body.id,
      pharmacy_id: PHARMACY,
      pharmacy_name: 'Pharmacy',
      pharmacist_id: pharmacist,
      method: 'pickup_token',
      pickup_jti: null,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    });
    const itemId = rx.body.items[0].id as string;
    const dispense = (items: object[]) =>
      w.call(
        'post',
        `/pharmacy/prescriptions/${rx.body.id}/dispensations`,
        pharmacist,
        { verification_id: verification, items },
        { 'Idempotency-Key': randomUUID() },
      );
    return { w, doctor, patient, pharmacist, rx, itemId, dispense, verification };
  }

  it('does not over-dispense through duplicate lines', async () => {
    const { w, itemId, dispense } = await issued();
    const res = await dispense([
      { prescription_item_id: itemId, quantity: 10 },
      { prescription_item_id: itemId, quantity: 10 },
    ]);
    expect([res.status, res.body.detail]).toEqual([422, 'duplicate_prescription_item']);
    expect(w.db.rows(COLLECTIONS.dispensations)).toHaveLength(0);
  });

  it('dispenses the full quantity once when two requests race', async () => {
    const { w, itemId, dispense } = await issued();
    const line = [{ prescription_item_id: itemId, quantity: 10 }];
    const results = await Promise.all([dispense(line), dispense(line)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(w.db.rows(COLLECTIONS.dispensations)).toHaveLength(1);
  });

  it('blocks dispensing when the prescriber’s licence was revoked after verification', async () => {
    const { w, doctor, itemId, dispense } = await issued();
    await w.db.collection(COLLECTIONS.practitioners).doc(doctor).update({ license_status: 'revoked' });
    const res = await dispense([{ prescription_item_id: itemId, quantity: 1 }]);
    expect(res.body.code).toBe('RX_PRESCRIBER_INVALID');
  });

  it('shows readable active allergies, including free text, and hides resolved ones', async () => {
    const { w, patient, pharmacist, rx, verification } = await issued();
    await w.call('post', '/patients/me/allergies', patient, {
      allergen_type: 'other',
      allergen_code: null,
      free_text: 'Local anaesthetic at dentist',
      severity: 'severe',
    });
    w.db
      .seed(COLLECTIONS.medicalRecords, 'a1', { patient_id: patient, kind: 'allergy', allergen_code: 'CLS-PENICILLINS', status: 'active', severity: 'severe', source: 'patient_reported', recorded_at: 'x' })
      .seed(COLLECTIONS.medicalRecords, 'a2', { patient_id: patient, kind: 'allergy', allergen_code: 'CLS-NSAIDS', status: 'resolved', severity: 'mild', source: 'patient_reported', recorded_at: 'x' });
    const res = await w.call('get', `/pharmacy/prescriptions/${rx.body.id}?verification_id=${verification}`, pharmacist);
    expect(res.body.patient_for_pharmacy.allergies.map((a: { name: string }) => a.name).sort()).toEqual([
      'Local anaesthetic at dentist',
      'Penicillins',
    ]);
  });

  it('voids an SMS code after five wrong tries', async () => {
    const { w, pharmacist, rx } = await issued();
    await w.db
      .collection(COLLECTIONS.prescriptions)
      .doc(rx.body.id)
      .update({ paper_code_hash: await argon2.hash('ABC234', { timeCost: 2, memoryCost: 1024 }) });
    const verify = (presence: object) =>
      w.call('post', '/pharmacy/prescriptions/verify', pharmacist, {
        mode: 'rx_code',
        rx_number: rx.body.rx_number,
        verification_code: 'ABC234',
        pharmacy_id: PHARMACY,
        presence,
      });
    const sent = await verify({ method: 'sms_otp', otp_request_id: null });
    expect(sent.status).toBe(202);
    const id = sent.body.otp_request_id as string;
    const { otp } = JSON.parse((await w.redis.get(`rx:otp:${id}`))!) as { otp: string };
    const wrong = otp === '111111' ? '222222' : '111111';
    for (let i = 0; i < 5; i += 1) {
      expect((await verify({ method: 'sms_otp', otp_request_id: id, otp_code: wrong })).status).not.toBe(200);
    }
    expect((await verify({ method: 'sms_otp', otp_request_id: id, otp_code: otp })).status).toBe(429);
  });

  it('never reuses a prescription number', async () => {
    const db = new FakeDb().seed(COLLECTIONS.prescriptions, 'x', { rx_number: 'RX-2026-111111' });
    const draws = ['RX-2026-111111', 'RX-2026-222222'];
    expect(await allocateRxNumber(db.asFirestore(), () => draws.shift()!)).toBe('RX-2026-222222');
    await expect(allocateRxNumber(db.asFirestore(), () => 'RX-2026-111111')).rejects.toThrow('rx_number_exhausted');
  });
});

describe('patients cannot overwrite what a clinician confirmed', () => {
  it('rejects blood type and allergy changes on confirmed values', async () => {
    const w = new World();
    const patient = w.patient({ blood_type_source: 'clinician_confirmed' });
    w.db.seed(COLLECTIONS.medicalRecords, 'c1', { patient_id: patient, kind: 'allergy', status: 'active', source: 'clinician_confirmed' });
    expect((await w.call('put', '/patients/me/blood-type', patient, { value: 'AB-' })).status).toBe(403);
    expect((await w.call('delete', '/patients/me/allergies/c1', patient)).status).toBe(403);
    expect(w.db.row(COLLECTIONS.patients, patient)).toMatchObject({ blood_type: 'O+' });
    expect(w.db.row(COLLECTIONS.medicalRecords, 'c1')).toMatchObject({ status: 'active' });
  });

  it('cannot delete another record type, or another patient’s, through the allergy route', async () => {
    const w = new World();
    const patient = w.patient();
    w.db
      .seed(COLLECTIONS.medicalRecords, 'med', { patient_id: patient, kind: 'medication', status: 'active', source: 'patient_reported' })
      .seed(COLLECTIONS.medicalRecords, 'other', { patient_id: 'someone', kind: 'allergy', status: 'active', source: 'patient_reported' });
    expect((await w.call('delete', '/patients/me/allergies/med', patient)).status).toBe(404);
    expect((await w.call('delete', '/patients/me/allergies/other', patient)).status).toBe(404);
  });
});

describe('biometric data', () => {
  it('erases the stored vector on deletion of consent', async () => {
    const w = new World();
    const patient = w.patient();
    w.db.seed(COLLECTIONS.biometricTemplates, 't1', { patient_id: patient, status: 'active', key_version: 1, transformed_vector: [1, 0], deleted_at: null });
    const res = await w.call('post', '/patients/me/consents', patient, { type: 'biometric_face', version: '1', granted: false });
    expect(res.status).toBe(200);
    expect(w.db.row(COLLECTIONS.biometricTemplates, 't1')).toMatchObject({ status: 'deleted', transformed_vector: [] });
  });

  it('compares against every template, not just the first 500', async () => {
    const db = new FakeDb();
    for (let i = 0; i < 1200; i += 1) {
      db.seed(COLLECTIONS.biometricTemplates, `t${String(i).padStart(4, '0')}`, {
        patient_id: `p${i}`,
        status: 'active',
        key_version: 1,
        transformed_vector: i === 1199 ? [1, 0] : [0, 1],
      });
    }
    const [top] = await matchFaceTemplates(db.asFirestore(), [1, 0], { keyVersion: 1 });
    expect(top).toEqual({ patient_id: 'p1199', score: 1 });
  });
});

describe('audit trail', () => {
  const auth = { userId: 'u', role: 'admin' as const, fullName: 'Admin' };
  async function chain(n: number) {
    const db = new FakeDb();
    for (let i = 0; i < n; i += 1) {
      await writeAuditLog(db.asFirestore(), auth, { action: `A${i}`, resourceType: 't' });
    }
    const last = db.rows<{ id: string; seq: number }>(COLLECTIONS.systemLogs).at(-1)!;
    return { db, last, verify: async () => (await verifyAuditChain(db.asFirestore())).status };
  }

  it('is intact when nobody touched it, across page boundaries and concurrent writers', async () => {
    const { db, verify } = await chain(3);
    await Promise.all(
      Array.from({ length: 1100 }, (_, i) =>
        writeAuditLog(db.asFirestore(), auth, { action: `B${i}`, resourceType: 't' }),
      ),
    );
    expect(await verify()).toBe('ok');
  });

  it('detects removal of the newest entry', async () => {
    const { db, last, verify } = await chain(3);
    await db.collection(COLLECTIONS.systemLogs).doc(last.id).delete();
    expect(await verify()).toBe('broken');
  });

  it('detects a changed actor name or IP address', async () => {
    const { db, last, verify } = await chain(3);
    await db.collection(COLLECTIONS.systemLogs).doc(last.id).update({ actor_name: 'Someone else' });
    expect(await verify()).toBe('broken');
  });

  it('records clinical writes', async () => {
    const w = new World();
    const doctor = w.user('doctor');
    const patient = w.patient();
    w.grant(patient, doctor);
    const enc = await w.call('post', `/doctor/patients/${patient}/encounters`, doctor, {
      encounter_type: 'outpatient',
      facility_id: CLINIC,
    });
    await w.call('patch', `/doctor/encounters/${enc.body.id}`, doctor, { end: true });
    await w.call('put', `/doctor/patients/${patient}/blood-type`, doctor, { value: 'A+', verified_by_lab: true });
    await w.call('post', `/doctor/patients/${patient}/conditions`, doctor, { icd10_code: 'I10', is_chronic: true, status: 'active' });
    expect(w.auditActions()).toEqual(['ENCOUNTER_CREATED', 'ENCOUNTER_UPDATED', 'CRITICAL_INFO_UPDATED', 'CONDITION_ADDED']);
  });
});

describe('staff MFA', () => {
  it('blocks staff without a second factor only when enforcement is on', async () => {
    const on = new World({ env: { STAFF_MFA_REQUIRED: true } });
    expect((await on.call('get', '/doctor/patients', on.user('doctor'))).body.code).toBe('AUTH_MFA_REQUIRED');
    expect((await on.call('get', '/doctor/patients', on.user('doctor', { aal: 'aal2' }))).status).toBe(200);
    expect((await on.call('get', '/patients/me/critical-info', on.patient())).status).toBe(200);
    const off = new World();
    expect((await off.call('get', '/doctor/patients', off.user('doctor'))).status).toBe(200);
  });
});

describe('client mistakes are not server errors', () => {
  it('answers 400 to malformed JSON', async () => {
    const w = new World();
    const res = await w
      .call('post', '/prescriptions/check', w.user('doctor'))
      .set('Content-Type', 'application/json')
      .send('{"broken');
    expect([res.status, res.body.detail]).toEqual([400, 'malformed_json']);
  });
});
