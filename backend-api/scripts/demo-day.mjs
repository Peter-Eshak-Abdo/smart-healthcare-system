#!/usr/bin/env node
/* global console, fetch, Buffer, FormData, Blob */
/* eslint-disable no-console -- CLI script: progress output is its purpose */
/**
 * Fills every page of every role with invented data for TODAY: the clinic's queue, payments in each state, orders in each
 * stage, shifts, days off, measurements, lab reports and medicine times. Run it on the morning of a demonstration.
 *
 *   npm run demo:day -w backend-api
 *
 * It works through the real API as the people themselves, so every step obeys the rules and is audited. It only adds what
 * is missing: a second run on one day adds nothing, and on the next day it makes a new queue. It deletes nothing and never
 * signs anybody out. About 3,000 database reads.
 *
 * Needs the demo accounts (seed:lite, seed:commerce) and demo-journey.mjs for the medical history.
 * Env: DEMO_API_BASE_URL, FIREBASE_WEB_API_KEY, SEED_DEMO_PASSWORD, FIREBASE_AUTH_EMULATOR_HOST as in demo-journey.mjs.
 *
 * Dr. Sherif's queue, money and days off are left alone, and nobody waits at Dr. Nadia's: the browser tests need that.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const API = (process.env.DEMO_API_BASE_URL ?? 'http://127.0.0.1:4000').replace(/\/+$/, '');
const PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'SmartHealth@2026!';
const IPA = 'demo.not.real@instapay';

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

// ── Small helpers ─────────────────────────────────────────────────────────────────────────────

const DAY = 86_400_000;
const cairo = (at = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(at);
const today = cairo();
const dayFromNow = (n) => cairo(new Date(Date.now() + n * DAY));
const code = (n = 10) => crypto.randomBytes(n).toString('hex').slice(0, n).toUpperCase();
let added = 0;
const problems = [];
const did = (what) => {
  added += 1;
  console.log(`  + ${what}`);
};
/** One part that fails must not leave the other pages empty. */
async function part(name, work) {
  try {
    await work();
  } catch (e) {
    problems.push(`${name}: ${e.message}`);
    console.log(`  ! ${name}: ${e.message}`);
  }
}

async function signIn(name) {
  const r = await fetch(`${IDT}/accounts:signInWithPassword?key=${KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${name}@smarthealth.eg`, password: PASSWORD, returnSecureToken: true }),
  });
  const { idToken, error } = await r.json();
  if (!idToken) throw new Error(`${name}: ${error?.message}`);
  const call = async (method, p, body) => {
    const form = body instanceof FormData;
    const res = await fetch(`${API}/v1${p}`, {
      method,
      headers: {
        Authorization: `Bearer ${idToken}`, 'X-Client': 'web/1.0.0', 'Accept-Language': 'ar',
        ...(method === 'GET' ? {} : { 'Idempotency-Key': crypto.randomUUID() }), ...(form || body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: form ? body : JSON.stringify(body) }),
    });
    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    if (!res.ok) throw Object.assign(new Error(`${name} ${method} ${p} -> ${res.status} ${json?.code ?? ''} ${json?.detail ?? ''}`), { status: res.status, code: json?.code });
    return json;
  };
  const me = await call('GET', '/me');
  return { name, id: me.id, get: (p) => call('GET', p), post: (p, b) => call('POST', p, b), put: (p, b) => call('PUT', p, b) };
}

