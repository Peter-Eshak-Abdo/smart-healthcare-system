#!/usr/bin/env node
/**
 * API-level auth E2E against backend-api running on the Firebase emulators.
 *
 *   npx firebase-tools emulators:start --only auth,firestore --project demo-smarthealth
 *   npm run dev:emulator -w backend-api -- --seed
 *   node e2e/auth-api.e2e.mjs
 */
import assert from 'node:assert/strict';
import process from 'node:process';

const API = process.env.E2E_API_BASE_URL ?? 'http://127.0.0.1:4000';
const AUTH_EMU = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'SmartHealth@2026!';

const rnd = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
const stamp = `${Date.now()}`;

async function api(method, path, { token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Client': 'web/1.0.0',
      'Accept-Language': 'ar',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function signIn(email, password) {
  const res = await fetch(
    `http://${AUTH_EMU}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  const json = await res.json();
  assert.equal(res.status, 200, `sign-in failed for ${email}: ${JSON.stringify(json)}`);
  return json.idToken;
}

function claimsOf(idToken) {
  return JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8'));
}

const results = [];
async function step(name, fn) {
  try {
    await fn();
    results.push(['PASS', name]);
    console.log(`PASS  ${name}`);
  } catch (err) {
    results.push(['FAIL', name]);
    console.error(`FAIL  ${name}\n      ${err.message}`);
  }
}

const patient = {
  role: 'patient',
  email: `e2e.patient.${stamp}@example.test`,
  phone: `010${rnd(8)}`,
  password: 'Patient#2026x',
  confirm_password: 'Patient#2026x',
  full_name: 'مريض اختبار آلي',
  national_id: `2990101${'12'}${rnd(4)}${rnd(1)}`.slice(0, 14),
  date_of_birth: '1999-01-01',
  sex: 'female',
  blood_type: 'A+',
  preferred_locale: 'ar',
  accept_terms: true,
};
const doctor = {
  role: 'doctor',
  email: `e2e.doctor.${stamp}@example.test`,
  phone: `011${rnd(8)}`,
  password: 'Doctor#2026x',
  confirm_password: 'Doctor#2026x',
  full_name: 'د. اختبار آلي',
  date_of_birth: '1988-05-12',
  sex: 'male',
  license_number: `EG-MED-${rnd(5)}`,
  specialty_code: 'cardiology',
  preferred_locale: 'ar',
  accept_terms: true,
};

let patientToken = '';
let doctorUid = '';

await step('GET /health is 200', async () => {
  const r = await fetch(`${API}/health`);
  assert.equal(r.status, 200);
});

await step('patient self-registration -> 201 active + MRN', async () => {
  const r = await api('POST', '/v1/auth/register', { body: patient });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.status, 'active');
  assert.match(r.body.mrn, /^SH-[0-9A-HJKMNP-TV-Z]{8}$/);
});

await step('first ID token already carries role=patient claim', async () => {
  patientToken = await signIn(patient.email, patient.password);
  const c = claimsOf(patientToken);
  assert.equal(c.role, 'patient');
  assert.equal(c.session_epoch, 0);
});

await step('GET /v1/me as new patient -> 200, onboarded, phone E.164', async () => {
  const r = await api('GET', '/v1/me', { token: patientToken });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.role, 'patient');
  assert.equal(r.body.patient.onboarded, true);
  assert.match(r.body.phone, /^\+20\d{10}$/);
});

await step('duplicate email -> 409 email_already_registered', async () => {
  const r = await api('POST', '/v1/auth/register', {
    body: { ...patient, phone: `012${rnd(8)}`, national_id: `2990101${'12'}${rnd(5)}` },
  });
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.equal(r.body.detail, 'email_already_registered');
});

await step('admin self-registration is rejected (422)', async () => {
  const r = await api('POST', '/v1/auth/register', {
    body: { ...doctor, role: 'admin', email: `e2e.admin.${stamp}@example.test` },
  });
  assert.equal(r.status, 422, JSON.stringify(r.body));
});

await step('logout -> 204, then old token rejected', async () => {
  const r = await api('POST', '/v1/auth/logout', { token: patientToken });
  assert.equal(r.status, 204, JSON.stringify(r.body));
  const again = await api('GET', '/v1/me', { token: patientToken });
  assert.equal(again.status, 401);
});

await step('re-login after logout works (no permanent session lock-out)', async () => {
  const fresh = await signIn(patient.email, patient.password);
  assert.equal(claimsOf(fresh).session_epoch, 1);
  const r = await api('GET', '/v1/me', { token: fresh });
  assert.equal(r.status, 200, JSON.stringify(r.body));
});

await step('doctor self-registration -> 201 licence pending', async () => {
  const r = await api('POST', '/v1/auth/register', { body: doctor });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.license_status, process.env.DEV_AUTO_VERIFY_STAFF === 'true' ? 'verified' : 'pending');
  doctorUid = r.body.user_id;
});

await step('pending doctor: GET /me 200 (status screen), clinical route 403 LICENSE_NOT_VALID', async () => {
  const token = await signIn(doctor.email, doctor.password);
  const me = await api('GET', '/v1/me', { token });
  assert.equal(me.status, 200, JSON.stringify(me.body));
  assert.equal(me.body.practitioner.license_status, 'pending');
  const clinical = await api('GET', '/v1/doctor/patients', { token });
  assert.equal(clinical.status, 403, JSON.stringify(clinical.body));
  assert.equal(clinical.body.code, 'LICENSE_NOT_VALID');
});

await step('seeded admin verifies the licence via PATCH /admin/practitioners/:id/license', async () => {
  const adminToken = await signIn('admin@smarthealth.eg', DEMO_PASSWORD);
  const list = await api('GET', '/v1/admin/users?limit=100', { token: adminToken });
  assert.equal(list.status, 200, JSON.stringify(list.body));
  assert.ok(list.body.data.some((u) => u.id === doctorUid), 'doctor listed for admin');
  const r = await api('PATCH', `/v1/admin/practitioners/${doctorUid}/license`, {
    token: adminToken,
    body: { license_status: 'verified', reason: 'e2e licence check' },
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
});

await step('verified doctor can open the doctor API', async () => {
  const token = await signIn(doctor.email, doctor.password);
  const me = await api('GET', '/v1/me', { token });
  assert.equal(me.body.practitioner.license_status, 'verified');
  const clinical = await api('GET', '/v1/doctor/patients', { token });
  assert.notEqual(clinical.status, 403, JSON.stringify(clinical.body));
  assert.ok(clinical.status < 500, JSON.stringify(clinical.body));
});

for (const [email, role] of [
  ['mona.patient@smarthealth.eg', 'patient'],
  ['karim.doctor@smarthealth.eg', 'doctor'],
  ['salma.pharmacist@smarthealth.eg', 'pharmacist'],
  ['tarek.paramedic@smarthealth.eg', 'paramedic'],
  ['admin@smarthealth.eg', 'admin'],
]) {
  await step(`seeded ${role} (${email}) signs in and GET /me -> 200`, async () => {
    const token = await signIn(email, DEMO_PASSWORD);
    const r = await api('GET', '/v1/me', { token });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.role, role);
  });
}

const failed = results.filter(([s]) => s === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
