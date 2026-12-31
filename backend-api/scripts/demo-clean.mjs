#!/usr/bin/env node
/* global console, fetch, Buffer */
/* eslint-disable no-console -- CLI script: progress output is its purpose */
/**
 * Puts the records of the five demo patients back to what docs/DEMO-ACCOUNTS.md says, after tests or a rehearsal.
 *
 *   npm run demo:clean -w backend-api              # only lists what it would change
 *   npm run demo:clean -w backend-api -- --apply
 *
 * It works through the real API as the patient and as a doctor with access, so every step obeys the rules and is audited:
 *   - allergies that do not belong to the patient are withdrawn (by the patient, or by a doctor if one confirmed them)
 *   - a diagnosis that is there twice stays once, the oldest
 *   - test prescriptions (one Panadol, nothing else) that nobody collected are cancelled
 * A dispensed prescription stays: it is signed and part of the history. Its medicine leaves "current medicines" on the
 * last day of the course.
 *
 * Env: DEMO_API_BASE_URL, FIREBASE_WEB_API_KEY, SEED_DEMO_PASSWORD as in demo-journey.mjs. About 300 database reads.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const API = (process.env.DEMO_API_BASE_URL ?? 'http://127.0.0.1:4000').replace(/\/+$/, '');
const PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'SmartHealth@2026!';
const APPLY = process.argv.includes('--apply');

/** Allergies that belong to each patient: codes, or words of a free text. */
const ALLERGIES = {
  mona: ['CLS-PENICILLINS', 'فول سوداني'],
  ahmed: ['CLS-NSAIDS'],
  fatma: [],
  omar: ['ING-IBUPROFEN'],
  mariam: [],
};

function apiKey() {
  if (process.env.FIREBASE_WEB_API_KEY) return process.env.FIREBASE_WEB_API_KEY.trim();
  const f = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web-admin/.env.local');
  const m = fs.existsSync(f) && fs.readFileSync(f, 'utf8').match(/^NEXT_PUBLIC_FIREBASE_API_KEY=(.*)$/m);
  if (!m) throw new Error('Set FIREBASE_WEB_API_KEY');
  return m[1].trim().replace(/[,;]+$/, '').replace(/^["']|["']$/g, '');
}
const EMU = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const KEY = EMU ? 'fake-api-key' : apiKey();
const IDT = EMU ? `http://${EMU}/identitytoolkit.googleapis.com/v1` : 'https://identitytoolkit.googleapis.com/v1';

async function as(name) {
  const r = await fetch(`${IDT}/accounts:signInWithPassword?key=${KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${name}@smarthealth.eg`, password: PASSWORD, returnSecureToken: true }),
  });
  const { idToken, error } = await r.json();
  if (!idToken) throw new Error(`${name}: ${error?.message}`);
  return async (method, p, body, headers = {}) => {
    const res = await fetch(API + p, {
      method,
      headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json', 'X-Client': 'web/1.0.0', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${p} -> ${res.status} ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : null;
  };
}

/** The patient's own confirmation, as the apps do it. */
async function stepUp(patient, purpose) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const device_id = crypto.randomUUID();
  await patient('POST', '/v1/auth/devices', {
    device_id, platform: 'web', model: 'demo-clean-script', key_algorithm: 'ES256', biometric_bound: false,
    public_key_spki_b64: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
  });
  const { challenge_id, nonce_b64 } = await patient('POST', '/v1/auth/step-up/challenge', { device_id, purpose });
  const zero = Buffer.from([0]);
  const message = Buffer.concat([
    Buffer.from('SH-STEPUP-v1'), zero, Buffer.from(nonce_b64, 'base64'), zero, Buffer.from(purpose), zero, Buffer.from(device_id),
  ]);
  const signature_b64 = crypto.sign('sha256', message, privateKey).toString('base64');
  return (await patient('POST', '/v1/auth/step-up/verify', { challenge_id, device_id, signature_b64 })).step_up_token;
}