/** A one-page PDF with plain text, so that a lab report opens like a real file. */
function pdf(lines) {
  const esc = (s) => s.replace(/[\\()]/g, '\\$&');
  const text = lines.map((l, i) => `BT /F1 ${i === 0 ? 18 : 12} Tf 60 ${780 - i * 24} Td (${esc(l)}) Tj ET`).join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => {
    const offset = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return offset;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  return Buffer.from(`${out}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'latin1');
}

/** A picture of a transfer. Each one differs: the same picture twice would be reported as fraud. */
async function transferPicture(reference, amount) {
  const sharp = await import('sharp').then((m) => m.default, () => null);
  if (!sharp) return undefined;
  const rows = ['DEMO TRANSFER', 'Not a real payment', `EGP ${amount}`, `To: ${IPA}`, `Ref: ${reference}`, today];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="520"><rect width="420" height="520" fill="#f4f1fa"/><rect x="24" y="24" width="372" height="472" rx="20" fill="#fff" stroke="#6b3fa0"/>${rows
    .map((r, i) => `<text x="210" y="${100 + i * 66}" font-family="Arial" font-size="${i === 2 ? 38 : 21}" text-anchor="middle" fill="#2c1a4a">${r}</text>`).join('')}</svg>`;
  return `data:image/png;base64,${(await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64')}`;
}

// ── Patients: profile, measurements, lab reports, medicine times ──────────────────────────────

const address = (governorate, district, street, building, landmark) => ({ governorate, district: `${governorate}-${district}`, street, building, floor: '3', apartment: '5', landmark });
const relative = (name, relationship, phone) => ({ name, relationship, phone });

const PATIENTS = {
  'mona.patient': {
    profile: { full_name_en: 'Mona Mohamed Hassan', address: address('01', '01', 'شارع النصر', '14', 'جنب المدرسة'), backup_contact: relative('أحمد علي حسن', 'spouse', '+201001112233'), refund_ipa: IPA },
    lab: ['HbA1c و دهون', ['HbA1c            7.4 %        (4.0 - 5.6)   HIGH', 'Fasting glucose  131 mg/dL    (70 - 99)     HIGH', 'LDL cholesterol  118 mg/dL    (< 100)       HIGH', 'Creatinine       0.8 mg/dL    (0.6 - 1.1)   normal']],
  },
  'ahmed.patient': {
    profile: { full_name_en: 'Ahmed Mahmoud El-Shafei', address: address('01', '02', 'شارع الجمهورية', '22', 'فوق البنك'), backup_contact: relative('هدى أحمد محمود', 'child', '+201001112244'), refund_ipa: IPA },
    lab: ['INR - سيولة الدم', ['INR              2.6          (2.0 - 3.0)   normal', 'Prothrombin time 28 s         (11 - 13.5)   expected on warfarin', 'Hemoglobin       13.4 g/dL    (13 - 17)     normal']],
    vitals: [['bp', [[40, 138, 86], [26, 134, 84], [12, 131, 82], [2, 129, 80]]], ['heart_rate', [[40, 88], [26, 82], [12, 79], [2, 76]]]],
    medicines: [['ماريفان 5 مجم', 'قرص واحد', ['20:00']]],
  },
  'fatma.patient': {
    profile: { full_name_en: 'Fatma Ali Abdelrahman', address: address('01', '03', 'شارع المحطة', '7', 'قدام الجامع'), backup_contact: relative('محمود علي عبدالرحمن', 'sibling', '+201001112255'), refund_ipa: IPA },
    lab: ['سكر تراكمي', ['HbA1c            7.9 %        (4.0 - 5.6)   HIGH', 'Fasting glucose  152 mg/dL    (70 - 99)     HIGH', 'Vitamin B12      310 pg/mL    (200 - 900)   normal']],
    vitals: [['sugar', [[45, 182], [30, 169], [15, 158], [6, 149], [1, 141]]], ['weight', [[45, 79.5], [15, 78.2], [1, 77.4]]], ['bp', [[30, 128, 82], [1, 124, 80]]]],
  },
  'omar.patient': {
    profile: { full_name_en: 'Omar Hassan El-Mansoury', address: address('01', '04', 'شارع الحرية', '31', 'جنب الصيدلية'), backup_contact: relative('سلوى حسن المنصوري', 'spouse', '+201001112266'), refund_ipa: IPA },
    lab: ['وظائف كلى وأملاح', ['Creatinine       1.0 mg/dL    (0.7 - 1.3)   normal', 'Potassium        4.3 mmol/L   (3.5 - 5.1)   normal', 'Sodium           139 mmol/L   (136 - 145)   normal']],
    vitals: [['bp', [[50, 152, 96], [35, 146, 93], [20, 141, 90], [8, 137, 87], [1, 134, 85]]], ['spo2', [[35, 95], [20, 96], [1, 97]]]],
    medicines: [['نورفاسك 5 مجم', 'قرص واحد الصبح', ['08:00']], ['فنتولين بخاخ', 'بختين قبل النوم', ['22:00']]],
  },
  'mariam.patient': {
    profile: { full_name_en: 'Mariam Youssef Sadek', address: address('01', '05', 'شارع الورد', '9', 'عمارة الياسمين'), backup_contact: relative('يوسف صادق إبراهيم', 'father', '+201001112277'), refund_ipa: IPA },
    lab: ['صورة دم كاملة', ['Hemoglobin       11.4 g/dL    (12 - 15.5)   LOW', 'Ferritin         14 ng/mL     (15 - 150)    LOW', 'White cells      6.2 10^9/L   (4 - 11)      normal', 'Platelets        254 10^9/L   (150 - 450)   normal']],
    vitals: [['weight', [[40, 58.0], [20, 58.4], [3, 58.9]]], ['heart_rate', [[20, 84], [3, 78]]]],
    medicines: [['حديد', 'كبسولة بعد الغدا', ['14:00']]],
  },
};

async function fillPatient(p) {
  const want = PATIENTS[p.name];
  await part(`${p.name} profile`, async () => {
    const now = await p.get('/me/profile');
    const missing = Object.fromEntries(Object.entries(want.profile).filter(([k]) => now[k] === null));
    if (Object.keys(missing).length === 0) return;
    await p.put('/me/profile', missing);
    did(`${p.name}: profile`);
  });
  await part(`${p.name} measurements`, async () => {
    if (!want.vitals || (await p.get('/patients/me/vitals?days=90')).data.length > 0) return;
    for (const [kind, rows] of want.vitals) {
      for (const [days, value, value2] of rows) {
        await p.post('/patients/me/vitals', { kind, value, ...(value2 ? { value2 } : {}), ...(kind === 'sugar' ? { sugar_time: 'fasting' } : {}), at: new Date(Date.now() - days * DAY).toISOString() });
      }
    }
    did(`${p.name}: measurements`);
  });
  await part(`${p.name} lab report`, async () => {
    if ((await p.get('/patients/me/lab-reports')).data.length > 0) return;
    const [title, rows] = want.lab;
    const date = dayFromNow(-9);
    const form = new FormData();
    form.set('title', title);
    form.set('date', date);
    form.set('file', new Blob([pdf(['SmartHealth demo laboratory', 'Invented values, not a real patient', `Date: ${date}`, '', ...rows])], { type: 'application/pdf' }), 'report.pdf');
    await p.post('/patients/me/lab-reports', form);
    did(`${p.name}: lab report`);
  });
  await part(`${p.name} medicine times`, async () => {
    if (want.medicines && (await p.get('/patients/me/medication-schedules')).data.length === 0) {
      for (const [name, dose, times] of want.medicines) await p.post('/patients/me/medication-schedules', { name, dose, times });
      did(`${p.name}: medicine times`);
    }
    // Doses whose time has passed, mostly taken. The API counts from the moment a medicine was added, so the week fills
    // up one run at a time. A day with any answer belongs to whoever gave it.
    const { days } = await p.get('/patients/me/adherence');
    let answered = 0;
    for (const d of days.filter((x) => x.planned > 0 && x.taken + x.skipped === 0)) {
      for (const dose of (await p.get(`/patients/me/doses?date=${d.date}`)).data) {
        if (Date.parse(dose.due_at) > Date.now()) continue;
        answered += 1;
        if (answered % 9 === 0) continue; // a missed one
        await p.put('/patients/me/doses', { schedule_id: dose.schedule_id, due_at: dose.due_at, status: answered % 7 === 0 ? 'skipped' : 'taken' });
      }
    }
    if (answered > 0) did(`${p.name}: ${answered} doses answered`);
  });
}

// ── Clinics ───────────────────────────────────────────────────────────────────────────────────

const WALK_INS = {
  'karim.doctor': [
    { name: 'محمود السيد إبراهيم', visit_type: 'new', end: 'completed', paid: true },
    { name: 'هناء عبد الفتاح علي', visit_type: 'follow_up', end: 'completed', paid: true },
    { name: 'سامي جمال الدين', visit_type: 'new', end: 'no_show' },
    { name: 'نجلاء فؤاد حسين', visit_type: 'new', end: 'in_consultation', paid: true },
    { name: 'عبد الرحمن خالد', visit_type: 'new', priority_reason: 'ضيق نفس وضغط عالي' },
    { name: 'سعاد محمد الجمل', visit_type: 'follow_up', paid: true },
    { name: 'كريمة حسن عطية', visit_type: 'new', billed: true },
    { rep: true, name: 'أ. باسم رؤوف', company: 'شركة أدوية تجريبية', product: 'علاج ضغط جديد' },
  ],
  'nadia.cardio': [
    { name: 'فتحي رمضان سالم', visit_type: 'new', end: 'completed', paid: true },
    { name: 'إيمان صلاح يوسف', visit_type: 'follow_up', end: 'completed', paid: true },
  ],
  'heba.neuro': [
    { name: 'ليلى محمود حامد', visit_type: 'new', end: 'completed', paid: true },
    { name: 'طه إسماعيل فرج', visit_type: 'new', end: 'in_consultation', paid: true },
    { name: 'نادر وليم فهيم', visit_type: 'new', billed: true },
  ],
  'youssef.ortho': [
    { name: 'صابر حلمي عوض', visit_type: 'new', end: 'completed', paid: true },
    { name: 'رشا كمال مرسي', visit_type: 'follow_up', end: 'in_consultation', paid: true },
    { name: 'عادل شوقي بدوي', visit_type: 'new', billed: true },
  ],
};

/** `desk` is whoever sits at the clinic's desk: the secretary, or the doctor in a clinic without one. */
async function fillQueue(desk, rows) {
  const queue = () => desk.get(`/clinic/queue?date=${today}`).then((q) => q.items);
  const known = new Set((await queue()).map((i) => i.name));
  const fresh = rows.filter((r) => !known.has(r.name));
  if (fresh.length === 0) return;
  for (const r of fresh) {
    if (r.rep) await desk.post('/clinic/queue/reps', { name: r.name, company: r.company, product: r.product });
    else await desk.post('/clinic/queue/walk-ins', { name: r.name, visit_type: r.visit_type, ...(r.priority_reason ? { priority_reason: r.priority_reason } : {}) });
  }
  const items = new Map((await queue()).map((i) => [i.name, i]));
  for (const r of fresh) {
    const item = items.get(r.name);
    if (r.paid || r.billed) {
      const bill = await desk.post('/desk/payments', { subject_type: 'walk_in', subject_id: item.id });
      if (r.paid && bill.remaining_egp > 0) await desk.post(`/desk/payments/${bill.id}/collect`, { amount_egp: bill.remaining_egp });
    }
    const steps = { completed: ['in_consultation', 'completed'], in_consultation: ['in_consultation'], no_show: ['no_show'] }[r.end] ?? [];
    for (const status of steps) await desk.post(`/clinic/queue/entry/${item.id}/status`, { status });
  }
  did(`${desk.name}: ${fresh.length} people in today's queue`);
}

const FORMULARY = {
  'karim.doctor': [
    ['drug-metformin-1000', '1000 مجم', 'twice_daily', 30, 'بعد الأكل. راجع وظائف الكلى كل 6 شهور'],
    ['drug-bisoprolol-5', '5 مجم', 'once_daily', 30, 'الصبح، مع متابعة النبض'],
    ['drug-amlodipine-5', '5 مجم', 'once_daily', 30, 'ممكن يسبب تورم في القدم'],
    ['drug-atorvastatin-20', '20 مجم', 'at_bedtime', 30, ''],
    ['drug-omeprazole-20', '20 مجم', 'once_daily', 14, 'قبل الفطار بنص ساعة'],
    ['drug-paracetamol-500', '500 مجم', 'as_needed', 5, 'بحد أقصى 4 مرات في اليوم'],
  ],
  'nadia.cardio': [['drug-bisoprolol-5', '5 مجم', 'once_daily', 30, ''], ['drug-clopidogrel-75', '75 مجم', 'once_daily', 30, 'بعد الدعامة'], ['drug-furosemide-40', '40 مجم', 'once_daily', 14, 'متابعة البوتاسيوم']],
  'heba.neuro': [['drug-paracetamol-500', '500 مجم', 'as_needed', 5, 'للصداع، مش أكتر من يومين في الأسبوع'], ['drug-omeprazole-20', '20 مجم', 'once_daily', 14, '']],
  'youssef.ortho': [['drug-diclofenac-50', '50 مجم', 'twice_daily', 7, 'بعد الأكل'], ['drug-paracetamol-500', '500 مجم', 'three_times_daily', 5, ''], ['drug-pantoprazole-40', '40 مجم', 'once_daily', 7, 'لحماية المعدة مع المسكن']],
  'sherif.peds': [['drug-paracetamol-500', 'حسب الوزن', 'as_needed', 3, 'الجرعة بالوزن دايمًا'], ['drug-cetirizine-10', 'حسب السن', 'once_daily', 7, '']],
};

async function fillClinic(doctor, desk) {
  await part(`${doctor.name} settings`, async () => {
    const { settings } = await doctor.get('/clinic/settings');
    const next = { ...settings, instapay_ipa: settings.instapay_ipa ?? IPA, follow_up_fee_egp: settings.follow_up_fee_egp || 150, clinic_name: settings.clinic_name ?? 'عيادة تجريبية', clinic_address: settings.clinic_address ?? address('01', '01', 'شارع العيادات', '5', 'الدور الأول') };
    if (JSON.stringify(next) === JSON.stringify(settings)) return;
    await doctor.put('/clinic/settings', next);
    did(`${doctor.name}: clinic settings`);
  });
  await part(`${doctor.name} days off`, async () => {
    if ((await doctor.get('/clinic/leaves')).data.length > 0) return;
    await desk.post('/clinic/leaves', { date_from: dayFromNow(20), date_to: dayFromNow(21), part: 'full', reason: 'مؤتمر طبي' });
    await desk.post('/clinic/leaves', { date_from: dayFromNow(12), date_to: dayFromNow(12), part: 'evening', reason: 'ظرف عائلي' });
    did(`${doctor.name}: days off`);
  });
  await part(`${doctor.name} queue`, () => fillQueue(desk, WALK_INS[doctor.name]));
}

async function fillFormulary(doctor) {
  const have = new Set((await doctor.get('/doctor/formulary')).data.map((i) => i.drug_id));
  const missing = FORMULARY[doctor.name].filter(([id]) => !have.has(id));
  if (have.size > 0 || missing.length === 0) return;
  for (const [n, [id, default_dose, default_frequency, default_days, notes]] of missing.entries()) {
    const d = (await doctor.get(`/ref/drugs?id=${id}`)).data[0];
    if (!d) continue;
    await doctor.post('/doctor/formulary', {
      drug_id: id, brand_name: d.brand_name, form: d.form ?? '', strength: d.strength ?? '', default_dose, default_frequency, default_days, notes, favorite: n < 2, ...(n === 0 ? { rep_name: 'أ. باسم رؤوف' } : {}),
    });
  }
  did(`${doctor.name}: own medicine list`);
}

// ── Bookings in the app, each with a payment in another state ─────────────────────────────────

const WAITING = ['AWAITING_VERIFICATION', 'PENDING_RECONCILIATION'];
/** The reason is also the mark by which the next run finds the booking again. */
const BOOKINGS = [
  { who: 'mona.patient', doctor: 'karim.doctor', day: 2, reason: 'متابعة الضغط بعد تعديل الجرعة', pay: 'proof', ok: WAITING },
  { who: 'fatma.patient', doctor: 'karim.doctor', day: 3, reason: 'متابعة السكر والتحاليل الجديدة', pay: 'card', ok: ['CONFIRMED'] },
  { who: 'omar.patient', doctor: 'karim.doctor', day: 3, reason: 'كحة بالليل من أسبوع', pay: 'short', ok: ['PARTIALLY_PAID'] },
  { who: 'mariam.patient', doctor: 'karim.doctor', day: 4, reason: 'إرهاق ونقص حديد', pay: 'extra', ok: ['CONFIRMED'] },
  { who: 'ahmed.patient', doctor: 'karim.doctor', day: 5, reason: 'مراجعة سيولة الدم', pay: 'refund', ok: ['REFUND_PENDING'] },
  { who: 'fatma.patient', doctor: 'karim.doctor', day: 6, reason: 'ألم في المعدة بعد الأكل', pay: 'dispute', ok: ['DISPUTED'] },
  { who: 'mariam.patient', doctor: 'nadia.cardio', day: 4, reason: 'خفقان مع المجهود', pay: 'card', ok: ['CONFIRMED'] },
  { who: 'mariam.patient', doctor: 'heba.neuro', day: 5, reason: 'صداع نصفي متكرر', pay: 'cash', ok: ['PENDING_AT_DESK'] },
  { who: 'omar.patient', doctor: 'youssef.ortho', day: 5, reason: 'ألم في الركبة عند طلوع السلم', pay: 'proof', ok: WAITING },
];

async function pay(patient, desk, subject, how) {
  const method = { card: 'FALLBACK_GATEWAY', cash: 'CASH' }[how] ?? 'INSTAPAY';
  const p = await patient.post('/payments', { ...subject, method, ...(method === 'FALLBACK_GATEWAY' ? { channel: 'card' } : {}) });
  await settle(patient, desk, p, how);
  return p;
}
async function settle(patient, desk, p, how) {
  if (how === 'cash') return;
  if (how === 'card') {
    // The test company. Once real keys are set nobody can pay by script, and the payment stays open.
    if (p.gateway?.is_test) await patient.post(`/payments/${p.id}/sandbox`, { outcome: 'approve' });
    return;
  }
  const amount = { short: p.due_egp - 100, extra: p.due_egp + 50 }[how] ?? p.due_egp;
  const reference = `DEMO-${code()}`;
  const image = await transferPicture(reference, amount);
  const sent = await patient.post(`/payments/${p.id}/proof`, { reference, amount_egp: amount, ...(image ? { image } : {}) });
  if (how === 'proof') return;
  await desk.post(`/desk/payments/${p.id}/verify`, { transfer_id: sent.transfers.at(-1).id, decision: 'accept', excess: 'credit' });
}

async function book(b, patient, doctor, desk) {
  const mine = (await patient.get('/appointments')).data.filter((a) => a.doctor.id === doctor.id && a.reason === b.reason && cairo(new Date(a.starts_at)) >= today);
  if (mine.some((a) => b.ok.includes(a.payment?.status))) return;
  let visit = mine.find((a) => a.status === 'booked' && !a.payment);
  if (!visit) {
    const { days } = await patient.get(`/doctors/${doctor.id}/slots?from=${dayFromNow(b.day)}&days=7`);
    const slots = days.find((d) => d.slots.length > 0)?.slots;
    if (!slots) throw new Error('no free time');
    visit = await patient.post('/appointments', { doctor_id: doctor.id, starts_at: slots[Math.floor(slots.length / 2)], reason: b.reason, share_record: true });
  }
  const p = await pay(patient, desk, { subject_type: 'appointment', subject_id: visit.id }, b.pay);
  if (b.pay === 'refund') await patient.post(`/appointments/${visit.id}/cancel`);
  if (b.pay === 'dispute') await patient.post(`/payments/${p.id}/dispute`, { category: 'wrong_amount', reason: 'المبلغ اللي اتخصم أكبر من سعر الكشف المكتوب' });
  did(`${b.who} -> ${b.doctor}: booking, ${b.pay}`);
}

/** Dr. Karim is the clinic people look at first, so it is open every day until late and somebody from the app is there today. */
async function todayFromTheApp(doctor, patients) {
  const { schedule } = await doctor.get('/doctor/schedule');
  if (schedule && new Set(schedule.weekly.filter((w) => w.start <= '10:00' && w.end >= '22:00').map((w) => w.weekday)).size < 7) {
    await doctor.put('/doctor/schedule', { ...schedule, weekly: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: '10:00', end: '22:00' })) });
    did(`${doctor.name}: open every day, 10:00 to 22:00`);
  }
  for (const [name, reason, arrives] of [['mona.patient', 'قياس ضغط ومراجعة علاج', true], ['omar.patient', 'تجديد روشتة الضغط', false]]) {
    await part(`${name} today`, async () => {
      const patient = patients[name];
      const mine = (await patient.get('/appointments')).data;
      if (mine.some((a) => a.doctor.id === doctor.id && a.reason === reason && cairo(new Date(a.starts_at)) === today)) return;
      const { days } = await patient.get(`/doctors/${doctor.id}/slots?from=${today}&days=1`);
      const slots = days[0]?.slots ?? [];
      if (slots.length === 0) return void console.log(`  - ${name}: no free time left today`);
      const visit = await patient.post('/appointments', { doctor_id: doctor.id, starts_at: slots[Math.min(1, slots.length - 1)], reason, share_record: true });
      if (arrives) await patient.post(`/appointments/${visit.id}/check-in`);
      did(`${name}: visit today${arrives ? ', in the waiting room' : ''}`);
    });
  }
}

