import crypto from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { as, newPatient, signedPrescription, TEST_DOCTOR } from './api';
import { shot, sidewaysScroll, signIn, VIEWPORTS, watch } from './helpers';

/** Release 1.5.0: emergency card, calls, role icon, follow-up rule, payment return, measurements, public check, voice, sign-ins. */
const open = async (browser: Browser, viewport: { width: number; height: number }): Promise<Page> =>
  (await browser.newContext({ viewport, locale: 'ar-EG' })).newPage();
const fits = async (page: Page) => expect(await sidewaysScroll(page)).toBeLessThanOrEqual(2);
const icon = (page: Page) => page.locator('link[rel~="icon"][type="image/svg+xml"]').first();
/** A small real picture: the server looks at the first bytes of a file, not at its name. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** A speech service that answers at once; the real one needs a microphone and the internet. */
const fakeVoice = () => {
  class Service {
    lang = '';
    onresult: ((e: unknown) => void) | null = null;
    onend: (() => void) | null = null;
    onerror = null;
    start() {
      (window as unknown as { heardIn: string }).heardIn = this.lang;
      setTimeout(() => this.onresult?.({ results: [Object.assign([{ transcript: 'عندي صداع من امبارح' }], { isFinal: true })] }), 200);
      setTimeout(() => this.onend?.(), 900);
    }
    stop() { this.onend?.(); }
    abort() {}
  }
  Object.assign(window, { SpeechRecognition: Service, webkitSpeechRecognition: Service });
};

/** One patient for the tests that only add something: the API allows ten sign-ups a minute from one address. */
let shared: ReturnType<typeof newPatient> | undefined;
const somebody = () => (shared ??= newPatient());

