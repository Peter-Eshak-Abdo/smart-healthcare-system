#!/usr/bin/env node
/* global console, fetch, Buffer */
/* eslint-disable no-console -- CLI script: progress output is its purpose */
/**
 * Builds a realistic, fully connected medical history for the demo patient through the REAL API
 * (same calls the apps make), so prescriptions are signed, fields encrypted and every step audited.
 *
 *   npm run seed:firebase -w backend-api          # accounts + drug catalogue (once)
 *   node backend-api/scripts/demo-journey.mjs      # this script (safe to re-run)
 *
 * Env:
 *   DEMO_API_BASE_URL      backend to drive (default http://127.0.0.1:4000). Run it against the SAME
 *                          backend the apps use, so data is encrypted with that server's KEK.
 *   FIREBASE_WEB_API_KEY   Firebase web API key (default: NEXT_PUBLIC_FIREBASE_API_KEY in web-admin/.env.local)
 *   SEED_DEMO_PASSWORD     demo accounts' password (default SmartHealth@2026!)
 *   DEMO_FORCE=1           add another clinical visit even if the patient already has prescriptions
 *
 * Story (patient: منى محمد حسن, 30y, penicillin allergy, demo national ID 29605121234567):
 *   - patient: consents, two emergency contacts, a food allergy, shares her record with Dr. Karim
 *   - doctors: clinic hours, if they have none, so that patients can book
 *   - doctor: chronic-care visit (hypertension + type 2 diabetes) -> 3-drug prescription
 *             acute visit (sore throat) -> Augmentin is BLOCKED by her penicillin allergy, so
 *             Zithromax + Panadol are prescribed instead; a Brufen prescription is cancelled
 *   - pharmacist: chronic prescription partially dispensed (Lipitor out of stock), acute one fully
 *   - paramedic: break-glass emergency lookup by national ID (shows up in her access log)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const API = (process.env.DEMO_API_BASE_URL ?? 'http://127.0.0.1:4000').replace(/\/+$/, '');
const PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'SmartHealth@2026!';
const FORCE = process.env.DEMO_FORCE === '1';
const NATIONAL_ID = '29605121234567';

function apiKey() {
  if (process.env.FIREBASE_WEB_API_KEY) return process.env.FIREBASE_WEB_API_KEY.trim().replace(/[,;]+$/, '');
  const f = path.resolve(HERE, '../../web-admin/.env.local');
  const m = fs.existsSync(f) && fs.readFileSync(f, 'utf8').match(/^NEXT_PUBLIC_FIREBASE_API_KEY=(.*)$/m);
  if (!m) throw new Error('Set FIREBASE_WEB_API_KEY');
  return m[1].trim().replace(/[,;]+$/, '').replace(/^["']|["']$/g, '');
}
const EMU = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '';
const KEY = EMU ? 'fake-api-key' : apiKey();
const IDT = EMU
  ? `http://${EMU}/identitytoolkit.googleapis.com/v1`
  : 'https://identitytoolkit.googleapis.com/v1';

const log = (icon, msg) => console.log(`${icon}  ${msg}`);
const uuid = () => crypto.randomUUID();

async function signIn(email) {
  const r = await fetch(`${IDT}/accounts:signInWithPassword?key=${KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }),
  });
  const j = await r.json();
  if (!j.idToken) throw new Error(`sign-in failed for ${email}: ${j.error?.message}`);
  return j.idToken;
}

async function api(token, method, p, body, headers = {}) {
  const r = await fetch(API + p, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-Client': 'web/1.0.0',
      'Accept-Language': 'ar',
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await r.text();
  const json = text ? JSON.parse(text) : null;
  if (r.status >= 400) {
    const e = new Error(`${method} ${p} -> ${r.status} ${json?.code ?? ''} ${json?.detail ?? ''}`);
    e.status = r.status;
    e.body = json;
    throw e;
  }
  return json;
}

// ---- patient step-up (same protocol as the apps) --------------------------------------------
async function stepUp(token, purpose) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const deviceId = uuid();
  await api(token, 'POST', '/v1/auth/devices', {
    device_id: deviceId,
    platform: 'web',
    model: 'demo-journey-script',
    public_key_spki_b64: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    key_algorithm: 'ES256',
    biometric_bound: false,
  });
  const ch = await api(token, 'POST', '/v1/auth/step-up/challenge', { device_id: deviceId, purpose });
  const msg = Buffer.concat([
    Buffer.from('SH-STEPUP-v1'), Buffer.from([0]),
    Buffer.from(ch.nonce_b64, 'base64'), Buffer.from([0]),
    Buffer.from(purpose), Buffer.from([0]), Buffer.from(deviceId),
  ]);
  const signature_b64 = crypto.sign('sha256', msg, privateKey).toString('base64');
  const v = await api(token, 'POST', '/v1/auth/step-up/verify', { challenge_id: ch.challenge_id, device_id: deviceId, signature_b64 });
  return v.step_up_token;
}

// ---- 1. patient ------------------------------------------------------------------------------
console.log(`\nSmartHealth demo journey -> ${API}\n`);
let patientToken = await signIn('mona.patient@smarthealth.eg');
const me = await api(patientToken, 'GET', '/v1/me');
const patientId = me.id;
const mrn = me.patient?.mrn;
log('👤', `patient ${me.full_name} · MRN ${mrn}`);

for (const type of ['ai_assistant', 'emergency_contacts_share', 'biometric_face']) {
  await api(patientToken, 'POST', '/v1/patients/me/consents', { type, version: '1.0', granted: type !== 'biometric_face' });
}
log('✅', 'consents: AI assistant ✓, share contacts with emergency teams ✓');

// Two months of measurements at home, so that the trend lines have something to show.
if ((await api(patientToken, 'GET', '/v1/patients/me/vitals?days=90')).data.length === 0) {
  const ago = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
  const rows = [
    ...[[56, 148, 94], [42, 144, 92], [28, 139, 88], [14, 135, 86], [3, 131, 84]].map(([d, value, value2]) => ({ kind: 'bp', value, value2, at: ago(d) })),
    ...[[54, 168], [40, 152], [26, 141], [12, 133], [2, 127]].map(([d, value]) => ({ kind: 'sugar', value, sugar_time: 'fasting', at: ago(d) })),
    ...[[50, 84.5], [25, 83.2], [4, 82.1]].map(([d, value]) => ({ kind: 'weight', value, at: ago(d) })),
  ];
  for (const row of rows) await api(patientToken, 'POST', '/v1/patients/me/vitals', row);
  log('🩸', `measurements at home: ${rows.length}`);
}

const contacts = (await api(patientToken, 'GET', '/v1/patients/me/emergency-contacts')).data;
const wanted = [
  { full_name: 'أحمد علي حسن', relationship: 'spouse', phone: '+201001112233', priority: 1, share_with_emergency: true },
  { full_name: 'سارة محمد حسن', relationship: 'sibling', phone: '+201224445566', priority: 2, share_with_emergency: true },
];
for (const c of wanted) {
  if (contacts.some((x) => x.full_name === c.full_name)) continue;
  await api(patientToken, 'POST', '/v1/patients/me/emergency-contacts', c);
}
log('📇', 'emergency contacts: husband + sister');

const crit = await api(patientToken, 'GET', '/v1/patients/me/critical-info');
if (!crit.allergies.some((a) => (a.free_text ?? '').includes('فول سوداني'))) {
  await api(patientToken, 'POST', '/v1/patients/me/allergies', {
    allergen_type: 'food',
    allergen_code: null,
    free_text: 'فول سوداني',
    severity: 'moderate',
    reaction: 'طفح جلدي وهرش',
  });
}
log('⚠️', 'allergies: penicillin class (clinician-confirmed) + peanuts (patient-reported)');

// ---- 2. share record with the doctor ----------------------------------------------------------
let doctorToken = await signIn('karim.doctor@smarthealth.eg');
const myPatients = (await api(doctorToken, 'GET', '/v1/doctor/patients?limit=100')).data;
if (!myPatients.some((p) => p.patient_id === patientId)) {
  const stepUpToken = await stepUp(patientToken, 'pickup_token');
  const share = await api(patientToken, 'POST', '/v1/patients/me/share-codes', { grant_duration_days: 90, scope: 'read_write' }, { 'X-Step-Up-Token': stepUpToken });
  await api(doctorToken, 'POST', '/v1/doctor/access/redeem', { patient_mrn: mrn, code: share.code });
  log('🔗', `record shared with Dr. Karim for 90 days (code ${share.code})`);
} else {
  log('🔗', 'Dr. Karim already has access');
}

// ---- 2b. clinic hours, without which nobody can book ------------------------------------------
for (const [name, fee_egp] of [['karim.doctor', 300], ['nadia.cardio', 450], ['sherif.peds', 250], ['heba.neuro', 400], ['youssef.ortho', 350]]) {
  try {
    const token = await signIn(`${name}@smarthealth.eg`);
    const { schedule, facilities } = await api(token, 'GET', '/v1/doctor/schedule');
    if (schedule || !facilities?.length) continue;
    await api(token, 'PUT', '/v1/doctor/schedule', {
      facility_id: facilities[0].id,
      accepting_bookings: true,
      fee_egp,
      slot_minutes: 20,
      weekly: [...[0, 1, 2, 3, 4].map((weekday) => ({ weekday, start: '17:00', end: '21:00' })), { weekday: 6, start: '10:00', end: '14:00' }],
      closed_dates: [],
    });
    log('🕐', `clinic hours for ${name}`);
  } catch (e) {
    log('🕐', `no clinic hours for ${name}: ${e.message}`);
  }
}

// ---- 3. clinical visits & prescriptions ------------------------------------------------------
const existingRx = (await api(patientToken, 'GET', '/v1/patients/me/prescriptions?limit=50')).data;
if (existingRx.length > 0 && !FORCE) {
  log('⏭️', `patient already has ${existingRx.length} prescription(s) — skipping visits (DEMO_FORCE=1 to add more)`);
}

doctorToken = await signIn('karim.doctor@smarthealth.eg'); // fresh auth_time for prescribing
async function visit(complaint, diagnoses) {
    const enc = await api(doctorToken, 'POST', `/v1/doctor/patients/${patientId}/encounters`, {
      encounter_type: 'outpatient',
      facility_id: 'fac-cairo-clinic-01',
      chief_complaint: complaint,
    });
    for (const d of diagnoses) {
      await api(doctorToken, 'POST', `/v1/doctor/encounters/${enc.id}/diagnoses`, d);
    }
    return enc.id;
  }

  async function prescribe(encounterId, items, note) {
    const check = await api(doctorToken, 'POST', '/v1/prescriptions/check', {
      patient_id: patientId,
      items: items.map((i) => ({ client_key: i.client_key, drug_id: i.drug_id })),
    });
    const overrides = check.alerts
      .filter((a) => a.requires_override)
      .map((a) => ({
        alert_key: a.alert_key,
        reason_code: 'monitored_setting',
        justification: 'Reviewed with the patient; benefit outweighs the risk, will monitor at follow-up.',
      }));
    return api(
      doctorToken,
      'POST',
      '/v1/prescriptions',
      { patient_id: patientId, encounter_id: encounterId, items, overrides, ...(note ? { notes_to_pharmacist: note } : {}) },
      { 'Idempotency-Key': uuid() },
    );
  }

  const item = (client_key, drug_id, dose, frequency, duration_days, quantity, quantity_unit, instructions) => ({
    client_key, drug_id, dose, route: 'oral', frequency, duration_days, quantity, quantity_unit, instructions, substitution_allowed: true,
  });

if (existingRx.length === 0 || FORCE) {
  // Visit 1 — chronic care
  const enc1 = await visit('متابعة الضغط والسكر — قياس الضغط 150/95 والسكر الصائم 168', [
    { icd10_code: 'I10', is_primary: true, add_to_problem_list: true, is_chronic: true, clinical_notes: 'Essential hypertension, poorly controlled.' },
    { icd10_code: 'E11.9', is_primary: false, add_to_problem_list: true, is_chronic: true, clinical_notes: 'Type 2 diabetes, HbA1c 8.1%.' },
  ]);
  const rxChronic = await prescribe(enc1, [
    item('glucophage', 'drug-metformin-1000', '1000 mg', 'twice_daily', 30, 60, 'tablet', 'بعد الأكل'),
    item('concor', 'drug-bisoprolol-5', '5 mg', 'once_daily', 30, 30, 'tablet', 'الصبح'),
    item('lipitor', 'drug-atorvastatin-20', '20 mg', 'at_bedtime', 30, 30, 'tablet', 'قبل النوم'),
  ], 'علاج مزمن — صرف شهري');
  log('🩺', `visit 1 (hypertension + diabetes) -> ${rxChronic.rx_number}: Glucophage, Concor, Lipitor`);

  // Visit 2 — acute infection; the allergy check blocks Augmentin
  const enc2 = await visit('التهاب حلق وسخونية 38.5 من يومين', [
    { icd10_code: 'J06.9', is_primary: true, add_to_problem_list: false, is_chronic: false, clinical_notes: 'Acute URTI.' },
  ]);
  const blocked = await api(doctorToken, 'POST', '/v1/prescriptions/check', {
    patient_id: patientId,
    items: [{ client_key: 'aug', drug_id: 'drug-amox-clav-1000' }],
  });
  const allergyAlert = blocked.alerts.find((a) => a.type === 'drug_allergy');
  log('⛔', `Augmentin checked -> ${allergyAlert ? `${allergyAlert.severity} allergy alert (${allergyAlert.alert_key})` : 'no alert'} — switched to Zithromax`);
  const rxAcute = await prescribe(enc2, [
    item('zithromax', 'drug-azithromycin-500', '500 mg', 'once_daily', 3, 3, 'tablet', 'قبل الأكل بساعة'),
    item('panadol', 'drug-paracetamol-500', '500 mg', 'as_needed', 5, 20, 'tablet', 'عند اللزوم، بحد أقصى 4 مرات في اليوم'),
  ], 'مريضة عندها حساسية بنسلين');
  log('🩺', `visit 2 (sore throat) -> ${rxAcute.rx_number}: Zithromax, Panadol`);

}


// ---- 3b. a cancelled prescription (resumable) -------------------------------------------------
{
  const rxList = (await api(patientToken, 'GET', '/v1/patients/me/prescriptions?limit=50')).data;
  if (!rxList.some((r) => r.status === 'cancelled')) {
    // An older visit may be past its 24-hour edit window, so this always gets its own.
    const encId = await visit('إعادة كشف بعد التهاب الحلق', [
      { icd10_code: 'J06.9', is_primary: true, add_to_problem_list: false, is_chronic: false, clinical_notes: 'Follow-up.' },
    ]);
    const rxCancelled = await prescribe(encId, [item('brufen', 'drug-ibuprofen-400', '400 mg', 'three_times_daily', 5, 15, 'tablet', 'بعد الأكل')], null);
    await api(doctorToken, 'POST', `/v1/prescriptions/${rxCancelled.id}/cancel`, { reason_code: 'therapy_changed' });
    log('✖️', `${rxCancelled.rx_number} (Brufen) cancelled — therapy changed`);
  }
}

// ---- 4. pharmacy (resumable: dispenses what is still pending, but nothing she is allergic to) ----
{
  const pharmToken = await signIn('salma.pharmacist@smarthealth.eg');
  const pending = (await api(patientToken, 'GET', '/v1/patients/me/prescriptions?limit=50')).data.filter((r) => r.status === 'pending');
  if (pending.length > 0) {
    const pickupStepUp = await stepUp(patientToken, 'pickup_token');
    for (const rx of pending) {
      const t = await api(patientToken, 'POST', `/v1/patients/me/prescriptions/${rx.id}/pickup-tokens`, undefined, { 'X-Step-Up-Token': pickupStepUp });
      const v = await api(pharmToken, 'POST', '/v1/pharmacy/prescriptions/verify', { mode: 'pickup_token', pickup_token: t.pickup_token, pharmacy_id: 'fac-cairo-pharm-01' });
      const items = v.prescription.items.filter((i) => i.status !== 'cancelled' && i.quantity_remaining > 0);
      if (items.some((i) => /Augmentin|Amox/i.test(JSON.stringify(i.drug)))) {
        log('⛔', `${rx.rx_number} left alone: it holds a penicillin, and she is allergic`);
        continue;
      }
      const hasStatin = items.some((i) => /Lipitor|Atorvastatin/i.test(JSON.stringify(i.drug)));
      const toDispense = hasStatin ? items.filter((i) => !/Lipitor|Atorvastatin/i.test(JSON.stringify(i.drug))) : items;
      await api(pharmToken, 'POST', `/v1/pharmacy/prescriptions/${rx.id}/dispensations`, {
        verification_id: v.verification_id,
        items: toDispense.map((i) => ({ prescription_item_id: i.id, quantity: i.quantity_remaining, batch_number: 'EG-24B117', expiry_date: '2027-08-31' })),
        counselling_given: true,
        ...(hasStatin ? { notes: 'Lipitor غير متوفر حالياً — المريضة هترجع تصرفه' } : {}),
      }, { 'Idempotency-Key': uuid() });
      log('💊', `${rx.rx_number} ${hasStatin ? 'partially dispensed (Lipitor out of stock)' : 'fully dispensed'}`);
    }
  }
}

// ---- 5. emergency (break-glass) ---------------------------------------------------------------
try {
  const erToken = await signIn('tarek.paramedic@smarthealth.eg');
  const idf = await api(erToken, 'POST', '/v1/emergency/identify/manual', {
    id_document_type: 'national_id',
    id_document_number: NATIONAL_ID,
    reason_code: 'altered_mental_status',
    incident_ref: `DEMO-${new Date().toISOString().slice(0, 10)}`,
  });
  if (idf.result === 'match') {
    await api(erToken, 'GET', `/v1/emergency/sessions/${idf.session.id}/profile`);
    await api(erToken, 'POST', `/v1/emergency/sessions/${idf.session.id}/close`);
    log('🚑', 'paramedic break-glass lookup by national ID (logged + patient notified)');
  } else {
    log('🚑', `emergency lookup: ${idf.result} (national ID index not found on this server)`);
  }
} catch (e) {
  log('🚑', `emergency lookup skipped: ${e.message}`);
}

// ---- summary ---------------------------------------------------------------------------------
patientToken = await signIn('mona.patient@smarthealth.eg');
const sum = await api(patientToken, 'GET', '/v1/patients/me/critical-info');
const rxs = (await api(patientToken, 'GET', '/v1/patients/me/prescriptions?limit=50')).data;
const hist = (await api(patientToken, 'GET', '/v1/patients/me/medical-history?type=all')).data;
const grants = (await api(patientToken, 'GET', '/v1/patients/me/access-grants')).data;
console.log('\nWhat the patient now sees:');
console.log(`  blood type ${sum.blood_type.value} · ${sum.allergies.length} allergies · ${sum.chronic_conditions.length} chronic conditions · ${sum.current_medications.length} current medications`);
console.log(`  ${rxs.length} prescriptions: ${rxs.map((r) => `${r.rx_number} ${r.status}`).join(', ')}`);
console.log(`  ${hist.length} visits in history · ${grants.length} doctor(s) with access`);
console.log('\nSign in as mona.patient@smarthealth.eg / the demo password to explore.\n');