// ── Pharmacies ────────────────────────────────────────────────────────────────────────────────

/** `once`: history, made one time. The others are made again when somebody has moved them on. */
const ORDERS = [
  { who: 'mona.patient', pharmacy: 'salma.pharmacist', note: 'لو سمحت كلمني قبل ما توصل', delivery: true, pay: 'proof', end: 'placed', payOk: WAITING },
  { who: 'mariam.patient', pharmacy: 'salma.pharmacist', note: 'الدور التالت من غير أسانسير', delivery: true, pay: 'cash', end: 'pharmacist_verified' },
  { who: 'omar.patient', pharmacy: 'salma.pharmacist', note: 'هستلم بنفسي بعد الشغل', pay: 'cash', end: 'ready_for_pickup' },
  { who: 'fatma.patient', pharmacy: 'salma.pharmacist', note: 'سيب الطلب مع البواب', delivery: true, pay: 'card', end: 'out_for_delivery' },
  { who: 'ahmed.patient', pharmacy: 'salma.pharmacist', note: 'الجرس مش شغال', delivery: true, pay: 'cash', end: 'delivery_failed' },
  { who: 'mona.patient', pharmacy: 'salma.pharmacist', note: 'شكرًا ليكم', delivery: true, pay: 'card', end: 'delivered', once: true },
  { who: 'mariam.patient', pharmacy: 'salma.pharmacist', note: 'محتاجة فاتورة', pay: 'accepted', end: 'delivered', dispute: true, once: true },
  { who: 'ahmed.patient', pharmacy: 'salma.pharmacist', note: 'طلب بالغلط', pay: 'cash', end: 'cancelled', once: true },
  { who: 'omar.patient', pharmacy: 'amr.pharmacist', note: 'هعدي عليكم بكرة', pay: 'cash', end: 'placed' },
  { who: 'mona.patient', pharmacy: 'amr.pharmacist', note: 'استلام من الفرع', pay: 'cash', end: 'delivered', once: true },
  { who: 'ahmed.patient', pharmacy: 'khaled.pharmacist', note: 'هعدي عليكم بالليل', pay: 'cash', end: 'placed' },
  { who: 'fatma.patient', pharmacy: 'khaled.pharmacist', note: 'استلام من الفرع', pay: 'cash', end: 'delivered', once: true },
  { who: 'mariam.patient', pharmacy: 'rania.pharmacist', note: 'هعدي عليكم الصبح', pay: 'cash', end: 'placed' },
  { who: 'omar.patient', pharmacy: 'rania.pharmacist', note: 'استلام من الفرع', pay: 'cash', end: 'delivered', once: true },
  { who: 'fatma.patient', pharmacy: 'dina.pharmacist', note: 'هعدي عليكم العصر', pay: 'cash', end: 'placed' },
  { who: 'mariam.patient', pharmacy: 'dina.pharmacist', note: 'استلام من الفرع', pay: 'cash', end: 'delivered', once: true },
];
/** What the manager and the employee dispensed themselves. Dr. Karim writes each prescription first. */
const DISPENSED = [
  { who: 'mona.patient', pharmacy: 'salma.pharmacist', packer: 'hany.manager', note: 'علاج الحموضة من روشتة د. كريم', delivery: true, pay: 'cash', end: 'delivered', once: true,
    rx: { complaint: 'حموضة بعد الأكل', icd10: 'K21.9', drug_id: 'drug-omeprazole-20', dose: '20 mg', frequency: 'once_daily', days: 14, unit: 'capsule', quantity: 14, how: 'قبل الفطار بنص ساعة' } },
  { who: 'mona.patient', pharmacy: 'salma.pharmacist', packer: 'mai.staff', note: 'علاج الحساسية من روشتة د. كريم', delivery: true, pay: 'card', end: 'delivered', once: true,
    rx: { complaint: 'عطس ورشح مع تغيير الجو', icd10: 'J30.4', drug_id: 'drug-cetirizine-10', dose: '10 mg', frequency: 'at_bedtime', days: 10, unit: 'tablet', quantity: 10, how: 'قبل النوم' } },
];
/** Sold without a prescription and fine for all five patients. */
const SHELF = ['drug-paracetamol-500', 'drug-cetirizine-10'];

