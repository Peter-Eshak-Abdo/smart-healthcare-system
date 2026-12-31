/**
 * Records real requests and answers, and measures speed, on the local servers of AGENTS.md (demo data only).
 *   npx tsx scripts/docs/samples.mts   -> scripts/docs/samples.json, scripts/docs/bench.json
 */
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { cpus, totalmem } from 'node:os';
import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { as, LIVE, signedPrescription } from '../../web-admin/e2e/api.js';
import { getKnowledgeBase } from '../../backend-api/src/ai/rag/retriever.js';
import { scrubPii } from '../../backend-api/src/ai/pii.js';
import { evaluateRedFlags } from '../../backend-api/src/ai/triage/red-flags.js';
import { noteFailure, resetKeyPoolForTest, setAiLogger } from '../../backend-api/src/ai/key-pool.js';
import { createKeyring } from '../../backend-api/src/security/crypto/keyring.js';
import { createFieldCipher, aad } from '../../backend-api/src/security/crypto/field-cipher.js';
import { createSigner } from '../../backend-api/src/security/crypto/signer.js';
import { generateKeyPairSync } from 'node:crypto';

if (LIVE) throw new Error('This script writes demo data. Run it on the local servers only.');
const API = 'http://localhost:4000';
const samples: Record<string, unknown> = {};
/** Long secrets are shortened, long lists are cut to their first entries. */
const trim = (v: unknown, depth = 0): unknown =>
  typeof v === 'string' ? (v.length > 90 ? `${v.slice(0, 40)}...` : v)
  : Array.isArray(v) ? [...v.slice(0, 2).map((x) => trim(x, depth + 1)), ...(v.length > 2 ? [`... ${v.length - 2} more`] : [])]
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).slice(0, 14).map(([k, x]) => [k, trim(x, depth + 1)])) : v;

const tokenOf = async (email: string) => (await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'SmartHealth@2026!', returnSecureToken: true }) })).json()).idToken as string;
async function record(name: string, token: string | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', 'X-Client': 'web/1.0.0', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const text = await r.text();
  const res = text ? JSON.parse(text) : null;
  samples[name] = { method, path: path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ':id'), status: r.status, request: trim(body), response: trim(res), headers: Object.keys(headers) };
  console.log(name, r.status);
  return res;
}