for (const [device, viewport] of Object.entries(VIEWPORTS)) {
  if (device === 'tablet') continue;
  const english = device === 'desktop';
  const prefix = english ? '/en' : '';

  test.describe(device, () => {
    test('emergency card: from the portal tile, with and without internet, and 123 on a computer', async ({ browser }) => {
      const page = await open(browser, viewport);
      const problems = watch(page);
      await signIn(page, 'mona.patient@smarthealth.eg', '/patient');
      await page.goto(`${prefix}/emergency-card`);
      await expect(page.getByTestId('card-body')).toContainText('O+');
      await expect(page.getByTestId('qr-offline')).toBeVisible();
      await expect(page.getByTestId('call-123')).toHaveAttribute('href', 'tel:123');
      await shot(page, `web-emergency-card-${device}`);
      await fits(page);
      expect(problems).toEqual([]);

      await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.ready).active) && Boolean(await caches.match('/emergency-card')), null, { timeout: 60_000 });
      await page.context().setOffline(true);
      await page.goto(`${prefix}/emergency-card`);
      await expect(page.getByTestId('card-body')).toContainText('O+');
      // Last, because Chrome keeps the keyboard for its own question about another program after a tel: link.
      await page.getByTestId('call-123').click();
      await expect(page.getByTestId('call-helper')).toContainText('123');
      await page.context().setOffline(false);
    });

    test('the tab shows the role and is general again after signing out', async ({ browser }) => {
      const page = await open(browser, viewport);
      await signIn(page, 'salma.pharmacist@smarthealth.eg', '/pharmacy');
      await expect(icon(page)).toHaveAttribute('href', '/brand/roles/pharmacist.svg');
      await expect(page).toHaveTitle(/الصيدلي/);
      await page.goto('/terms');
      await expect(icon(page)).toHaveAttribute('href', '/brand/roles/pharmacist.svg');
      await page.goto('/pharmacy');
      await page.getByTestId(device === 'desktop' ? 'logout-button' : 'logout-button-mobile').click();
      await page.waitForURL(/login/);
      await expect(icon(page)).not.toHaveAttribute('href', /roles/);
      await expect(page).not.toHaveTitle(/الصيدلي/);
    });

    test('a follow-up is closed without an examination and sends the patient to one', async ({ browser }) => {
      const { email } = await somebody();
      const page = await open(browser, viewport);
      await signIn(page, email, '/patient');
      await page.goto(`${prefix}/patient/appointments`);
      await page.getByTestId('doctor-query').fill('شريف');
      await page.getByTestId('doctor-result').first().click();
      await expect(page.getByTestId('follow-up-no')).toBeVisible();
      await expect(page.getByTestId('kind-follow_up')).toBeDisabled();
      await page.getByTestId('book-exam-instead').click();
      await expect(page.getByTestId('kind-new')).toHaveAttribute('aria-pressed', 'true');
      await shot(page, `web-follow-up-${device}`);
      await fits(page);
    });

    test('back from the payment company: the page trusts the server, not the address', async ({ browser }) => {
      const { email, call } = await somebody();
      const doctor = (await (await as(TEST_DOCTOR))('GET', '/v1/me')).id as string;
      const { days } = await call('GET', `/v1/doctors/${doctor}/slots?days=7`);
      const starts_at = (days as Array<{ slots: string[] }>).flatMap((d) => d.slots).at(english ? -3 : -4)!;
      const visit = await call('POST', '/v1/appointments', { doctor_id: doctor, starts_at }, { 'Idempotency-Key': crypto.randomUUID() });
      const page = await open(browser, viewport);
      const problems = watch(page);
      await signIn(page, email, '/patient');
      await page.goto(`/patient/payments/new?type=appointment&id=${visit.id ?? visit.appointment?.id}`);
      await page.getByTestId('method-card').click();
      await page.getByTestId('pay-go').click();
      await expect(page.getByTestId('sandbox-approve')).toBeVisible();
      const id = new URL(page.url()).pathname.split('/').pop()!;
      const guest = await open(browser, viewport);
      await guest.goto(`${prefix}/payment/callback?pid=${id}&success=true&amount_cents=1&hmac=${'0'.repeat(128)}`);
      await expect(guest.getByTestId('payment-result')).toHaveAttribute('data-state', 'pending');
      await expect(guest).toHaveURL(new RegExp(`\\?pid=${id}$`));
      await page.getByTestId('sandbox-approve').click();
      await expect(page.getByTestId('payment')).toHaveAttribute('data-status', 'CONFIRMED');
      await guest.reload();
      await expect(guest.getByTestId('payment-result')).toHaveAttribute('data-state', 'verified');
      await shot(guest, `web-payment-callback-${device}`);
      await fits(guest);
      expect(problems).toEqual([]);
    });

    test('measurements and a lab report', async ({ browser }) => {
      const { email, call } = await newPatient();
      const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
      for (const [n, value, value2] of [[40, 128, 82], [25, 134, 86], [12, 142, 91]] as const) await call('POST', '/v1/patients/me/vitals', { kind: 'bp', value, value2, at: day(n) });
      const page = await open(browser, viewport);
      const problems = watch(page);
      await signIn(page, email, '/patient');
      await page.goto(`${prefix}/patient/health`);
      await expect(page.getByTestId('chart-bp')).toBeVisible();
      await page.getByTestId('vital-value').fill('186');
      await page.getByTestId('vital-value2').fill('124');
      await page.getByTestId('save-vital').click();
      await expect(page.getByTestId('vital-urgent').locator('a[href="tel:123"]')).toBeVisible();
      await page.getByTestId('vitals-table').locator('summary').click();
      await expect(page.getByTestId('vital-row')).toHaveCount(4);
      await page.getByTestId('lab-title').fill(english ? 'Blood count' : 'صورة دم');
      await page.getByTestId('lab-file').setInputFiles({ name: 'report.png', mimeType: 'image/png', buffer: PNG });
      await page.getByTestId('save-lab').click();
      await expect(page.getByTestId('lab-report')).toHaveCount(1);
      await page.getByTestId('lab-report').scrollIntoViewIfNeeded();
      await fits(page);
      expect(problems).toEqual([]);
      // The question about the AI service comes first; the refusal behind it is the expected 403.
      await page.getByTestId('explain-lab').click();
      await expect(page.getByTestId('lab-consent')).toBeVisible();
      await page.getByTestId('lab-agree').click();
      await expect(page.getByTestId('lab-explanation')).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      await shot(page, `web-health-${device}`);
    });

    test('a prescription: printed with a code that anybody can check, without the patient’s details', async ({ browser }) => {
      const rx = await signedPrescription();
      const page = await open(browser, viewport);
      const problems = watch(page);
      await signIn(page, rx.email, '/patient');
      await page.goto(`${prefix}/print/prescriptions/${rx.id}?mine=1`);
      await expect(page.getByTestId('licence')).toBeVisible();
      await expect(page.locator('body')).toContainText(rx.rxNumber);
      await page.getByTestId('paper-A5').click();
      await shot(page, `web-rx-print-${device}`);
      await fits(page);
      const guest = await open(browser, viewport);
      const path = new URL(rx.verifyUrl).pathname;
      await guest.goto(`${prefix}${path}`);
      await expect(guest.getByTestId('rx-check')).toHaveAttribute('data-state', 'genuine');
      await expect(guest.getByTestId('rx-check')).toContainText(rx.rxNumber);
      await expect(guest.locator('body')).not.toContainText(/نور محمد|paracetamol|بانادول/i);
      await shot(guest, `web-verify-rx-${device}`);
      await fits(guest);
      await guest.goto(`${prefix}${path.slice(0, -1)}${path.endsWith('0') ? '1' : '0'}`);
      await expect(guest.getByTestId('rx-check')).toHaveAttribute('data-state', 'false');
      expect(problems).toEqual([]);
    });

    test('assistant: speaking writes the question down and answers can be read aloud', async ({ browser }) => {
      const { email } = await somebody();
      const page = await open(browser, viewport);
      await page.addInitScript(fakeVoice);
      await signIn(page, email, '/patient');
      await page.goto('/patient/assistant');
      await page.getByTestId('assistant-mic').click();
      await expect(page.locator('#assistant-input')).toHaveValue('عندي صداع من امبارح');
      expect(await page.evaluate(() => (window as unknown as { heardIn: string }).heardIn)).toBe('ar-EG');
      // Nothing is sent by itself.
      await expect(page.getByTestId('assistant-reply')).toHaveCount(0);
      await page.getByTestId('assistant-send').click();
      await page.getByTestId('assistant-built-in').or(page.getByTestId('assistant-reply')).first().waitFor();
      if (await page.getByTestId('assistant-built-in').isVisible()) await page.getByTestId('assistant-built-in').click();
      await expect(page.getByTestId('assistant-reply').first()).toBeVisible();
      await expect(page.getByTestId('read-aloud').first()).toBeVisible();
      await shot(page, `web-assistant-voice-${device}`);
      await fits(page);
    });

    test('sign-ins: another device is listed, signed out, and has to sign in again', async ({ browser }) => {
      const { email } = await newPatient();
      const other = await open(browser, viewport);
      await signIn(other, email, '/patient');
      // The time of a sign-in is known to the second.
      await other.waitForTimeout(1500);
      const page = await open(browser, viewport);
      await signIn(page, email, '/patient');
      await page.goto(`${prefix}/patient/security`);
      await expect(page.locator('[data-testid="sign-in-row"][data-current="true"]')).toHaveCount(1);
      await shot(page, `web-sign-ins-${device}`);
      await fits(page);
      await page.getByTestId('end-others').click();
      await page.getByTestId('ask-send').click();
      await expect(page.locator('[data-testid="sign-in-row"][data-current="false"]')).toHaveCount(0);
      await other.goto('/patient/history');
      await other.waitForURL(/login/);
      await page.goto(`${prefix}/patient`);
      await expect(page).toHaveURL(/patient$/);
    });
  });
}

test('after an emergency look-up the patient reads who, where and why', async ({ browser }) => {
  const medic = await open(browser, VIEWPORTS.desktop);
  await signIn(medic, 'tarek.paramedic@smarthealth.eg', '/er');
  await medic.getByTestId('er-mode-national_id').click();
  await medic.getByTestId('er-id-number').fill('29605121234567');
  await medic.getByTestId('er-id-submit').click();
  await expect(medic.getByTestId('er-blood')).toContainText('O+');
  await medic.getByTestId('er-close').click();
  const page = await open(browser, VIEWPORTS.mobile);
  await signIn(page, 'mona.patient@smarthealth.eg', '/patient');
  await page.goto('/patient/access');
  await expect(page.getByTestId('log-who').first()).toContainText(/مسعف|الطوارئ|طوارئ/);
  await shot(page, 'web-who-viewed-mobile');
  await fits(page);
});