async function order(o, patient, worker, packer) {
  const { pharmacy } = await worker.get('/pharmacy/settings');
  const mine = (await patient.get('/orders')).data.filter((x) => x.pharmacy.id === pharmacy.id && x.note === o.note);
  if (mine.some((x) => x.status === o.end && (!o.payOk || o.payOk.includes(x.payment?.status))) || (o.once && mine.length > 0)) return;

  const cart = async (items) => {
    const body = { pharmacy_id: pharmacy.id, fulfilment: o.delivery ? 'delivery' : 'pickup', district: o.delivery ? PATIENTS[o.who].profile.address.district : null, items };
    const quote = await patient.post('/orders/quote', body);
    return { body, quote };
  };
  const { data: shelf } = await patient.get(`/pharmacies/${pharmacy.id}/catalog?limit=60`);
  const can = shelf.filter((d) => d.available >= 2 && !d.requires_prescription);
  const picked = [...SHELF.flatMap((id) => can.find((d) => d.drug_id === id) ?? []), ...can.filter((d) => !SHELF.includes(d.drug_id))].slice(0, 2);
  if (picked.length === 0) throw new Error('nothing on the shelf');
  const simple = picked.map((d, n) => ({ drug_id: d.drug_id, quantity: n === 0 ? 2 : 1 }));
  let { body, quote } = await cart(simple);
  if (o.rx) {
    const i = (await patient.get(`/orders/prefill?pharmacy_id=${pharmacy.id}`)).items.find((x) => x.prescription_id === o.rx.id);
    ({ body, quote } = await cart([{ drug_id: i.drug_id, quantity: i.packs, prescription_item_id: i.prescription_item_id }]));
  }
  if (!quote.can_order) throw new Error(`cannot order: ${quote.problem}`);
  const profile = PATIENTS[o.who].profile;
  const method = { card: 'FALLBACK_GATEWAY', cash: 'CASH' }[o.pay] ?? 'INSTAPAY';
  const placed = await patient.post('/orders', {
    ...body, note: o.note, method, ...(method === 'FALLBACK_GATEWAY' ? { channel: 'card' } : {}),
    delivery: o.delivery ? { address: profile.address, phone: profile.backup_contact.phone, note: o.note } : null,
  });
  const id = placed.order.id;
  await settle(patient, worker, placed.payment, o.pay);

  const act = (what, b) => worker.post(`/pharmacy/orders/${id}/${what}`, b);
  const now = () => worker.get(`/pharmacy/orders/${id}`);
  const until = ['placed', 'pharmacist_verified', 'ready_for_pickup', 'out_for_delivery', 'delivery_failed', 'delivered'].indexOf(o.end);
  if (o.end === 'cancelled') await patient.post(`/orders/${id}/cancel`, { reason: 'غيرت رأيي' });
  if (until >= 1) {
    const x = await now();
    await act('verify', { version: x.version, approved_keys: x.items.filter((i) => i.needs_approval).map((i) => i.key) });
  }
  if (until >= 2) await packer.post(`/pharmacy/orders/${id}/pack`, { version: (await now()).version });
  if (until >= 3 && o.delivery) await act('dispatch', { courier_name: 'حسام المندوب', courier_phone: '+201001112288' });
  if (o.end === 'delivery_failed') await act('result', { result: 'unreachable', note: 'محدش رد على الباب', retry_at: new Date(Date.now() + 5 * 3_600_000).toISOString() });
  if (o.end === 'delivered') {
    const bill = await patient.get(`/payments/${placed.payment.id}`);
    await act('result', { result: 'delivered', ...(bill.remaining_egp > 0 ? { cash_egp: bill.remaining_egp } : {}) });
  }
  if (o.dispute) await patient.post(`/payments/${placed.payment.id}/dispute`, { category: 'item_problem', reason: 'علبة من الاتنين وصلت مفتوحة' });
  did(`${o.who} -> ${o.pharmacy}: order, ${o.end}`);
}

