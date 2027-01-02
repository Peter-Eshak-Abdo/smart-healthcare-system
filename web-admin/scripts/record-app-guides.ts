/**
 * Takes the numbered pictures and the short silent films of the page guides of the patient site (the Flutter app).
 *   npx tsx scripts/record-app-guides.ts [ar|en] [guide id ...]
 * Needs the local API and emulators (AGENTS.md), the site built for them, `node scripts/serve-hosting.mjs 5050`, the
 * demo journey (`npm run demo:journey -w backend-api`), Chrome and ffmpeg. Pictures go into the app, films only on the site.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { as, signedPrescription } from '../e2e/api';
import { DEMO_PASSWORD } from '../e2e/helpers';
import guides from '../../mobile-app/assets/guides/pages.json';

const [langArg, ...only] = process.argv.slice(2);
const lang = langArg === 'en' ? 'en' : 'ar';
const SITE = process.env.E2E_PATIENT_SITE_URL ?? 'http://localhost:5050';
const PHONE = { width: 430, height: 860 };
const IMAGES = '../mobile-app/assets/guides/images';
const FILMS = '../mobile-app/web/guides/videos';
mkdirSync(IMAGES, { recursive: true });
mkdirSync(FILMS, { recursive: true });

const mail = (name: string) => `${name}@smarthealth.eg`;
const PATIENT = mail('mona.patient');
const MEDIC = mail('tarek.paramedic');
const PHARMACIST = mail('khaled.pharmacist');

/** The order, payments and visit that `record-guides.ts ar order` made for the demo patient. */
async function sample(kind: 'order' | 'payment' | 'unpaid' | 'paid', base: string): Promise<string> {
  if (kind !== 'paid') return base + JSON.parse(readFileSync(`${process.env.CLAUDE_JOB_DIR ?? '.'}/tmp/guide-samples.json`, 'utf8'))[kind];
  const { data } = await (await as(PATIENT))('GET', '/v1/payments');
  return base + data.find((p: { status: string }) => p.status === 'CONFIRMED').id;
}

/** Where each guide is, and who sees it. */
const PLACES: Record<string, [who: string | null, route: string | (() => Promise<string>)]> = {
  login: [null, '/login'],
  register: [null, '/register'],
  reset: [null, '/forgot-password'],
  terms: [null, '/terms'],
  privacy: [null, '/privacy'],
  settings: [null, '/settings'],
  status: [null, '/this-page-is-missing'],
  home: [PATIENT, '/p/home'],
  history: [PATIENT, '/p/history'],
  assistant: [PATIENT, '/p/assistant'],
  profile: [PATIENT, '/p/profile'],
  appointments: [PATIENT, '/p/appointments'],
  medicines: [PATIENT, '/p/medicines'],
  vision: [PATIENT, '/p/vision'],
  face: [PATIENT, '/p/face-enroll'],
  onboarding: [PATIENT, '/p/onboarding'],
  inbox: [PATIENT, '/notifications'],
  offline: [PATIENT, '/offline'],
  card: [PATIENT, '/card'],
  details: [PATIENT, '/me'],
  health: [PATIENT, '/p/health'],
  pharmacies: [PATIENT, '/p/pharmacies'],
  cart: [PATIENT, '/p/pharmacies/fac-cairo-pharm-01'],
  orders: [PATIENT, '/p/orders'],
  order: [PATIENT, () => sample('order', '/p/orders/')],
  payments: [PATIENT, '/p/payments'],
  'pay-new': [PATIENT, () => sample('unpaid', '/p/pay?type=appointment&id=')],
  payment: [PATIENT, () => sample('payment', '/p/payments/')],
  receipt: [PATIENT, () => sample('paid', '/p/receipt/')],
  'er-scan': [MEDIC, '/er/scan'],
  'er-profile': [MEDIC, async () => {
    const res = await (await as(MEDIC))('POST', '/v1/emergency/identify/manual', {
      id_document_type: 'national_id', id_document_number: '29605121234567', reason_code: 'unconscious',
    });
    return `/er/profile/${res.session.id}`;
  }],
  'rx-scan': [PHARMACIST, '/rx/scan'],
  'rx-dispense': [PHARMACIST, async () => {
    const [{ token }, call] = await Promise.all([signedPrescription(), as(PHARMACIST)]);
    const me = await call('GET', '/v1/me');
    const res = await call('POST', '/v1/pharmacy/prescriptions/verify', {
      mode: 'pickup_token', pickup_token: token, pharmacy_id: me.practitioner.active_facility_id ?? me.practitioner.facilities[0].id,
    });
    return `/rx/dispense/${res.prescription.id}?vid=${res.verification_id}`;
  }],
};

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const pages = new Map<string | null, Page>();

