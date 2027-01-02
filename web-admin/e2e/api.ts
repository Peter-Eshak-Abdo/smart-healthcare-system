import crypto from 'node:crypto';
import { DEMO_PASSWORD } from './helpers';

/** Calls the API as a demo user would, to prepare data that a browser test then uses. */
const API = process.env.E2E_API_BASE_URL ?? 'http://localhost:4000';
/** The public web key of the Firebase project; the emulator accepts anything. */
const KEY = process.env.E2E_FIREBASE_API_KEY;
const IDENTITY = KEY
  ? 'https://identitytoolkit.googleapis.com/v1'
  : `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099'}/identitytoolkit.googleapis.com/v1`;
export const LIVE = Boolean(KEY);

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Call = (method: string, path: string, body?: unknown, headers?: Record<string, string>) => Promise<Json>;

export async function as(email: string, password = DEMO_PASSWORD): Promise<Call> {
  const res = await fetch(`${IDENTITY}/accounts:signInWithPassword?key=${KEY ?? 'emulator'}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const { idToken, error } = (await res.json()) as { idToken?: string; error?: { message: string } };
  if (!idToken) throw new Error(`${email}: ${error?.message}`);
  return async (method, path, body, headers = {}) => {
    const r = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json', 'X-Client': 'web/1.0.0', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await r.text();
    if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${text.slice(0, 300)}`);
    return text ? (JSON.parse(text) as Json) : {};
  };
}

/** Confirms a sensitive action with a throw-away device key, like the mobile app does. */
async function stepUp(call: Call, purpose: string): Promise<string> {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const device_id = crypto.randomUUID();
  await call('POST', '/v1/auth/devices', {
    device_id,
    platform: 'web',
    model: 'browser-test',
    public_key_spki_b64: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    key_algorithm: 'ES256',
    biometric_bound: false,
  });
  const { nonce_b64, challenge_id } = await call('POST', '/v1/auth/step-up/challenge', { device_id, purpose });
  const zero = Buffer.from([0]);
  const message = Buffer.concat([
    Buffer.from('SH-STEPUP-v1'), zero, Buffer.from(nonce_b64, 'base64'), zero, Buffer.from(purpose), zero, Buffer.from(device_id),
  ]);
  const signature_b64 = crypto.sign('sha256', message, privateKey).toString('base64');
  return (await call('POST', '/v1/auth/step-up/verify', { challenge_id, device_id, signature_b64 })).step_up_token as string;
}

/**
 * A patient of our own. What the tests write into a record stays there, and on the live sites the records of the demo
 * patients are the ones shown to people. `demo:accounts` closes these accounts again.
 */
export async function newPatient(): Promise<{ email: string; call: Call }> {
  const some = (n: number) => Array.from({ length: n }, () => crypto.randomInt(10)).join('');
  const email = `e2e.patient.api.${Date.now()}@example.test`;
  const res = await fetch(`${API}/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client': 'web/1.0.0' },
    body: JSON.stringify({
      role: 'patient', email, phone: `010${some(8)}`, password: DEMO_PASSWORD, confirm_password: DEMO_PASSWORD,
      full_name: 'نور محمد (اختبار)', national_id: `290052001${some(5)}`, date_of_birth: '1990-05-20', sex: 'female', accept_terms: true,
    }),
  });
  if (!res.ok) throw new Error(`register -> ${res.status} ${(await res.text()).slice(0, 300)}`);
  return { email, call: await as(email) };
}

/** The doctor of the tests; Dr. Karim's lists stay as the demonstration needs them. */
export const TEST_DOCTOR = 'sherif.peds@smarthealth.eg';

/** A new patient gives the doctor access, and the doctor signs a prescription. Returns the pickup code. */
export async function signedPrescription(): Promise<{ rxNumber: string; token: string; tampered: string; id: string; email: string; patient: Call; verifyUrl: string }> {
  const [{ call: patient, email }, doctor] = await Promise.all([newPatient(), as(TEST_DOCTOR)]);
  const me = await patient('GET', '/v1/me');
  const patient_id = me.id as string;
  const { code } = await patient(
    'POST', '/v1/patients/me/share-codes', { grant_duration_days: 1, scope: 'read_write' }, { 'X-Step-Up-Token': await stepUp(patient, 'pickup_token') },
  );
  await doctor('POST', '/v1/doctor/access/redeem', { patient_mrn: me.patient.mrn, code });
  const visit = await doctor('POST', `/v1/doctor/patients/${patient_id}/encounters`, {
    encounter_type: 'outpatient',
    facility_id: 'fac-ism-general-01',
    chief_complaint: 'صداع بسيط',
  });
  const items = [
    {
      client_key: 'panadol', drug_id: 'drug-paracetamol-500', dose: '500 mg', route: 'oral', frequency: 'twice_daily',
      duration_days: 3, quantity: 6, quantity_unit: 'tablet', instructions: 'بعد الأكل', substitution_allowed: true,
    },
  ];
  const { alerts } = await doctor('POST', '/v1/prescriptions/check', { patient_id, items: items.map(({ client_key, drug_id }) => ({ client_key, drug_id })) });
  const overrides = (alerts as Json[])
    .filter((a) => a.requires_override)
    .map((a) => ({ alert_key: a.alert_key, reason_code: 'monitored_setting', justification: 'Reviewed with the patient in a test visit; benefit outweighs risk.' }));
  const rx = await doctor(
    'POST', '/v1/prescriptions', { patient_id, encounter_id: visit.id, items, overrides }, { 'Idempotency-Key': crypto.randomUUID() },
  );
  const token = (
    await patient('POST', `/v1/patients/me/prescriptions/${rx.id}/pickup-tokens`, undefined, { 'X-Step-Up-Token': await stepUp(patient, 'pickup_token') })
  ).pickup_token as string;
  // Changing one letter in the middle breaks the Ed25519 signature.
  const at = Math.floor(token.length / 2);
  const tampered = token.slice(0, at) + (token[at] === 'A' ? 'B' : 'A') + token.slice(at + 1);
  const verifyUrl = (await patient('GET', `/v1/patients/me/prescriptions/${rx.id}`)).verify_url as string;
  return { rxNumber: rx.rx_number as string, token, tampered, id: rx.id as string, email, patient, verifyUrl };
}

/** The newest reset code the Auth emulator "sent". A live project sends a real e-mail instead. */
export async function emulatorResetLink(email: string): Promise<string> {
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';
  const project = process.env.EMULATOR_PROJECT_ID ?? 'demo-smarthealth';
  const res = await fetch(`http://${host}/emulator/v1/projects/${project}/oobCodes`);
  const { oobCodes } = (await res.json()) as { oobCodes: { email: string; requestType: string; oobLink: string }[] };
  return oobCodes.filter((c) => c.email === email && c.requestType === 'PASSWORD_RESET').at(-1)!.oobLink;
}