async function dispense(o, doctor, patient, worker, packer) {
  if ((await packer.get('/pharmacy/dispensations?limit=5')).data.length > 0) return;
  if (!(await doctor.get('/doctor/patients?limit=100')).data.some((p) => p.patient_id === patient.id)) return void console.log(`  - ${o.packer}: no dispensing history; run demo:journey first`);
  const { rx } = o;
  const visit = await doctor.post(`/doctor/patients/${patient.id}/encounters`, { encounter_type: 'outpatient', facility_id: 'fac-cairo-clinic-01', chief_complaint: rx.complaint });
  await doctor.post(`/doctor/encounters/${visit.id}/diagnoses`, { icd10_code: rx.icd10, is_primary: true, add_to_problem_list: false, is_chronic: false });
  const items = [{ client_key: 'a', drug_id: rx.drug_id, dose: rx.dose, route: 'oral', frequency: rx.frequency, duration_days: rx.days, quantity: rx.quantity, quantity_unit: rx.unit, instructions: rx.how, substitution_allowed: true }];
  // No overrides: if the safety check objects, this stops here.
  const written = await doctor.post('/prescriptions', { patient_id: patient.id, encounter_id: visit.id, items, overrides: [] });
  await order({ ...o, rx: { ...rx, id: written.id } }, patient, worker, packer);
}

