/**
 * Takes the numbered pictures and the short silent films of the page guides from the running site.
 *   npx tsx scripts/record-guides.ts [ar|en] [guide id ...]
 * Needs the three local servers (AGENTS.md), `npm run demo:journey -w backend-api` with DEMO_FORCE=1, Chrome and ffmpeg.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { chromium, type BrowserContext, type Page } from '@playwright/test';
import { as, signedPrescription } from '../e2e/api';
import { DEMO_PASSWORD, digits } from '../e2e/helpers';
import pages from '../lib/guides/pages.json';

const [localeArg, ...only] = process.argv.slice(2);
const locale = localeArg === 'en' ? 'en' : 'ar';
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const prefix = locale === 'en' ? '/en' : '';
const SIZE = { width: 1180, height: 740 };
const FPS = 10;
const OUT = 'public/guides';
mkdirSync(`${OUT}/images`, { recursive: true });
mkdirSync(`${OUT}/videos`, { recursive: true });

type Guide = (typeof pages)[number];
type Who = 'guest' | 'patient' | 'doctor' | 'pharmacist' | 'paramedic' | 'admin' | 'pending' | 'secretary' | 'manager';
const EMAIL: Record<string, string> = {
  patient: 'mona.patient@smarthealth.eg', doctor: 'karim.doctor@smarthealth.eg', pharmacist: 'khaled.pharmacist@smarthealth.eg',
  paramedic: 'tarek.paramedic@smarthealth.eg', admin: 'admin@smarthealth.eg',
  secretary: 'noha.secretary@smarthealth.eg', manager: 'hany.manager@smarthealth.eg',
};

const browser = await chromium.launch({ channel: 'chrome' });
const open = new Map<Who, { context: BrowserContext; page: Page }>();

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto(`${BASE}${prefix}/login`);
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(DEMO_PASSWORD);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 30_000 });
}

async function pageOf(who: Who): Promise<Page> {
  const known = open.get(who);
  if (known) return known.page;
  const context = await browser.newContext({ viewport: SIZE, locale: locale === 'en' ? 'en-US' : 'ar-EG', serviceWorkers: 'block' });
  const page = await context.newPage();
  open.set(who, { context, page });
  if (who === 'pending') {
    const email = `guide.${Date.now()}.${locale}@example.test`;
    const res = await fetch('http://localhost:4000/v1/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Client': 'web/1.0.0' },
      body: JSON.stringify({ role: 'pharmacist', email, phone: `010${digits(8)}`, password: DEMO_PASSWORD, confirm_password: DEMO_PASSWORD, full_name: 'نور محمد (تجربة)', date_of_birth: '1990-05-20', sex: 'female', license_number: `EG-PH-${digits(5)}`, accept_terms: true }),
    });
    if (!res.ok) throw new Error(`register ${res.status} ${await res.text()}`);
    await signIn(page, email);
  } else if (who !== 'guest') {
    await signIn(page, EMAIL[who]!);
  }
  return page;
}

/** An order, a payment that waits for its transfer, a receipt and somebody in the queue, for the pages that show one. */
type Samples = { order: string; payment: string; receipt: string; unpaid: string; cash: string };
/** Shared by the Arabic and the English run, because a patient may hold only three visits at a time. */
const SAMPLES = `${process.env.CLAUDE_JOB_DIR ?? '.'}/tmp/guide-samples.json`;
let samples: Promise<Samples> | undefined;
async function makeSamples(): Promise<Samples> {
  if (existsSync(SAMPLES)) return JSON.parse(readFileSync(SAMPLES, 'utf8')) as Samples;
  const [mona, noha, karim] = await Promise.all([as(EMAIL.patient!), as(EMAIL.secretary!), as(EMAIL.doctor!)]);
  const send = (call: typeof mona, path: string, body: unknown = {}) => call('POST', path, body, { 'Idempotency-Key': crypto.randomUUID() });
  const doctor = (await karim('GET', '/v1/me')).id as string;
  const { days } = await mona('GET', `/v1/doctors/${doctor}/slots?days=14`);
  const free = (days as { slots: string[] }[]).flatMap((d) => d.slots);
  const held = (await mona('GET', '/v1/appointments')).data as { id: string; status: string }[];
  for (const a of held.filter((x) => x.status === 'booked')) await mona('POST', `/v1/appointments/${a.id}/cancel`, {}, { 'Idempotency-Key': crypto.randomUUID() });
  const book = (starts_at: string) => send(mona, '/v1/appointments', { doctor_id: doctor, starts_at });
  const pay = async (starts_at: string, method: string) => {
    const visit = await book(starts_at);
    return send(mona, '/v1/payments', { subject_type: 'appointment', subject_id: visit.id, method });
  };
  const payment = await pay(free.at(-1)!, 'INSTAPAY');
  const unpaid = await book(free.at(-3)!);
  const cash = await pay(free.at(-2)!, 'CASH');
  await send(noha, `/v1/desk/payments/${cash.id}/collect`, { amount_egp: cash.due_egp });
  const { receipt } = await mona('GET', `/v1/payments/${cash.id}/receipt`);
  await send(noha, '/v1/clinic/queue/walk-ins', { name: 'سعاد محمود', visit_type: 'new' }).catch(() => undefined);
  const shop = { pharmacy_id: 'fac-cairo-pharm-01', fulfilment: 'pickup', district: null, items: [] as object[] };
  const { data } = await mona('GET', `/v1/pharmacies/${shop.pharmacy_id}/catalog?query=adolor`);
  shop.items = [{ drug_id: data[0].drug_id, quantity: 1, prescription_item_id: null }];
  const quote = await send(mona, '/v1/orders/quote', shop);
  const { order } = await send(mona, '/v1/orders', { ...shop, method: 'CASH', expected_total_egp: quote.total_egp, delivery: null });
  const made = { order: order.id as string, payment: payment.id as string, receipt: new URL(receipt.verify_url).pathname, unpaid: unpaid.id as string, cash: cash.id as string };
  writeFileSync(SAMPLES, JSON.stringify(made));
  return made;
}

