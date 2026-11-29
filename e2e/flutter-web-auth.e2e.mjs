#!/usr/bin/env node
/**
 * Browser E2E for the Flutter Web build: sign-in -> role screen -> reload keeps session -> sign-out.
 * Asserts on real network traffic (Firebase Identity Toolkit + backend /v1/me), so it works against
 * the real Firebase project or the emulators alike.
 *
 *   flutter build web --release --dart-define-from-file=<defines.json>   (API_BASE_URL -> backend)
 *   serve mobile-app/build/web on E2E_FLUTTER_URL (default http://localhost:5050)
 *   node e2e/flutter-web-auth.e2e.mjs
 */
import assert from 'node:assert/strict';
import process from 'node:process';
import { chromium } from 'playwright';

const URL_ = process.env.E2E_FLUTTER_URL ?? 'http://localhost:5050';
const PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'SmartHealth@2026!';
const ACCOUNTS = [
  ['mona.patient@smarthealth.eg', 'patient'],
  ['salma.pharmacist@smarthealth.eg', 'pharmacist'],
  ['tarek.paramedic@smarthealth.eg', 'paramedic'],
  ['karim.doctor@smarthealth.eg', 'doctor'],
];

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome', headless: true });
const results = [];

async function enableSemantics(page) {
  await page.waitForSelector('flt-semantics-placeholder, flt-glass-pane', { state: 'attached', timeout: 60_000 });
  await page.evaluate(() => {
    const el = document.querySelector('flt-semantics-placeholder');
    if (el) el.click();
  });
  await page.waitForTimeout(800);
}

for (const [email, role] of ACCOUNTS) {
  const ctx = await browser.newContext({ locale: 'ar-EG' });
  const page = await ctx.newPage();
  const problems = [];
  const me = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('response', (r) => {
    const u = r.url();
    if (u.includes('/v1/me')) me.push(r.status());
    if (u.includes('identitytoolkit') && r.status() >= 400) problems.push(`firebase ${r.status()}`);
    if (u.includes('/v1/') && r.status() >= 500) problems.push(`api ${r.status()} ${u}`);
  });
  page.on('requestfailed', (r) => {
    if (r.url().includes('/v1/')) problems.push(`requestfailed(CORS/network): ${r.url()}`);
  });
  try {
    await page.goto(URL_);
    await enableSemantics(page);
    const emailBox = page.getByRole('textbox', { name: 'البريد الإلكتروني' });
    await emailBox.waitFor({ timeout: 60_000 });
    await emailBox.fill(email);
    await page.getByRole('textbox', { name: 'كلمة السر' }).fill(PASSWORD);
    await page.getByRole('button', { name: 'دخول', exact: true }).click();
    await page.waitForResponse((r) => r.url().includes('/v1/me') && r.status() === 200, { timeout: 60_000 });
    await page.waitForTimeout(2500);
    const afterLogin = page.url();
    assert.ok(!/\/login$/.test(afterLogin), `still on login: ${afterLogin}`);

    // Reload: Firebase persists the session in IndexedDB; the app must not fall back to /login.
    me.length = 0;
    await page.reload();
    await enableSemantics(page);
    await page.waitForTimeout(4000);
    assert.ok(me.includes(200) || !/\/login$/.test(page.url()), `session lost after reload: ${page.url()}`);
    assert.ok(!/\/login$/.test(page.url()), `bounced to login after reload: ${page.url()}`);

    // Sign out (every role screen exposes it — tooltip/label "خروج" or similar).
    const signOut = page.getByRole('button', { name: /خروج|تسجيل الخروج/ }).first();
    if (await signOut.count()) {
      await signOut.click();
      await page.waitForURL(/#\/login$/, { timeout: 15_000 }).catch(() => undefined);
      assert.match(page.url(), /\/login$/, `not back on login after sign-out: ${page.url()}`);
      // Signed out for real: a protected deep link bounces to login.
      await page.goto(`${URL_}/#/p/home`);
      await page.waitForTimeout(2000);
      assert.match(page.url(), /\/login$/, `protected route reachable after sign-out: ${page.url()}`);
    } else {
      problems.push('no sign-out button found');
    }
    assert.deepEqual(problems, []);
    results.push(['PASS', `${role} ${email} -> ${afterLogin.replace(URL_, '')}`]);
  } catch (err) {
    await page.screenshot({ path: `flutter-${role}-fail.png` }).catch(() => undefined);
    results.push(['FAIL', `${role} ${email}: ${err.message.split('\n')[0]} ${problems.join(' | ')}`]);
  }
  await ctx.close();
}
await browser.close();
for (const [s, n] of results) console.log(`${s}  ${n}`);
const failed = results.filter(([s]) => s === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