async function fillShifts(manager, pharmacist, staff) {
  const { data } = await manager.get('/pharmacy/shifts');
  if (!data.some((s) => s.date > today)) {
    for (const n of [1, 2, 3]) {
      await manager.post('/pharmacy/shifts', { staff_id: pharmacist.id, date: dayFromNow(n), name: 'morning' });
      await manager.post('/pharmacy/shifts', { staff_id: staff.id, date: dayFromNow(n), name: 'evening' });
    }
    did('pharmacy: shifts of the next three days');
  }
  // One finished shift with a note for the next person, and one that is open, so that cash has a drawer.
  if (!data.some((s) => s.staff.id === staff.id && s.date === today)) {
    await staff.post('/pharmacy/shifts/clock-in', { name: 'morning', opening_cash_egp: 300 });
    await staff.post('/pharmacy/shifts/clock-out', { counted_cash_egp: 300, notes: 'فيه تحويل مستني تأكيد، والتلاجة اتراجعت.' });
    did('pharmacy: a finished shift with a handover note');
  }
  if (!(await pharmacist.get('/pharmacy/shifts')).current) {
    await pharmacist.post('/pharmacy/shifts/clock-in', { name: 'evening', opening_cash_egp: 500 });
    did('pharmacy: an open shift');
  }
}