const [mona, karim, rania, tarek, admin] = await Promise.all(['mona.patient', 'karim.doctor', 'rania.pharmacist', 'tarek.paramedic', 'admin'].map((n) => tokenOf(`${n}@smarthealth.eg`)));
const n = randomBytes(3).toString('hex');
await record('register', null, 'POST', '/v1/auth/register', { role: 'pharmacist', email: `new.${n}@example.test`, phone: `+20100${randomInt(1_000_000, 9_999_999)}`, password: 'Example-Pass-2026', confirm_password: 'Example-Pass-2026', full_name: 'صيدلي جديد', date_of_birth: '1992-04-10', sex: 'male', preferred_locale: 'ar', accept_terms: true, license_number: `EG-PH-${randomInt(10000, 99999)}` });
await record('register-duplicate', null, 'POST', '/v1/auth/register', { role: 'pharmacist', email: `new.${n}@example.test`, phone: `+20100${randomInt(1_000_000, 9_999_999)}`, password: 'Example-Pass-2026', confirm_password: 'Example-Pass-2026', full_name: 'صيدلي جديد', date_of_birth: '1992-04-10', sex: 'male', preferred_locale: 'ar', accept_terms: true, license_number: 'EG-PH-55555' });
await record('me', mona!, 'GET', '/v1/me');
await record('critical-info', mona!, 'GET', '/v1/patients/me/critical-info');
const patient_id = (await (await as('mona.patient@smarthealth.eg'))('GET', '/v1/me')).id;
await record('rx-check', karim!, 'POST', '/v1/prescriptions/check', { patient_id, items: [{ client_key: 'a', drug_id: 'drug-amox-clav-1000' }] });
const docs = await record('doctors', mona!, 'GET', '/v1/doctors?specialty=cardiology');
const doctor = (docs?.data ?? docs?.items ?? docs?.doctors ?? [])[0];
if (doctor) {
  const id = doctor.id ?? doctor.doctor_id;
  const from = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const slots = await record('slots', mona!, 'GET', `/v1/doctors/${id}/slots?from=${from}`);
  const free = JSON.stringify(slots).match(/20\d\d-\d\d-\d\dT[^"]+/)?.[0];
  if (free) {
    const body = { doctor_id: id, starts_at: free, share_record: true };
    const mine = await record('book', mona!, 'POST', '/v1/appointments', body, { 'Idempotency-Key': randomUUID() });
    const ahmed = await tokenOf('ahmed.patient@smarthealth.eg');
    await record('book-again', ahmed, 'POST', '/v1/appointments', body, { 'Idempotency-Key': randomUUID() });
    await (await as('mona.patient@smarthealth.eg'))('POST', `/v1/appointments/${mine.id}/cancel`, {});
  }
}
const { token, tampered } = await signedPrescription();
const pharmacy_id = (await (await as('rania.pharmacist@smarthealth.eg'))('GET', '/v1/me')).practitioner?.active_facility_id ?? (samples.me as any).facility;
const me = await record('me-pharmacist', rania!, 'GET', '/v1/me');
const facility = pharmacy_id ?? JSON.stringify(me).match(/fac-[a-z0-9-]+/)?.[0];
await record('verify-forged', rania!, 'POST', '/v1/pharmacy/prescriptions/verify', { mode: 'pickup_token', pickup_token: tampered, pharmacy_id: facility });
await record('verify', rania!, 'POST', '/v1/pharmacy/prescriptions/verify', { mode: 'pickup_token', pickup_token: token, pharmacy_id: facility });
await record('verify-again', rania!, 'POST', '/v1/pharmacy/prescriptions/verify', { mode: 'pickup_token', pickup_token: token, pharmacy_id: facility });
const er = await record('emergency', tarek!, 'POST', '/v1/emergency/identify/manual', { id_document_type: 'national_id', id_document_number: '29605121234567', reason_code: 'unconscious' });
if (er?.session?.id) {
  await record('emergency-profile', tarek!, 'GET', `/v1/emergency/sessions/${er.session.id}/profile`, undefined, { 'Accept-Language': 'ar' });
  await record('emergency-close', tarek!, 'POST', `/v1/emergency/sessions/${er.session.id}/close`);
}
const chat = await record('assistant-session', mona!, 'POST', '/v1/assistant/sessions', { locale: 'ar' });
if (chat?.session_id) await record('assistant', mona!, 'POST', `/v1/assistant/sessions/${chat.session_id}/messages`, { text: 'صدري بيوجعني وعرقان ومش قادر آخد نفسي', client_message_id: randomUUID() });
await record('notifications', mona!, 'GET', '/v1/notifications?limit=2');
await record('forbidden', mona!, 'GET', '/v1/admin/users');
await record('health', admin!, 'GET', '/v1/admin/system-health');
await record('backups', admin!, 'GET', '/v1/admin/backups');
await record('audit', admin!, 'GET', '/v1/admin/audit-integrity');

// What the log says when a key is used up. The keys are invented here.
const log: unknown[] = [];
resetKeyPoolForTest();
setAiLogger({ warn: (o: any, m?: any) => log.push({ level: 'warn', ...o, msg: m }), info: () => undefined } as any);
const fake = ['AIzaDEMOkeyNumberOne0000000000000a1B2', 'AIzaDEMOkeyNumberTwo0000000000000c3D4', 'AIzaDEMOkeyNumberThree00000000000e5F6'];
noteFailure(fake[0]!, 'gemini-3.5-flash-lite', new Error('429 RESOURCE_EXHAUSTED GenerateRequestsPerDayPerProjectPerModel'));
noteFailure(fake[1]!, 'gemini-3.5-flash-lite', new Error('429 RESOURCE_EXHAUSTED GenerateRequestsPerMinutePerProjectPerModel "retryDelay":"34s"'));
noteFailure(fake[2]!, 'gemini-3.5-flash-lite', new Error('403 PERMISSION_DENIED'));
samples['failover-log'] = log;
writeFileSync('scripts/docs/samples.json', JSON.stringify(samples, null, 1));

// Speed.
const bench: { name: string; runs: number; p50: number; p95: number; unit: string }[] = [];
async function time(name: string, runs: number, fn: () => unknown) {
  for (let i = 0; i < Math.min(20, runs); i += 1) await fn();
  const t: number[] = [];
  for (let i = 0; i < runs; i += 1) { const a = performance.now(); await fn(); t.push(performance.now() - a); }
  t.sort((a, b) => a - b);
  bench.push({ name, runs, p50: t[Math.floor(runs * 0.5)]!, p95: t[Math.floor(runs * 0.95)]!, unit: 'ms' });
}
const pem = () => generateKeyPairSync('ed25519').privateKey;
const pair = (kid: string) => { const privateKey = pem(); return { kid, privateKey, publicKey: (await0(privateKey)) }; };
import { createPublicKey } from 'node:crypto';
function await0(k: any) { return createPublicKey(k); }
const kek = randomBytes(32), rx = pair('rx-bench');
const ring = { currentKekId: 'k1', getKek: () => kek, blindIndexKey: randomBytes(32), rxKey: rx, rxPublicKeys: [rx] } as unknown as ReturnType<typeof createKeyring>;
const cipher = createFieldCipher(ring), signer = createSigner(ring);
const note = 'المريض يشكو من صداع منذ يومين مع زغللة بسيطة. '.repeat(4);
const envelope = cipher.encrypt(note, aad('encounters', 'notes_internal_enc', 'x'));
const doc = { rx: 'RX-2026-0001', items: Array.from({ length: 5 }, (_, i) => ({ drug: `drug-${i}`, dose: '500 mg', qty: 10 })) };
const sig = signer.signRx(doc);
await time('Red-flag rules, one message', 2000, () => evaluateRedFlags('عندي وجع جامد في صدري ونازل على دراعي الشمال وعرقان'));
await time('Remove personal data, one message', 2000, () => scrubPii('اسمي منى ورقمي ٠١٠١٢٣٤٥٦٧٨ وبطني بتوجعني', ['منى حسن']));
await time('Encrypt one note (AES-256-GCM)', 2000, () => cipher.encrypt(note, aad('encounters', 'notes_internal_enc', 'x')));
await time('Decrypt one note', 2000, () => cipher.decrypt(envelope, aad('encounters', 'notes_internal_enc', 'x')));
await time('Sign a prescription (Ed25519)', 1000, () => signer.signRx(doc));
await time('Verify a prescription', 1000, () => signer.verifyRx(doc, sig.signature, sig.kid));
const kb = getKnowledgeBase();
await time('Search the medicine list (1,550 products)', 200, () => kb.searchDrugs('panadol'));
await time('Retrieve three passages (keywords)', 200, () => kb.retrieve('صداع نصفي وزغللة', { kind: 'triage', topK: 3 }));
const get = (path: string, token?: string) => async () => { const r = await fetch(API + path, { headers: { 'X-Client': 'web/1.0.0', ...(token ? { Authorization: `Bearer ${token}` } : {}) } }); await r.arrayBuffer(); if (!r.ok) throw new Error(`${path} ${r.status}`); };
await time('GET /v1/health', 60, get('/v1/health'));
await time('GET /v1/me', 40, get('/v1/me', mona));
await time('GET /v1/patients/me/critical-info', 40, get('/v1/patients/me/critical-info', mona));
await time('GET /v1/patients/me/prescriptions', 40, get('/v1/patients/me/prescriptions', mona));
await time('GET /v1/notifications', 40, get('/v1/notifications', mona));
await time('GET /v1/admin/users', 30, get('/v1/admin/users', admin));
writeFileSync('scripts/docs/bench.json', JSON.stringify({ cpu: cpus()[0]!.model.trim(), cores: cpus().length, memoryGb: Math.round(totalmem() / 1e8) / 10, node: process.version, rows: bench }, null, 1));
console.table(bench.map((b) => ({ ...b, p50: b.p50.toFixed(3), p95: b.p95.toFixed(3) })));
process.exit(0);