const doctor = await as('karim.doctor');
const myPatients = (await doctor('GET', '/v1/doctor/patients?limit=100')).data;
console.log(`${API}: ${APPLY ? 'cleaning' : 'only looking, nothing is changed (add --apply)'}\n`);

for (const [name, own] of Object.entries(ALLERGIES)) {
  const patient = await as(`${name}.patient`);
  const me = await patient('GET', '/v1/me');
  const info = await patient('GET', '/v1/patients/me/critical-info');
  /** [what, who has to do it, how] */
  const steps = [];

  const seen = new Set();
  for (const a of info.allergies) {
    const code = a.allergen?.code ?? '';
    const words = a.free_text ?? '';
    const belongs = own.find((o) => o === code || words.includes(o));
    if (belongs && !seen.has(belongs)) {
      seen.add(belongs);
      continue;
    }
    const label = `allergy ${code || words} (${a.source})`;
    steps.push(
      a.source === 'clinician_confirmed'
        ? [label, 'doctor', () => doctor('PATCH', `/v1/doctor/patients/${me.id}/allergies/${a.id}`, { verification: 'refuted' })]
        : [label, 'patient', () => patient('DELETE', `/v1/patients/me/allergies/${a.id}`)],
    );
  }

  const known = new Set();
  for (const c of [...info.chronic_conditions].sort((x, y) => String(x.recorded_at ?? '').localeCompare(String(y.recorded_at ?? '')))) {
    if (known.has(c.icd10_code)) {
      steps.push([`diagnosis ${c.icd10_code}, there twice`, 'doctor', () =>
        doctor('PATCH', `/v1/doctor/patients/${me.id}/conditions/${c.id}`, { status: 'inactive' })]);
    }
    known.add(c.icd10_code);
  }

  for (const rx of (await patient('GET', '/v1/patients/me/prescriptions?limit=50')).data) {
    if (rx.status !== 'pending' || rx.item_count !== 1) continue;
    const { items } = await patient('GET', `/v1/patients/me/prescriptions/${rx.id}`);
    if (!/Panadol/i.test(JSON.stringify(items))) continue;
    steps.push([`${rx.rx_number}, never collected`, 'prescriber', () =>
      doctor('POST', `/v1/prescriptions/${rx.id}/cancel`, { reason_code: 'therapy_changed' })]);
  }

  const missing = own.filter((o) => !seen.has(o));
  console.log(`${me.full_name}: ${steps.length ? '' : 'clean'}${missing.length ? `  MISSING ${missing.join(', ')}` : ''}`);
  if (!APPLY || steps.length === 0) {
    for (const [what, who] of steps) console.log(`  ${what} -> ${who}`);
    continue;
  }

  // A doctor needs the patient's permission, here for one day and only while cleaning.
  const lend = steps.some(([, who]) => who === 'doctor') && !myPatients.some((p) => p.patient_id === me.id);
  if (lend) {
    const { code } = await patient(
      'POST', '/v1/patients/me/share-codes', { grant_duration_days: 1, scope: 'read_write' }, { 'X-Step-Up-Token': await stepUp(patient, 'pickup_token') },
    );
    await doctor('POST', '/v1/doctor/access/redeem', { patient_mrn: me.patient.mrn, code });
  }
  for (const [what, , run] of steps) {
    try {
      await run();
      console.log(`  ok      ${what}`);
    } catch (e) {
      process.exitCode = 1;
      console.log(`  FAILED  ${what}: ${e.message}`);
    }
  }
  if (lend) {
    const grants = (await patient('GET', '/v1/patients/me/access-grants')).data;
    const mine = grants.find((g) => g.status === 'active' && JSON.stringify(g).includes('كريم'));
    if (mine) await patient('DELETE', `/v1/patients/me/access-grants/${mine.id}`);
  }
}