// ── Everybody who works here ──────────────────────────────────────────────────────────────────

const STAFF = [
  ['karim.doctor', 'Dr. Karim Ahmed Samy'], ['nadia.cardio', 'Dr. Nadia Mohamed El-Mansoury'], ['sherif.peds', 'Dr. Sherif Khaled El-Shafei'], ['heba.neuro', 'Dr. Heba Tarek El-Khatib'],
  ['youssef.ortho', 'Dr. Youssef Ibrahim Fahmy'], ['noha.secretary', 'Noha Mahmoud Abdallah'], ['heba.secretary', 'Heba Saeed Fouad'], ['salma.pharmacist', 'Dr. Salma Ibrahim Hussein'],
  ['amr.pharmacist', 'Dr. Amr Mostafa El-Gendy'], ['rania.pharmacist', 'Dr. Rania Adel Sadek'], ['khaled.pharmacist', 'Dr. Khaled Samir Roshdy'], ['dina.pharmacist', 'Dr. Dina Hesham Kamel'],
  ['hany.manager', 'Dr. Hany Fathy Gerges'], ['mai.staff', 'Mai Ashraf El-Sayed'], ['tarek.paramedic', 'Tarek Mahmoud'], ['mostafa.ems', 'Mostafa Saeed'], ['sara.ems', 'Sara Ali'], ['admin', 'System Administrator'],
];

