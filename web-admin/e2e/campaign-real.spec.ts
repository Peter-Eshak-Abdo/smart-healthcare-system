import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, expect, test } from '@playwright/test';
import { cert, deleteApp, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { LIVE, newPatient } from './api';
import { DEMO_PASSWORD } from './helpers';

/**
 * A campaign of the Firebase console on the open patient site, as a line and as a card. Only the browser of this test
 * gets it: a message to a group would reach everybody.
 *
 *     E2E_REAL_PUSH=1 E2E_FIREBASE_ADMIN_ENV=<path of backend-api/.env> npx playwright test campaign-real
 *     (with the live settings of AI_HANDOFF.md, section 7; E2E_APP_BASE_URL may be a local build with live values)
 */
const APP = process.env.E2E_APP_BASE_URL ?? '';
const ADMIN = process.env.E2E_FIREBASE_ADMIN_ENV;

function admin() {
  const text = fs.readFileSync(ADMIN!, 'utf8');
  const get = (key: string) => (new RegExp(`^${key}=(.*)$`, 'm').exec(text)?.[1] ?? '').trim().replace(/^["']|["',;]+$/g, '');
  return initializeApp({
    credential: cert({ projectId: get('FIREBASE_PROJECT_ID'), clientEmail: get('FIREBASE_CLIENT_EMAIL'), privateKey: get('FIREBASE_PRIVATE_KEY').replace(/\\n/g, '\n') }),
  });
}

test('a campaign shows while the patient site is open', async () => {
  test.skip(!LIVE || !process.env.E2E_REAL_PUSH || !ADMIN, 'only by hand, on the live site');
  test.setTimeout(170_000);
  const firebase = admin();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sh-campaign-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome', headless: false, locale: 'ar-EG', args: ['--window-position=-2400,0'],
    ignoreDefaultArgs: ['--disable-background-networking', '--disable-component-extensions-with-background-pages'],
  });
  try {
    await context.grantPermissions(['notifications'], { origin: new URL(APP).origin });
    const { email } = await newPatient();
    const page = await context.newPage();
    if (new URL(APP).hostname === 'localhost') {
      // The live API answers only its own sites; the test fetches for the local build.
      await page.route(/vercel\.app\/v1\//, async (route) => {
        const headers = { 'access-control-allow-origin': new URL(APP).origin, 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': '*' };
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        const own = Object.entries(route.request().headers()).filter(([name]) => name !== 'origin' && name !== 'referer');
        const answer = await route.fetch({ headers: Object.fromEntries(own) });
        return route.fulfill({ response: answer, headers: { ...answer.headers(), ...headers } });
      });
    }
    const linked = page.waitForResponse((r) => r.url().endsWith('/push-tokens') && r.request().method() === 'PUT', { timeout: 100_000 });
    await page.goto(`${APP}/#/login`);
    await page.waitForSelector('#sh-splash', { state: 'detached', timeout: 60_000 });
    await page.locator('flt-semantics-placeholder').evaluate((e: HTMLElement) => e.click());
    for (const [i, text] of [email, DEMO_PASSWORD].entries()) {
      const field = page.locator('input').nth(i);
      await expect(async () => {
        await field.click();
        await page.keyboard.press('Control+A');
        await page.keyboard.type(text, { delay: 5 });
        await expect(field).toHaveValue(text, { timeout: 2000 });
      }).toPass({ timeout: 30_000 });
    }
    await page.keyboard.press('Enter');
    const answer = await linked;
    expect(answer.ok()).toBe(true);
    const { token } = answer.request().postDataJSON() as { token: string };
    await page.waitForTimeout(3000);

    const send = (title: string, data: Record<string, string>) =>
      getMessaging(firebase).send({ token, notification: { title, body: 'رسالة تجربة' }, data });
    const text = page.locator('flt-semantics-host');
    await send('سطر الحملة', {});
    await expect(text).toContainText('سطر الحملة', { timeout: 30_000 });
    await send('كارت الحملة', { show: 'card', route_mobile: '/p/medicines' });
    await expect(text).toContainText('كارت الحملة', { timeout: 30_000 });
    await page.screenshot({ path: path.join(os.tmpdir(), 'sh-campaign-card.png') });
    await page.getByRole('button', { name: 'افتح', exact: true }).last().click();
    // Opened on top of the page before, so the address stays.
    await expect(text).toContainText('ضيف ميعاد دواء', { timeout: 20_000 });
    await expect(text).not.toContainText('كارت الحملة');
  } finally {
    await context.close();
    fs.rmSync(profile, { recursive: true, force: true });
    await deleteApp(firebase);
  }
});
