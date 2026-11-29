#!/usr/bin/env node
/**
 * Live cross-role E2E: Patient -> Doctor -> Pharmacist -> Paramedic -> Admin against a running
 * backend-api and REAL Firebase Auth/Firestore (or the emulators).
 *
 *   node backend-api/dist/main.js            # or npm run dev:backend
 *   node e2e/live-roles.e2e.mjs
 *
 * Env:
 *   E2E_API_BASE_URL       default http://127.0.0.1:4000
 *   E2E_FIREBASE_API_KEY   default: NEXT_PUBLIC_FIREBASE_API_KEY from web-admin/.env.local
 *   FIREBASE_AUTH_EMULATOR_HOST  use the Auth emulator instead of the real project
 *   SEED_DEMO_PASSWORD     password of the seeded demo staff accounts
 *
 * Creates fresh `e2e.*@example.test` accounts on every run (a new patient + a new doctor); the new
 * doctor is suspended at the end. Seeded demo staff accounts are used for pharmacist/paramedic/admin.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = (process.env.E2E_API_BASE_URL ?? 'http://127.0.0.1:4000').replace(/\/+$/, '');
const EMU = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '';
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'SmartHealth@2026!';

function readApiKey() {
  if (process.env.E2E_FIREBASE_API_KEY) return process.env.E2E_FIREBASE_API_KEY;
  if (EMU) return 'fake-api-key';
  const f = path.join(ROOT, 'web-admin', '.env.local');
  const m = fs.existsSync(f) && fs.readFileSync(f, 'utf8').match(/^NEXT_PUBLIC_FIREBASE_API_KEY=(.*)$/m);
  if (!m) throw new Error('Set E2E_FIREBASE_API_KEY (or web-admin/.env.local)');
  return m[1].trim().replace(/[,;]+$/, '').replace(/^["']|["']$/g, '');
}
const API_KEY = readApiKey();
const IDT = EMU
  ? `http://${EMU}/identitytoolkit.googleapis.com/v1`
  : 'https://identitytoolkit.googleapis.com/v1';

const rnd = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
const stamp = Date.now();
const uuid = () => crypto.randomUUID();

async function api(method, p, { token, body, headers = {} } = {}) {
  const res = await fetch(`${API}${p}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Client': 'web/1.0.0',
      'Accept-Language': 'ar',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 300) };
  }
  return { status: res.status, body: json, headers: res.headers };
}
const show = (r) => `${r.status} ${JSON.stringify(r.body).slice(0, 400)}`;

async function signIn(email, password) {
  const res = await fetch(`${IDT}/accounts:signInWithPassword?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const json = await res.json();
  assert.equal(res.status, 200, `sign-in failed for ${email}: ${JSON.stringify(json.error ?? json)}`);
  return json.idToken;
}

const results = [];
let currentSection = '';
function section(name) {
  currentSection = name;
  console.log(`\n=== ${name}`);
}
async function step(name, fn) {
  const label = `[${currentSection}] ${name}`;
  try {
    await fn();
    results.push(['PASS', label]);
    console.log(`PASS  ${name}`);
  } catch (err) {
    results.push(['FAIL', label]);
    console.error(`FAIL  ${name}\n      ${String(err.message).split('\n').slice(0, 6).join('\n      ')}`);
  }
}

// ---- step-up device (ECDSA P-256), as the mobile app does ------------------------------------
const device = (() => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return {
    id: uuid(),
    privateKey,
    spkiB64: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
  };
})();
async function stepUp(token, purpose) {
  const ch = await api('POST', '/v1/auth/step-up/challenge', {
    token,
    body: { device_id: device.id, purpose },
  });
  assert.equal(ch.status, 200, `challenge ${show(ch)}`);
  const msg = Buffer.concat([
    Buffer.from('SH-STEPUP-v1'),
    Buffer.from([0]),
    Buffer.from(ch.body.nonce_b64, 'base64'),
    Buffer.from([0]),
    Buffer.from(purpose),
    Buffer.from([0]),
    Buffer.from(device.id),
  ]);
  const signature_b64 = crypto.sign('sha256', msg, device.privateKey).toString('base64');
  const v = await api('POST', '/v1/auth/step-up/verify', {
    token,
    body: { challenge_id: ch.body.challenge_id, device_id: device.id, signature_b64 },
  });
  assert.equal(v.status, 200, `verify ${show(v)}`);
  return v.body.step_up_token;
}

// ---- fixtures -------------------------------------------------------------------------------
const patient = {
  role: 'patient',
  email: `e2e.patient.${stamp}@example.test`,
  phone: `010${rnd(8)}`,
  password: 'Patient#2026x',
  confirm_password: 'Patient#2026x',
  full_name: 'مريضة اختبار الأدوار',
  national_id: `29901011${rnd(6)}`,
  date_of_birth: '1999-01-01',
  sex: 'female',
  blood_type: 'A+',
  preferred_locale: 'ar',
  accept_terms: true,
};
const newDoctor = {
  role: 'doctor',
  email: `e2e.doctor.${stamp}@example.test`,
  phone: `011${rnd(8)}`,
  password: 'Doctor#2026x',
  confirm_password: 'Doctor#2026x',
  full_name: 'د. اختبار الترخيص',
  date_of_birth: '1988-05-12',
  sex: 'male',
  license_number: `EG-MED-${rnd(6)}`,
  specialty_code: 'cardiology',
  preferred_locale: 'ar',
  accept_terms: true,
};

const S = {}; // shared state across flows

// =============================================================================================
section('0. Health & auth edge cases');
await step('GET /v1/health + /v1/ready 200', async () => {
  const h = await api('GET', '/v1/health');
  assert.equal(h.status, 200);
  const r = await api('GET', '/v1/ready');
  assert.equal(r.status, 200, show(r));
});
await step('no token -> 401 AUTH_TOKEN_MISSING (problem+json, not 500)', async () => {
  const r = await api('GET', '/v1/patients/me/critical-info');
  assert.equal(r.status, 401);
  assert.equal(r.body.code, 'AUTH_TOKEN_MISSING');
});
await step('garbage token -> 401 AUTH_TOKEN_INVALID', async () => {
  const r = await api('GET', '/v1/me', { token: 'not.a.jwt' });
  assert.equal(r.status, 401);
  assert.equal(r.body.code, 'AUTH_TOKEN_INVALID');
});
await step('weak password on sign-up -> 422', async () => {
  const r = await api('POST', '/v1/auth/register', {
    body: { ...patient, email: `weak.${stamp}@example.test`, password: '123', confirm_password: '123' },
  });
  assert.equal(r.status, 422, show(r));
});

// =============================================================================================
section('1. Patient');
await step('register fresh patient -> 201 active + MRN', async () => {
  const r = await api('POST', '/v1/auth/register', { body: patient });
  assert.equal(r.status, 201, show(r));
  assert.match(r.body.mrn, /^SH-[0-9A-HJKMNP-TV-Z]{8}$/);
  S.mrn = r.body.mrn;
});
await step('duplicate email -> 409', async () => {
  const r = await api('POST', '/v1/auth/register', { body: patient });
  assert.equal(r.status, 409, show(r));
});
await step('login -> GET /v1/me 200 with Firestore profile', async () => {
  S.patientToken = await signIn(patient.email, patient.password);
  const r = await api('GET', '/v1/me', { token: S.patientToken });
  assert.equal(r.status, 200, show(r));
  assert.equal(r.body.role, 'patient');
  assert.equal(r.body.patient.mrn, S.mrn);
  S.patientId = r.body.id;
});
await step('PATCH /v1/me full_name -> 200', async () => {
  const r = await api('PATCH', '/v1/me', { token: S.patientToken, body: { full_name: patient.full_name } });
  assert.equal(r.status, 200, show(r));
});
await step('consents (ai_assistant, emergency_contacts_share) -> 200', async () => {
  for (const type of ['ai_assistant', 'emergency_contacts_share']) {
    const r = await api('POST', '/v1/patients/me/consents', {
      token: S.patientToken,
      body: { type, version: '1.0', granted: true },
    });
    assert.equal(r.status, 200, `${type}: ${show(r)}`);
  }
});
await step('add allergy (Warfarin, severe) -> 201', async () => {
  const r = await api('POST', '/v1/patients/me/allergies', {
    token: S.patientToken,
    body: {
      allergen_type: 'ingredient',
      allergen_code: 'ING-WARFARIN',
      free_text: null,
      severity: 'severe',
      reaction: 'نزيف',
    },
  });
  assert.equal(r.status, 201, show(r));
});
await step('blood type + emergency contact -> 200/201', async () => {
  const b = await api('PUT', '/v1/patients/me/blood-type', { token: S.patientToken, body: { value: 'A+' } });
  assert.equal(b.status, 200, show(b));
  const c = await api('POST', '/v1/patients/me/emergency-contacts', {
    token: S.patientToken,
    body: {
      full_name: 'أحمد الأخ',
      relationship: 'sibling',
      phone: `+2010${rnd(8)}`,
      priority: 1,
      share_with_emergency: true,
    },
  });
  assert.equal(c.status, 201, show(c));
});
await step('critical-info reflects allergy + blood type', async () => {
  const r = await api('GET', '/v1/patients/me/critical-info', { token: S.patientToken });
  assert.equal(r.status, 200, show(r));
  assert.equal(r.body.blood_type.value, 'A+');
  assert.ok(r.body.allergies.length >= 1);
});
await step('AI assistant: normal question -> 200 non-emergency', async () => {
  const s = await api('POST', '/v1/assistant/sessions', { token: S.patientToken, body: { locale: 'ar' } });
  assert.equal(s.status, 201, show(s));
  S.sessionId = s.body.session_id;
  const m = await api('POST', `/v1/assistant/sessions/${S.sessionId}/messages`, {
    token: S.patientToken,
    body: { text: 'عندي برد خفيف وكحة بقالهم يومين', client_message_id: uuid() },
  });
  assert.equal(m.status, 200, show(m));
  assert.notEqual(m.body.triage.level, 'emergency');
  assert.equal(m.body.emergency_action, null);
  assert.ok(m.body.reply?.text, 'reply text present');
});
await step('AI assistant: red flag -> emergency takeover (call 123), rules only', async () => {
  const m = await api('POST', `/v1/assistant/sessions/${S.sessionId}/messages`, {
    token: S.patientToken,
    body: { text: 'chest pain and sweating right now', client_message_id: uuid() },
  });
  assert.equal(m.status, 200, show(m));
  assert.equal(m.body.triage.level, 'emergency');
  assert.equal(m.body.triage.red_flag, true);
  assert.equal(m.body.emergency_action?.phone, '123');
  assert.equal(m.body.triage.source, 'rules');
});
await step('emergency card is a signed SHEC1 token', async () => {
  const r = await api('GET', '/v1/patients/me/emergency-card', { token: S.patientToken });
  assert.equal(r.status, 200, show(r));
  assert.match(r.body.qr_payload, /^SHEC1\./);
  S.cardQr = r.body.qr_payload;
});
await step('patient cannot call admin or doctor APIs -> 403', async () => {
  const a = await api('GET', '/v1/admin/users', { token: S.patientToken });
  assert.equal(a.status, 403, show(a));
  const d = await api('GET', '/v1/doctor/patients', { token: S.patientToken });
  assert.equal(d.status, 403, show(d));
});
await step('register step-up device + share code (6 digits)', async () => {
  const d = await api('POST', '/v1/auth/devices', {
    token: S.patientToken,
    body: {
      device_id: device.id,
      platform: 'web',
      model: 'e2e-node',
      public_key_spki_b64: device.spkiB64,
      key_algorithm: 'ES256',
      biometric_bound: false,
    },
  });
  assert.ok([200, 201].includes(d.status), `device ${show(d)}`);
  S.pickupStepUp = await stepUp(S.patientToken, 'pickup_token');
  const sc = await api('POST', '/v1/patients/me/share-codes', {
    token: S.patientToken,
    headers: { 'X-Step-Up-Token': S.pickupStepUp },
    body: { grant_duration_days: 7, scope: 'read_write' },
  });
  assert.equal(sc.status, 201, show(sc));
  assert.match(sc.body.code, /^\d{6}$/);
  S.shareCode = sc.body.code;
});

// =============================================================================================
section('2. Doctor');
await step('login seeded doctor', async () => {
  S.doctorToken = await signIn('karim.doctor@smarthealth.eg', DEMO_PASSWORD);
});
await step('no grant yet -> summary 403 ACCESS_GRANT_REQUIRED', async () => {
  const r = await api('GET', `/v1/doctor/patients/${S.patientId}/summary`, { token: S.doctorToken });
  assert.equal(r.status, 403, show(r));
  assert.equal(r.body.code, 'ACCESS_GRANT_REQUIRED');
});
await step('redeem share code -> grant; patient listed', async () => {
  const r = await api('POST', '/v1/doctor/access/redeem', {
    token: S.doctorToken,
    body: { patient_mrn: S.mrn, code: S.shareCode },
  });
  assert.equal(r.status, 200, show(r));
  const again = await api('POST', '/v1/doctor/access/redeem', {
    token: S.doctorToken,
    body: { patient_mrn: S.mrn, code: S.shareCode },
  });
  assert.equal(again.status, 403, `code must be single-use: ${show(again)}`);
  const l = await api('GET', '/v1/doctor/patients?limit=50', { token: S.doctorToken });
  assert.equal(l.status, 200, show(l));
  assert.ok(l.body.data.some((p) => p.patient_id === S.patientId), 'patient in doctor list');
});
await step('patient summary shows the patient-reported allergy', async () => {
  const r = await api('GET', `/v1/doctor/patients/${S.patientId}/summary`, { token: S.doctorToken });
  assert.equal(r.status, 200, show(r));
  assert.equal(r.body.patient.mrn, S.mrn);
  assert.ok(r.body.critical.allergies.length >= 1);
});
await step('open encounter + primary diagnosis (I10, chronic)', async () => {
  const e = await api('POST', `/v1/doctor/patients/${S.patientId}/encounters`, {
    token: S.doctorToken,
    body: { encounter_type: 'outpatient', facility_id: 'fac-cairo-clinic-01', chief_complaint: 'صداع وضغط عالي' },
  });
  assert.equal(e.status, 201, show(e));
  S.encounterId = e.body.id;
  const d = await api('POST', `/v1/doctor/encounters/${S.encounterId}/diagnoses`, {
    token: S.doctorToken,
    body: {
      icd10_code: 'I10',
      is_primary: true,
      clinical_notes: 'PRIVATE-ENCOUNTER-NOTE-should-never-reach-ER',
      add_to_problem_list: true,
      is_chronic: true,
    },
  });
  assert.equal(d.status, 201, show(d));
});
await step('safety check: drug-allergy conflict (Warfarin) flagged, override required', async () => {
  const r = await api('POST', '/v1/prescriptions/check', {
    token: S.doctorToken,
    body: { patient_id: S.patientId, items: [{ client_key: 'a', drug_id: 'drug-warfarin-5' }] },
  });
  assert.equal(r.status, 200, show(r));
  const alert = r.body.alerts.find((a) => a.type === 'drug_allergy');
  assert.ok(alert, `no drug_allergy alert: ${show(r)}`);
  assert.equal(alert.requires_override, true);
  S.allergyAlertKey = alert.alert_key;
});
await step('safety check: catalogue drugs Warfarin + Aspocid (Firestore ids) -> drug_drug alert', async () => {
  const r = await api('POST', '/v1/prescriptions/check', {
    token: S.doctorToken,
    body: {
      patient_id: S.patientId,
      items: [
        { client_key: 'a', drug_id: 'drug-warfarin-5' },
        { client_key: 'b', drug_id: 'drug-aspirin-81' },
      ],
    },
  });
  assert.equal(r.status, 200, show(r));
  assert.equal(r.body.checks_status, 'complete', show(r));
  assert.ok(r.body.alerts.some((a) => a.type === 'drug_drug'), `no drug_drug alert: ${show(r)}`);
});
await step('safety check: drug-drug interaction (Warfarin + Ibuprofen) flagged', async () => {
  const r = await api('POST', '/v1/prescriptions/check', {
    token: S.doctorToken,
    body: {
      patient_id: S.patientId,
      items: [
        { client_key: 'a', drug_id: 'drug-warfarin-5' },
        { client_key: 'b', drug_id: 'drug-ibuprofen-400' },
      ],
    },
  });
  assert.equal(r.status, 200, show(r));
  assert.ok(r.body.alerts.some((a) => a.type === 'drug_drug'), `no drug_drug alert: ${show(r)}`);
});
const rxBody = (overrides) => ({
  patient_id: S.patientId,
  encounter_id: S.encounterId,
  items: [
    {
      client_key: 'w',
      drug_id: 'drug-warfarin-5',
      dose: '5 mg',
      route: 'oral',
      frequency: 'once_daily',
      duration_days: 30,
      quantity: 30,
      quantity_unit: 'tablet',
      substitution_allowed: false,
    },
    {
      client_key: 'm',
      drug_id: 'drug-amoxil-500',
      dose: '500 mg',
      route: 'oral',
      frequency: 'three_times_daily',
      duration_days: 7,
      quantity: 21,
      quantity_unit: 'capsule',
      substitution_allowed: true,
    },
  ],
  overrides,
  notes_to_pharmacist: 'E2E',
});
await step('prescribe without override reason -> 422 RX_ALERT_OVERRIDE_REQUIRED', async () => {
  const r = await api('POST', '/v1/prescriptions', {
    token: S.doctorToken,
    headers: { 'Idempotency-Key': uuid() },
    body: rxBody([]),
  });
  assert.equal(r.status, 422, show(r));
  assert.equal(r.body.code, 'RX_ALERT_OVERRIDE_REQUIRED');
});
const override = () => [
  {
    alert_key: S.allergyAlertKey,
    reason_code: 'allergy_disputed',
    justification: 'Allergy history reviewed with patient; reaction was unrelated bleeding.',
  },
];
await step('prescribe with override -> 201 signed (EdDSA) e-prescription', async () => {
  const r = await api('POST', '/v1/prescriptions', {
    token: S.doctorToken,
    headers: { 'Idempotency-Key': uuid() },
    body: rxBody(override()),
  });
  assert.equal(r.status, 201, show(r));
  assert.equal(r.body.signature.alg, 'EdDSA');
  assert.ok(r.body.alerts_summary.some((a) => a.overridden));
  S.rx = r.body;
});
await step('new prescription visible to patient immediately', async () => {
  const r = await api('GET', '/v1/patients/me/prescriptions?limit=20', { token: S.patientToken });
  assert.equal(r.status, 200, show(r));
  const mine = r.body.data.find((p) => p.id === S.rx.id);
  assert.ok(mine, 'prescription not in patient list');
  assert.equal(mine.status, 'pending');
});
await step('second prescription (for race test) + third (to cancel)', async () => {
  for (const key of ['rxRace', 'rxCancel']) {
    const r = await api('POST', '/v1/prescriptions', {
      token: S.doctorToken,
      headers: { 'Idempotency-Key': uuid() },
      body: rxBody(override()),
    });
    assert.equal(r.status, 201, show(r));
    S[key] = r.body;
  }
  const c = await api('POST', `/v1/prescriptions/${S.rxCancel.id}/cancel`, {
    token: S.doctorToken,
    body: { reason_code: 'therapy_changed' },
  });
  assert.equal(c.status, 200, show(c));
  assert.equal(c.body.status, 'cancelled');
});

// =============================================================================================
section('3. Pharmacist');
const pickup = async (rxId) => {
  const r = await api('POST', `/v1/patients/me/prescriptions/${rxId}/pickup-tokens`, {
    token: S.patientToken,
    headers: { 'X-Step-Up-Token': S.pickupStepUp },
  });
  assert.equal(r.status, 201, `pickup token ${show(r)}`);
  return r.body.pickup_token;
};
const verify = async (rxId) => {
  const token = await pickup(rxId);
  const r = await api('POST', '/v1/pharmacy/prescriptions/verify', {
    token: S.pharmToken,
    body: { mode: 'pickup_token', pickup_token: token, pharmacy_id: 'fac-cairo-pharm-01' },
  });
  assert.equal(r.status, 200, `verify ${show(r)}`);
  return r.body;
};
await step('login seeded pharmacist', async () => {
  S.pharmToken = await signIn('salma.pharmacist@smarthealth.eg', DEMO_PASSWORD);
});
await step('pharmacist cannot open doctor APIs -> 403', async () => {
  const r = await api('GET', '/v1/doctor/patients', { token: S.pharmToken });
  assert.equal(r.status, 403, show(r));
});
await step('verify via patient pickup token: Ed25519 signature valid', async () => {
  const v = await verify(S.rx.id);
  assert.equal(v.result, 'valid');
  assert.equal(v.checks.signature, 'ok', JSON.stringify(v.checks));
  assert.equal(v.checks.payload_integrity, 'ok', JSON.stringify(v.checks));
  assert.ok(v.patient_for_pharmacy.allergies.length >= 1, 'allergies visible to pharmacist');
  S.verificationId = v.verification_id;
});
await step('forged face_1to1 presence (random id) is rejected', async () => {
  const r = await api('POST', '/v1/pharmacy/prescriptions/verify', {
    token: S.pharmToken,
    body: {
      mode: 'rx_code',
      rx_number: S.rx.rx_number,
      verification_code: S.rx.verification_code_hint.split(':').pop().trim(),
      pharmacy_id: 'fac-cairo-pharm-01',
      presence: { method: 'face_1to1', face_verification_id: uuid() },
    },
  });
  assert.ok([401, 403, 422].includes(r.status), `forged face id accepted: ${show(r)}`);
});
const items = () => Object.fromEntries(S.rx.items.map((i) => [i.quantity_unit, i]));
await step('partial dispense (15 of 30 Warfarin) -> partially_dispensed', async () => {
  const w = items().tablet;
  const r = await api('POST', `/v1/pharmacy/prescriptions/${S.rx.id}/dispensations`, {
    token: S.pharmToken,
    headers: { 'Idempotency-Key': uuid() },
    body: { verification_id: S.verificationId, items: [{ prescription_item_id: w.id, quantity: 15 }], counselling_given: true },
  });
  assert.equal(r.status, 201, show(r));
  assert.equal(r.body.prescription_status, 'partially_dispensed');
});
await step('patient sees partially_dispensed immediately', async () => {
  const r = await api('GET', `/v1/patients/me/prescriptions/${S.rx.id}`, { token: S.patientToken });
  assert.equal(r.status, 200, show(r));
  assert.equal(r.body.status, 'partially_dispensed');
});
await step('dispensing more than remaining -> 409 RX_QUANTITY_EXCEEDED', async () => {
  const w = items().tablet;
  const r = await api('POST', `/v1/pharmacy/prescriptions/${S.rx.id}/dispensations`, {
    token: S.pharmToken,
    headers: { 'Idempotency-Key': uuid() },
    body: { verification_id: S.verificationId, items: [{ prescription_item_id: w.id, quantity: 99 }] },
  });
  assert.equal(r.status, 409, show(r));
  assert.equal(r.body.code, 'RX_QUANTITY_EXCEEDED');
});
await step('complete dispense -> dispensed; idempotent replay returns same result', async () => {
  const it = items();
  const key = uuid();
  const body = {
    verification_id: S.verificationId,
    items: [
      { prescription_item_id: it.tablet.id, quantity: 15 },
      { prescription_item_id: it.capsule.id, quantity: 21 },
    ],
  };
  const r = await api('POST', `/v1/pharmacy/prescriptions/${S.rx.id}/dispensations`, {
    token: S.pharmToken,
    headers: { 'Idempotency-Key': key },
    body,
  });
  assert.equal(r.status, 201, show(r));
  assert.equal(r.body.prescription_status, 'dispensed');
  const replay = await api('POST', `/v1/pharmacy/prescriptions/${S.rx.id}/dispensations`, {
    token: S.pharmToken,
    headers: { 'Idempotency-Key': key },
    body,
  });
  assert.equal(replay.status, 201, show(replay));
  assert.equal(replay.headers.get('idempotency-replayed'), 'true');
});
await step('duplicate dispense -> 409 RX_ALREADY_DISPENSED', async () => {
  const it = items();
  const r = await api('POST', `/v1/pharmacy/prescriptions/${S.rx.id}/dispensations`, {
    token: S.pharmToken,
    headers: { 'Idempotency-Key': uuid() },
    body: { verification_id: S.verificationId, items: [{ prescription_item_id: it.capsule.id, quantity: 1 }] },
  });
  assert.equal(r.status, 409, show(r));
  assert.equal(r.body.code, 'RX_ALREADY_DISPENSED');
});
await step('race: two concurrent full dispenses -> exactly one 201, one 409', async () => {
  const v = await verify(S.rxRace.id);
  const body = {
    verification_id: v.verification_id,
    items: S.rxRace.items.map((i) => ({ prescription_item_id: i.id, quantity: i.quantity_prescribed })),
  };
  const [a, b] = await Promise.all(
    [0, 1].map(() =>
      api('POST', `/v1/pharmacy/prescriptions/${S.rxRace.id}/dispensations`, {
        token: S.pharmToken,
        headers: { 'Idempotency-Key': uuid() },
        body,
      }),
    ),
  );
  const statuses = [a.status, b.status].sort();
  assert.deepEqual(statuses, [201, 409], `${show(a)} | ${show(b)}`);
});
await step('cancelled prescription: verify says cancelled, dispense 409 RX_CANCELLED', async () => {
  const v = await verify(S.rxCancel.id).catch((e) => ({ error: e.message }));
  if (v.error) {
    // Pickup tokens may be refused for cancelled prescriptions — also an acceptable block.
    assert.match(v.error, /pickup token (409|403|422)/, v.error);
    return;
  }
  assert.equal(v.result, 'cancelled');
  const r = await api('POST', `/v1/pharmacy/prescriptions/${S.rxCancel.id}/dispensations`, {
    token: S.pharmToken,
    headers: { 'Idempotency-Key': uuid() },
    body: {
      verification_id: v.verification_id,
      items: [{ prescription_item_id: S.rxCancel.items[0].id, quantity: 1 }],
    },
  });
  assert.equal(r.status, 409, show(r));
  assert.equal(r.body.code, 'RX_CANCELLED');
});

// =============================================================================================
section('4. Paramedic / ER');
await step('login seeded paramedic', async () => {
  S.erToken = await signIn('tarek.paramedic@smarthealth.eg', DEMO_PASSWORD);
});
await step('identify by national ID -> break-glass session', async () => {
  const r = await api('POST', '/v1/emergency/identify/manual', {
    token: S.erToken,
    body: { id_document_type: 'national_id', id_document_number: patient.national_id, reason_code: 'unconscious', incident_ref: `E2E-${stamp}` },
  });
  assert.equal(r.status, 200, show(r));
  assert.equal(r.body.result, 'match', show(r));
  S.erSession = r.body.session.id;
});
await step('profile returns ONLY emergency fields (no encounter notes / Rx / ids)', async () => {
  const r = await api('GET', `/v1/emergency/sessions/${S.erSession}/profile`, { token: S.erToken });
  assert.equal(r.status, 200, show(r));
  const allowed = ['session', 'patient', 'blood_type', 'allergies', 'chronic_conditions', 'current_medications', 'has_shared_contacts', 'generated_at'];
  assert.deepEqual(Object.keys(r.body).sort(), [...allowed].sort());
  assert.deepEqual(Object.keys(r.body.patient).sort(), ['age', 'full_name', 'mrn_last4', 'sex']);
  const raw = JSON.stringify(r.body);
  assert.ok(!raw.includes('PRIVATE-ENCOUNTER-NOTE'), 'encounter notes leaked');
  assert.ok(!raw.includes(S.patientId), 'internal patient id leaked');
  assert.ok(!raw.includes(patient.national_id), 'national id leaked');
  assert.equal(r.body.blood_type.value, 'A+');
  assert.ok(r.body.allergies.length >= 1);
  assert.equal(r.body.has_shared_contacts, true);
});
await step('shared emergency contacts readable', async () => {
  const r = await api('GET', `/v1/emergency/sessions/${S.erSession}/contacts`, { token: S.erToken });
  assert.equal(r.status, 200, show(r));
  assert.ok(r.body.data.length >= 1);
});
await step('unregistered national ID -> no_match with fallbacks (no crash)', async () => {
  const r = await api('POST', '/v1/emergency/identify/manual', {
    token: S.erToken,
    body: { id_document_type: 'national_id', id_document_number: `30001019${rnd(6)}`, reason_code: 'unconscious' },
  });
  assert.equal(r.status, 200, show(r));
  assert.equal(r.body.result, 'no_match');
  assert.ok(Array.isArray(r.body.fallbacks));
});
await step('identify by emergency-card QR -> match', async () => {
  const r = await api('POST', '/v1/emergency/identify/card', {
    token: S.erToken,
    body: { card_qr_payload: S.cardQr, reason_code: 'unable_to_communicate' },
  });
  assert.equal(r.status, 200, show(r));
  assert.equal(r.body.result, 'match');
});
await step('close session -> profile 410', async () => {
  const c = await api('POST', `/v1/emergency/sessions/${S.erSession}/close`, { token: S.erToken });
  assert.equal(c.status, 204, show(c));
  const r = await api('GET', `/v1/emergency/sessions/${S.erSession}/profile`, { token: S.erToken });
  assert.equal(r.status, 410, show(r));
});
await step('patient access-log shows the break-glass access', async () => {
  const r = await api('GET', '/v1/patients/me/access-log', { token: S.patientToken });
  assert.equal(r.status, 200, show(r));
  assert.ok(JSON.stringify(r.body).match(/emergency/i), show(r));
});
await step('paramedic cannot dispense or prescribe -> 403', async () => {
  const r = await api('POST', '/v1/prescriptions/check', {
    token: S.erToken,
    body: { patient_id: S.patientId, items: [{ client_key: 'a', drug_id: 'drug-warfarin-5' }] },
  });
  assert.equal(r.status, 403, show(r));
});

// =============================================================================================
section('5. Admin');
await step('login seeded admin', async () => {
  S.adminToken = await signIn('admin@smarthealth.eg', DEMO_PASSWORD);
});
await step('users list finds the new patient', async () => {
  const r = await api('GET', `/v1/admin/users?limit=20&query=${encodeURIComponent(patient.email)}`, { token: S.adminToken });
  assert.equal(r.status, 200, show(r));
  assert.ok(r.body.data.some((u) => u.id === S.patientId), show(r));
});
await step('new doctor: pending -> 403 -> admin verifies -> 200 -> admin revokes -> 403', async () => {
  const reg = await api('POST', '/v1/auth/register', { body: newDoctor });
  assert.equal(reg.status, 201, show(reg));
  let tok = await signIn(newDoctor.email, newDoctor.password);
  const me = await api('GET', '/v1/me', { token: tok });
  assert.equal(me.status, 200, show(me));
  S.newDoctorId = me.body.id;
  const blocked = await api('GET', '/v1/doctor/patients', { token: tok });
  assert.equal(blocked.status, 403, show(blocked));
  assert.equal(blocked.body.code, 'LICENSE_NOT_VALID');
  const ok = await api('PATCH', `/v1/admin/practitioners/${S.newDoctorId}/license`, {
    token: S.adminToken,
    body: { license_status: 'verified', reason: 'E2E licence check', license_expires_at: '2030-12-31' },
  });
  assert.equal(ok.status, 200, show(ok));
  tok = await signIn(newDoctor.email, newDoctor.password);
  const open = await api('GET', '/v1/doctor/patients', { token: tok });
  assert.equal(open.status, 200, show(open));
  const rev = await api('PATCH', `/v1/admin/practitioners/${S.newDoctorId}/license`, {
    token: S.adminToken,
    body: { license_status: 'revoked', reason: 'E2E revoke check' },
  });
  assert.equal(rev.status, 200, show(rev));
  const after = await api('GET', '/v1/doctor/patients', { token: tok });
  assert.equal(after.status, 403, show(after));
  assert.equal(after.body.code, 'LICENSE_NOT_VALID');
});
await step('suspend the test doctor account -> its token is refused', async () => {
  const tok = await signIn(newDoctor.email, newDoctor.password);
  const s = await api('PATCH', `/v1/admin/users/${S.newDoctorId}/status`, {
    token: S.adminToken,
    body: { status: 'suspended', reason: 'E2E cleanup' },
  });
  assert.equal(s.status, 200, show(s));
  const r = await api('GET', '/v1/me', { token: tok });
  assert.ok([401, 403].includes(r.status), show(r));
});
await step('audit log recorded every flow action', async () => {
  const needed = [
    'PATIENT_RECORD_READ', 'SHARE_CODE_REDEEMED', 'RX_ISSUED', 'RX_CANCELLED', 'RX_VERIFIED',
    'RX_DISPENSED', 'EMERGENCY_SESSION_OPENED', 'EMERGENCY_PROFILE_READ', 'ASSISTANT_RED_FLAG',
    'LICENSE_STATUS_UPDATED', 'ADMIN_USER_STATUS_CHANGED',
  ];
  const missing = [];
  for (const action of needed) {
    const r = await api('GET', `/v1/admin/audit-events?limit=20&action=${action}`, { token: S.adminToken });
    assert.equal(r.status, 200, show(r));
    if (!r.body.data.some((e) => e.action === action)) missing.push(action);
  }
  assert.deepEqual(missing, []);
});
await step('audit hash chain integrity ok', async () => {
  const r = await api('GET', '/v1/admin/audit-integrity', { token: S.adminToken });
  assert.equal(r.status, 200, show(r));
  assert.equal(r.body.status, 'ok', show(r));
});
await step('AI telemetry + security flags + metrics readable', async () => {
  const ai = await api('GET', '/v1/admin/ai-metrics', { token: S.adminToken });
  assert.equal(ai.status, 200, show(ai));
  assert.ok(ai.body.total_requests_today >= 1, show(ai));
  const sf = await api('GET', '/v1/admin/security-flags', { token: S.adminToken });
  assert.equal(sf.status, 200, show(sf));
  const m = await api('GET', '/v1/admin/metrics', { token: S.adminToken });
  assert.equal(m.status, 200, show(m));
});
await step('patient logout -> old token rejected; re-login works', async () => {
  const out = await api('POST', '/v1/auth/logout', { token: S.patientToken });
  assert.equal(out.status, 204, show(out));
  const old = await api('GET', '/v1/me', { token: S.patientToken });
  assert.equal(old.status, 401, show(old));
  const fresh = await signIn(patient.email, patient.password);
  const me = await api('GET', '/v1/me', { token: fresh });
  assert.equal(me.status, 200, show(me));
});

// =============================================================================================
const failed = results.filter(([s]) => s === 'FAIL');
console.log(`\n${results.length - failed.length}/${results.length} passed`);
for (const [, n] of failed) console.log(`  FAIL ${n}`);
process.exit(failed.length ? 1 : 0);