async function fillStaffProfile(person, english, n) {
  const now = await person.get('/me/profile');
  const number = String(n + 1).padStart(2, '0');
  const want = {
    full_name_en: english, phone: `+2010011133${number}`, address: address('01', String((n % 9) + 1).padStart(2, '0'), 'شارع التحرير', String(n + 10), 'قدام الميدان'),
    backup_contact: relative('قريب تجريبي', 'sibling', `+2010011144${number}`),
  };
  const missing = Object.fromEntries(Object.entries(want).filter(([k]) => now[k] === null));
  if (Object.keys(missing).length === 0) return;
  await person.put('/me/profile', missing);
  did(`${person.name}: profile`);
}

// ── Run ───────────────────────────────────────────────────────────────────────────────────────

console.log(`\nSmartHealth demo day ${today} -> ${API}\n`);
const names = [...Object.keys(PATIENTS), ...STAFF.map(([n]) => n)];
const people = Object.fromEntries((await Promise.all(names.map((n) => signIn(n)))).map((p) => [p.name, p]));
const doctors = ['karim.doctor', 'nadia.cardio', 'heba.neuro', 'youssef.ortho'];
const deskOf = (doctor) => (doctor === 'karim.doctor' ? people['noha.secretary'] : people[doctor]);

console.log('Patients and profiles');
await Promise.all([
  ...Object.keys(PATIENTS).map((n) => fillPatient(people[n])),
  ...STAFF.map(([n, english], i) => part(`${n} profile`, () => fillStaffProfile(people[n], english, i))),
]);

console.log('Clinics');
await part('today from the app', () => todayFromTheApp(people['karim.doctor'], people));
await Promise.all([
  ...doctors.map((d) => fillClinic(people[d], deskOf(d))),
  ...Object.keys(FORMULARY).map((d) => part(`${d} medicine list`, () => fillFormulary(people[d]))),
]);
for (const b of BOOKINGS) await part(`${b.who} -> ${b.doctor}`, () => book(b, people[b.who], people[b.doctor], deskOf(b.doctor)));

console.log('Pharmacies');
await part('shifts', () => fillShifts(people['hany.manager'], people['salma.pharmacist'], people['mai.staff']));
for (const o of ORDERS) await part(`${o.who} -> ${o.pharmacy}`, () => order(o, people[o.who], people[o.pharmacy], people[o.pharmacy]));
for (const o of DISPENSED) await part(`${o.packer} dispensing`, () => dispense(o, people['karim.doctor'], people[o.who], people[o.pharmacy], people[o.packer]));
await part('fraud report', async () => {
  if ((await people.admin.get('/admin/security-flags')).data.length > 0) return;
  await people['salma.pharmacist'].post('/pharmacy/prescriptions/report-fraud', { failure_type: 'suspected_forgery', reason: 'بلاغ تجريبي: روشتة ورق بختم مش واضح' });
  did('administrator: a report about a doubtful prescription');
});

console.log(`\n${added} added, ${problems.length} problems.`);
for (const p of problems) console.log(`  ! ${p}`);
if (problems.length > 0) process.exitCode = 1;
