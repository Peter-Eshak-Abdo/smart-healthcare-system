import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { shot, VIEWPORTS } from './helpers';
import { as } from './api';

/**
 * Patient web portal on real data. Prerequisite: `npm run demo:journey -w backend-api` has built the
 * demo patient's history (visits, prescriptions dispensed / partially / cancelled, doctor access,
 * paramedic break-glass, contacts). After `--seed-lite` add DEMO_FORCE=1, because that data already holds one prescription.
 */
const PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'SmartHealth@2026!';

async function login(page: Page) {
  await page.goto('/login');
  await page.locator('#login-email').fill('mona.patient@smarthealth.eg');
  await page.locator('#login-password').fill(PASSWORD);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await page.waitForURL(/\/patient$/);
  // A dose of the demo patient may be due just now: the reminder covers the page until it is answered.
  const later = page.getByRole('button', { name: 'فكّرني بعدين', exact: true });
  await page.addLocatorHandler(later, () => later.first().click(), { noWaitAfter: true });
}

test.describe.configure({ mode: 'serial' });

for (const device of ['desktop', 'mobile'] as const) {
  test.describe(device, () => {
    test.use({ viewport: VIEWPORTS[device] });

    test('overview shows the real medical record', async ({ page }) => {
      await login(page);
      await expect(page.getByTestId('patient-mrn')).toHaveText(/^SH-[0-9A-HJKMNP-TV-Z]{8}$/);
      await expect(page.getByTestId('blood-type')).toContainText('O+');
      const allergies = page.getByTestId('allergy-list');
      await expect(allergies).toContainText('البنسلين');
      await expect(allergies).toContainText('فول سوداني');
      await expect(allergies).not.toContainText('CLS-');
      await expect(page.getByTestId('current-meds')).toContainText('Glucophage');
      await expect(page.getByTestId('critical-info')).toContainText('I10');
    });

    test('prescriptions: statuses, details and a pickup QR behind step-up', async ({ page }) => {
      await login(page);
      await page.goto('/patient/prescriptions');
      const statuses = page.getByTestId('rx-status');
      await expect(statuses.first()).toBeVisible();
      const all = await page.locator('[data-testid="rx-status"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-status')));
      expect(all).toEqual(expect.arrayContaining(['partially_dispensed', 'dispensed', 'cancelled']));

      const partial = page.locator('li[data-testid^="rx-RX-"]', { has: page.locator('[data-status="partially_dispensed"]') }).first();
      await partial.getByRole('button', { name: 'التفاصيل' }).click();
      await expect(partial.getByTestId('rx-details')).toContainText('Lipitor');
      await expect(partial.getByTestId('rx-details')).toContainText('صيدلية');

      await partial.getByTestId('pickup-button').click();
      await expect(page.getByTestId('step-up-dialog')).toBeVisible();
      await page.locator('#stepup-password').fill(PASSWORD);
      await page.getByTestId('step-up-confirm').click();
      await expect(page.getByTestId('pickup-qr').locator('img')).toBeVisible({ timeout: 30_000 });
      // Visible is not enough: a pharmacy can only scan it when nothing lies on top of any corner.
      const covered = await page.getByTestId('pickup-qr').locator('img').evaluate((img) => {
        const { left, right, top, bottom } = img.getBoundingClientRect();
        return [[left + 9, top + 9], [right - 9, top + 9], [left + 9, bottom - 9], [right - 9, bottom - 9]].filter(
          ([x, y]) => document.elementFromPoint(x!, y!) !== img,
        ).length;
      });
      expect(covered).toBe(0);
      await shot(page, `web-patient-pickup-${device}`);
    });

    test('history and who-opened-my-record are populated', async ({ page }) => {
      await login(page);
      await page.goto('/patient/history');
      await expect(page.getByTestId('visit').first()).toBeVisible();
      expect(await page.getByTestId('visit').count()).toBeGreaterThanOrEqual(2);
      await expect(page.getByTestId('history-page')).toContainText('I10');

      await page.goto('/patient/access');
      await expect(page.getByTestId('grant').first()).toContainText('كريم');
      await expect(page.getByTestId('access-log')).toContainText('دخول طوارئ');
    });

    test('emergency contacts: add then delete', async ({ page }) => {
      await login(page);
      await page.goto('/patient/contacts');
      const name = `جهة اختبار ${Date.now() % 10000}`;
      await page.locator('#contact-name').fill(name);
      await page.locator('#contact-phone').fill('01112223344');
      await page.locator('#contact-relationship').selectOption('friend');
      await page.getByTestId('contact-add').click();
      const row = page.getByTestId('contact').filter({ hasText: name });
      await expect(row).toContainText('+201112223344');
      await row.getByRole('button', { name: 'امسح' }).click();
      await row.getByRole('button', { name: 'امسح' }).click();
      await expect(page.getByTestId('contact').filter({ hasText: name })).toHaveCount(0);
    });

    test('booking: a time that somebody else takes first is refused and explained', async ({ page }) => {
      const other = await as('ahmed.patient@smarthealth.eg');
      let taken: string | undefined;
      await login(page);
      await page.goto('/patient/appointments');
      await page.getByTestId('doctor-query').fill('كريم');
      await page.getByTestId('doctor-result').first().click();
      await page.getByTestId('slot').last().click();
      await page.route('**/v1/appointments', async (route) => {
        if (route.request().method() === 'POST' && !taken) {
          const { doctor_id, starts_at } = route.request().postDataJSON() as { doctor_id: string; starts_at: string };
          taken = (await other('POST', '/v1/appointments', { doctor_id, starts_at, share_record: false }, { 'Idempotency-Key': randomUUID() })).id as string;
        }
        await route.continue();
      });
      const answer = page.waitForResponse((r) => r.url().endsWith('/v1/appointments') && r.request().method() === 'POST');
      await page.getByTestId('confirm-booking').click();
      expect((await answer).status()).toBe(409);
      const alert = page.getByRole('alert').filter({ hasText: /\S/ }).first();
      await expect(alert).toBeVisible();
      await alert.scrollIntoViewIfNeeded();
      await shot(page, `web-booking-taken-${device}`);
      await other('POST', `/v1/appointments/${taken}/cancel`, {});
    });

    test('AI assistant answers, and a red flag triggers the 123 takeover', async ({ page }) => {
      await login(page);
      await page.goto('/patient/assistant');
      // Hold the answer back for a moment, so that the waiting state is really seen.
      await page.route('**/v1/assistant/sessions/*/messages', async (route) => {
        await new Promise((done) => setTimeout(done, 2_500));
        await route.continue();
      });
      await page.locator('#assistant-input').fill('عندي صداع خفيف من امبارح');
      await page.getByTestId('assistant-send').click();
      if (await page.getByTestId('assistant-consent').isVisible({ timeout: 5_000 }).catch(() => false)) {
        await page.getByTestId('assistant-consent-accept').click();
      }
      await expect(page.getByTestId('assistant-reply')).toHaveCount(0);
      await shot(page, `web-assistant-thinking-${device}`);
      await expect(page.getByTestId('assistant-reply').first()).toBeVisible({ timeout: 60_000 });
      await shot(page, `web-assistant-reply-${device}`);

      await page.locator('#assistant-input').fill('chest pain and sweating right now');
      await page.getByTestId('assistant-send').click();
      await expect(page.getByTestId('assistant-emergency')).toContainText('123', { timeout: 60_000 });
      await shot(page, `web-assistant-emergency-${device}`);
    });
  });
}
