import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, expect, test } from '@playwright/test';
import { as, LIVE, newPatient, TEST_DOCTOR } from './api';
import { signIn } from './helpers';

/**
 * A real push message on the live portal, from the event to the notification of the system. The other tests hand the
 * message to the browser themselves. Needs the installed Chrome with a profile: a private window has no push.
 *
 *     E2E_REAL_PUSH=1 npx playwright test push-real      (with the live settings of AI_HANDOFF.md, section 7)
 */
test('a booking reaches a browser in which the site is closed', async () => {
  test.skip(!LIVE || !process.env.E2E_REAL_PUSH, 'only by hand, on the live site');
  test.setTimeout(240_000);
  const origin = process.env.E2E_WEB_BASE_URL!;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sh-push-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome', headless: false, baseURL: origin, locale: 'ar-EG', args: ['--window-position=-2400,0'],
    ignoreDefaultArgs: ['--disable-background-networking', '--disable-component-extensions-with-background-pages'],
  });
  try {
    await context.grantPermissions(['notifications'], { origin });
    const { email, call } = await newPatient();
    const page = await context.newPage();
    const saved = page.waitForResponse((r) => r.url().includes('/v1/notifications/') && r.request().method() === 'POST' && /push|token|device/.test(r.url()), { timeout: 90_000 });
    await signIn(page, email, '/patient');
    await page.getByTestId('notification-bell').first().click();
    const enable = page.getByTestId('enable-push');
    if (await enable.isVisible().catch(() => false)) await enable.click();
    expect((await saved).ok()).toBe(true);
    await page.goto('about:blank');

    const doctor = (await (await as(TEST_DOCTOR))('GET', '/v1/me')).id as string;
    const { days } = await call('GET', `/v1/doctors/${doctor}/slots?days=7`);
    const starts_at = (days as Array<{ slots: string[] }>).flatMap((d) => d.slots).at(-6)!;
    const visit = await call('POST', '/v1/appointments', { doctor_id: doctor, starts_at }, { 'Idempotency-Key': crypto.randomUUID() });

    await page.waitForTimeout(45_000); // the queue of messages is looked at every few seconds
    await page.goto('/terms');
    const shown = () =>
      page.evaluate(async () => {
        const all = await navigator.serviceWorker.getRegistrations();
        return (await Promise.all(all.map((r) => r.getNotifications()))).flat().map((n) => n.title);
      });
    await expect.poll(shown, { timeout: 60_000 }).not.toEqual([]);
    console.log('shown by the system:', await shown());
    await call('POST', `/v1/appointments/${visit.id ?? visit.appointment?.id}/cancel`, {}).catch(() => undefined);
  } finally {
    await context.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
});