const whoOf = (g: Guide): Who => {
  if (g.id === 'not-authorized') return 'patient';
  if (g.id === 'pending') return 'pending';
  if (g.id === 'emergency-card') return 'patient';
  if (g.match.startsWith('/print')) return 'doctor';
  const portal = /^\/(patient|doctor|pharmacy|er|admin|desk)\b/.exec(g.match)?.[1];
  if (portal === 'desk') return 'secretary';
  if (portal === 'pharmacy' && !['pharmacy-home', 'pharmacy-rx', 'pharmacy-history'].includes(g.id)) return 'manager';
  return portal === 'pharmacy' ? 'pharmacist' : portal === 'er' ? 'paramedic' : ((portal ?? 'guest') as Who);
};

/** Brings the page of a guide on the screen, also those that need a patient or a prescription to exist. */
async function visit(page: Page, g: Guide): Promise<void> {
  const go = (path: string) => page.goto(`${BASE}${prefix}${path}`);
  const patientId = async () => {
    await go('/doctor/patients');
    const link = page.locator('main a[href*="/doctor/patients/"]').filter({ hasText: /SH-EG000102/ }).first();
    return (await link.getAttribute('href'))!.split('/').pop()!;
  };
  const sample = async () => (samples ??= makeSamples());
  if (g.id === 'order') await go(`/patient/orders/${(await sample()).order}`);
  else if (g.id === 'payment') await go(`/patient/payments/${(await sample()).payment}`);
  else if (g.id === 'receipt') await go((await sample()).receipt);
  else if (g.id === 'payment-callback') await go(`/payment/callback?pid=${(await sample()).cash}`);
  else if (g.id === 'verify-rx') await go(new URL((await signedPrescription()).verifyUrl).pathname);
  else if (g.id === 'cart') await go('/patient/pharmacies/fac-cairo-pharm-01');
  else if (g.id === 'pay-new') await go(`/patient/payments/new?type=appointment&id=${(await sample()).unpaid}`);
  else if (['orders', 'payments', 'desk', 'doctor-queue', 'money-desk', 'pharmacy-orders', 'admin-finance'].includes(g.id)) {
    await sample();
    await go(g.match.split('|')[0]!);
  } else if (g.id === 'pharmacy-rx') {
    const { token } = await signedPrescription();
    await go('/pharmacy');
    await page.locator('#pickup-token').fill(token);
    await page.locator('main button[type=submit]').click();
    await page.waitForURL(/\/pharmacy\/prescriptions\//);
  } else if (g.id === 'doctor-encounter') {
    await go(`/doctor/patients/${await patientId()}`);
    const visitLink = page.locator('main a[href*="/encounters/"]').first();
    await visitLink.waitFor({ timeout: 15_000 });
    await page.goto(BASE + (await visitLink.getAttribute('href'))!);
  } else if (g.match.startsWith('/doctor/patients/:id')) {
    await go(g.match.replace(':id', await patientId()));
  } else if (g.id === 'print') {
    await go('/doctor/prescriptions');
    const link = page.locator('main a[href*="/print/"]').first();
    await link.waitFor({ timeout: 15_000 });
    await page.goto(BASE + (await link.getAttribute('href'))!);
  } else {
    await go({ legal: '/terms', mfa: '/mfa/verify', 'not-authorized': '/admin', 'not-found': '/this-page-is-missing' }[g.id] ?? g.match.split('|')[0]!);
  }
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.locator('[data-testid^="holo"], .sh-holo-loader').first().waitFor({ state: 'detached', timeout: 8_000 }).catch(() => undefined);
  await page.evaluate(() => {
    document.querySelector('.firebase-emulator-warning')?.remove();
    document.documentElement.dataset.motion = 'reduced';
  });
  await page.waitForTimeout(900);
}

/** Runs in the page: draws the numbers and rings, or one spotlight with a pointer and a caption. */
const DRAW = `(() => {
  const old = document.getElementById('guide-drawing'); if (old) old.remove();
  const layer = document.createElement('div'); layer.id = 'guide-drawing';
  layer.style.cssText = 'position:absolute;inset:0;z-index:99999;pointer-events:none;font-family:inherit';
  document.body.append(layer);
  const find = (sel) => [...document.querySelectorAll(sel)].find((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; });
  const badge = (n) => { const e = document.createElement('div'); e.textContent = n; e.style.cssText = 'position:absolute;width:38px;height:38px;border-radius:99px;background:#F59E0B;color:#111827;font:800 21px/38px sans-serif;text-align:center;box-shadow:0 0 0 4px #fff,0 6px 18px #0008'; return e; };
  const clampTo = document.documentElement.clientWidth;
  const ring = (b, pad = 7) => { const e = document.createElement('div'); const x = Math.max(3, b.x - pad), w = Math.min(clampTo - 3, b.x + b.width + pad) - x; e.style.cssText = 'position:absolute;border:4px solid #F59E0B;border-radius:16px;left:' + x + 'px;top:' + (b.y - pad) + 'px;width:' + w + 'px;height:' + (b.height + 2 * pad) + 'px;box-sizing:border-box'; return e; };
  const place = (b) => ({ x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height });
  window.__guide = {
    numbers(targets) {
      const rtl = document.documentElement.dir === 'rtl'; let bottom = 0; const taken = [];
      targets.forEach((t, i) => { const el = find(t); if (!el) return; const b = place(el.getBoundingClientRect()); b.height = Math.min(b.height, 420);
        bottom = Math.max(bottom, b.y + b.height); const n = badge(i + 1); let y = Math.max(4, b.y - 20); const x = Math.min(clampTo - 44, Math.max(6, rtl ? b.x + b.width - 4 : b.x - 34));
        while (taken.some(([tx, ty]) => Math.abs(tx - x) < 40 && Math.abs(ty - y) < 40)) y += 42; taken.push([x, y]);
        n.style.left = x + 'px'; n.style.top = y + 'px'; layer.append(ring(b), n); });
      return bottom;
    },
    scene(target, text, n, all, from, part) {
      layer.replaceChildren(); layer.style.cssText = 'position:fixed;inset:0;z-index:99999;pointer-events:none;font-family:inherit';
      const el = target && find(target); const v = { w: innerWidth, h: innerHeight };
      const b = el ? el.getBoundingClientRect() : { x: v.w / 2, y: v.h / 2, width: 0, height: 0 };
      const box = { x: b.x, y: Math.max(8, b.y), width: b.width, height: Math.min(b.height, v.h - 150 - Math.max(8, b.y)) };
      const to = { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 60) };
      const at = { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
      if (el && part === 1) { const r = ring(box); r.style.boxShadow = '0 0 0 2000px rgba(3,7,18,.55)'; layer.append(r); }
      const c = document.createElement('div'); c.innerHTML = '<svg width="34" height="34" viewBox="0 0 24 24"><path d="M5 2l14 11h-7l4 8-3 1-4-8-4 5z" fill="#fff" stroke="#111827" stroke-width="1.6"/></svg>'; c.style.cssText = 'position:absolute;left:' + at.x + 'px;top:' + at.y + 'px'; layer.append(c);
      const cap = document.createElement('div'); cap.dir = document.documentElement.dir; cap.style.cssText = 'position:absolute;inset:auto 0 0 0;min-height:92px;display:flex;align-items:center;gap:18px;padding:16px 32px;background:#0B1220F2;color:#fff;font-size:25px;font-weight:700;line-height:1.5';
      if (n) { const k = badge(n); k.style.position = 'static'; k.style.flexShrink = '0'; cap.append(k); }
      const s = document.createElement('span'); s.textContent = text; cap.append(s); layer.append(cap);
      return to;
    },
    clear() { layer.remove(); },
  };
})()`;

async function picture(page: Page, g: Guide): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(DRAW);
  const bottom = (await page.evaluate((t) => (window as never as { __guide: { numbers(t: string[]): number } }).__guide.numbers(t), g.steps.map((s) => s.target))) ?? 0;
  const file = `${process.env.CLAUDE_JOB_DIR ?? '.'}/tmp/guide-${locale}.png`;
  const height = Math.min(1500, Math.max(SIZE.height, Math.ceil(bottom) + 40));
  await page.setViewportSize({ width: SIZE.width, height });
  await page.waitForTimeout(150);
  await page.screenshot({ path: file });
  await page.setViewportSize(SIZE);
  const made = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, '-vf', 'scale=1000:-2', '-c:v', 'libwebp', '-quality', '70', `${OUT}/images/${g.id}.${locale}.webp`]);
  if (made.status !== 0) throw new Error(made.stderr.toString());
  rmSync(file);
}