async function open(page: Page, route: string): Promise<void> {
  await page.goto('about:blank');
  await page.goto(`${SITE}/#${route}`);
  await page.locator('#sh-splash').waitFor({ state: 'detached', timeout: 60_000 });
  await page.evaluate(() => document.querySelector('.firebase-emulator-warning')?.remove());
}

async function pageOf(who: string | null): Promise<Page> {
  const known = pages.get(who);
  if (known) return known;
  const context = await browser.newContext({ viewport: PHONE, locale: lang === 'en' ? 'en-US' : 'ar-EG', serviceWorkers: 'block' });
  const page = await context.newPage();
  await open(page, `/${lang}/login`);
  await page.waitForTimeout(800); // the language is saved
  if (who) {
    await page.locator('flt-semantics-placeholder').evaluate((e: HTMLElement) => e.click());
    for (const [i, text] of [who, DEMO_PASSWORD].entries()) {
      const field = page.locator('flt-semantics input').nth(i);
      for (let tries = 0; tries < 8 && (await field.inputValue()) !== text; tries += 1) {
        await field.click();
        await page.keyboard.press('Control+A');
        await page.keyboard.type(text, { delay: 5 });
        await page.waitForTimeout(300);
      }
    }
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !location.hash.includes('login'), null, { timeout: 30_000 });
  }
  pages.set(who, page);
  return page;
}

const withGuide = (route: string, mode: string) => `${route}${route.includes('?') ? '&' : '?'}guide=${mode}`;
const ffmpeg = (args: string[]) => {
  const made = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
  if (made.status !== 0) throw new Error(made.stderr.toString());
};

/** Long pages get a taller picture, so that no number lies under the menu bar. */
const LONG: Record<string, number> = { details: 2300, cart: 2600, pharmacies: 1500, order: 1500, payment: 1700, receipt: 1300, home: 2200, medicines: 1500, settings: 2400 };

/** The page draws the numbers itself (`guide=picture`). */
async function picture(page: Page, id: string, route: string): Promise<void> {
  const file = `${process.env.CLAUDE_JOB_DIR ?? '.'}/tmp/app-guide-${lang}.png`;
  await page.setViewportSize({ width: PHONE.width, height: LONG[id] ?? 1150 });
  await open(page, withGuide(route, 'picture'));
  await page.waitForTimeout(2500);
  await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => undefined);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: file });
  await page.setViewportSize(PHONE);
  ffmpeg(['-i', file, '-c:v', 'libwebp', '-quality', '62', `${IMAGES}/${id}.${lang}.webp`]);
  rmSync(file);
}

/** Walks through the page's own tour and keeps each step on the screen long enough to read it. */
async function film(page: Page, id: string, route: string, texts: string[]): Promise<void> {
  const encoder = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '5', '-c:v', 'mjpeg', '-i', '-',
    '-an', '-c:v', 'libvpx-vp9', '-crf', '42', '-b:v', '0', '-g', '60', '-row-mt', '1', '-cpu-used', '5', '-pix_fmt', 'yuv420p',
    `${FILMS}/${id}.${lang}.webm`], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise<void>((resolve, reject) => encoder.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}`)))));
  const show = async (seconds: number) => {
    const frame = await page.screenshot({ type: 'jpeg', quality: 82 });
    for (let i = 0; i < seconds * 5; i += 1) if (!encoder.stdin.write(frame)) await new Promise((r) => encoder.stdin.once('drain', r));
  };
  await open(page, withGuide(route, 'tour'));
  await page.waitForTimeout(1700);
  await show(1.5);
  await page.waitForTimeout(1900);
  await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => undefined);
  for (const [i, text] of texts.entries()) {
    if (i > 0) await page.keyboard.press('PageDown');
    await page.waitForTimeout(350);
    await show(0.2);
    await page.waitForTimeout(650);
    await show(Math.max(3, text.length / 16));
  }
  encoder.stdin.end();
  await done;
}

const failed: string[] = [];
let bytes = 0;
const wanted = guides.filter((g) => only.length === 0 || only.includes(g.id)).sort((a, b) => `${PLACES[a.id]?.[0]}`.localeCompare(`${PLACES[b.id]?.[0]}`));
for (const g of wanted) {
  try {
    const [who, place] = PLACES[g.id]!;
    const page = await pageOf(who);
    const route = typeof place === 'string' ? place : await place();
    await picture(page, g.id, route);
    await film(page, g.id, route, g.steps.map((s) => s[lang]));
    bytes += statSync(`${IMAGES}/${g.id}.${lang}.webp`).size + statSync(`${FILMS}/${g.id}.${lang}.webm`).size;
  } catch (err) {
    failed.push(g.id);
    console.log(`${g.id}: FAILED ${(err as Error).message.split('\n')[0]}`);
  }
}
await browser.close();
console.log(`${lang}: ${Math.round(bytes / 1024)} KB, failed: ${failed.join(', ') || 'none'}`);
process.exit(failed.length > 0 ? 1 : 0);