async function film(page: Page, g: Guide): Promise<void> {
  const target = `${OUT}/videos/${g.id}.${locale}.webm`;
  const encoder = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=880:-2', '-an', '-c:v', 'libvpx-vp9', '-crf', '42', '-b:v', '0', '-g', '60', '-row-mt', '1', '-cpu-used', '5', '-pix_fmt', 'yuv420p', target], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise<void>((resolve, reject) => encoder.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}`)))));
  const put = async (times: number) => {
    const frame = await page.screenshot({ type: 'jpeg', quality: 82 });
    for (let i = 0; i < times; i += 1) if (!encoder.stdin.write(frame)) await new Promise((r) => encoder.stdin.once('drain', r));
  };
  let from = { x: SIZE.width / 2, y: SIZE.height / 2 };
  const scene = (t: string, text: string, n: number, part: number) =>
    page.evaluate(
      (a) => (window as never as { __guide: { scene(...x: unknown[]): { x: number; y: number } } }).__guide.scene(a.t, a.text, a.n, a.all, a.from, a.part),
      { t, text, n, all: g.steps.length, from, part },
    );
  await page.evaluate(DRAW);
  await page.evaluate(() => window.scrollTo(0, 0));
  await scene('', g.intro[locale], 0, 0);
  await put(FPS * 2.5);
  for (const [i, s] of g.steps.entries()) {
    await page.evaluate((t) => [...document.querySelectorAll(t)].find((el) => el.getBoundingClientRect().height > 0)?.scrollIntoView({ block: 'center' }), s.target);
    for (const part of [0.25, 0.5, 0.75]) {
      await scene(s.target, s[locale], i + 1, part);
      await put(1);
    }
    from = await scene(s.target, s[locale], i + 1, 1);
    await put(Math.round(FPS * Math.max(3, s[locale].length / 16)));
  }
  encoder.stdin.end();
  await done;
}

const failed: string[] = [];
let bytes = 0;
for (const g of pages.filter((p) => only.length === 0 || only.includes(p.id))) {
  try {
    const page = await pageOf(whoOf(g));
    await visit(page, g);
    await picture(page, g);
    await film(page, g);
    const missing = await page.evaluate((t) => t.filter((sel) => ![...document.querySelectorAll(sel)].some((el) => el.getBoundingClientRect().height > 0)), g.steps.map((s) => s.target));
    bytes += statSync(`${OUT}/images/${g.id}.${locale}.webp`).size + statSync(`${OUT}/videos/${g.id}.${locale}.webm`).size;
    if (missing.length > 0) console.log(`${g.id}: not on the page: ${missing.join(' | ')}`);
  } catch (err) {
    failed.push(g.id);
    console.log(`${g.id}: FAILED ${(err as Error).message.split('\n')[0]}`);
  }
}
await browser.close();
console.log(`${locale}: ${Math.round(bytes / 1024)} KB, failed: ${failed.join(', ') || 'none'}`);
process.exit(failed.length > 0 ? 1 : 0);
