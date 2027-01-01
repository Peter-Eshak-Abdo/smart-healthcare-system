import { expect, test, type Page } from '@playwright/test';
import { LIVE, newPatient } from './api';
import { DEMO_PASSWORD, shot, sidewaysScroll, signIn, VIEWPORTS, watch } from './helpers';

/** Release 1.3.0: the portal cards, the portal without internet, comfort settings and the guide of every page. */
const PORTALS = { patient: '/patient', doctor: '/doctor', pharmacist: '/pharmacy', paramedic: '/er', admin: '/admin' } as const;
const MONA = 'mona.patient@smarthealth.eg';

async function signInHere(page: Page, email: string) {
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(DEMO_PASSWORD);
  await page.locator('form button[type=submit]').click();
}

/** The worker takes over after the first visit; wait until the offline pages are saved. */
const workerReady = (page: Page) =>
  page.waitForFunction(async () => Boolean((await navigator.serviceWorker.ready).active) && Boolean(await caches.match('/offline')), null, { timeout: 60_000 });

for (const [device, viewport] of Object.entries(VIEWPORTS)) {
  if (device === 'tablet') continue;
  const locale = device === 'mobile' ? 'ar' : 'en';
  const prefix = locale === 'en' ? '/en' : '';
  test.describe(`${device}, ${locale}`, () => {
    test.use({ viewport });

    test('a guest’s portal card leads to sign-in for that role and on to the portal', async ({ page }) => {
      const problems = watch(page);
      for (const [role, home] of Object.entries(PORTALS)) {
        await page.goto(`${prefix}/`);
        await page.getByTestId(`portal-${role}`).click();
        await page.waitForURL((u) => u.pathname === `${prefix}/login` && u.searchParams.get('role') === role && u.searchParams.get('next') === `${prefix}${home}`);
        await expect(page.locator(`button[data-role="${role}"]`)).toHaveAttribute('aria-pressed', 'true');
      }
      await page.goto(`${prefix}/`);
      await page.getByTestId('portal-doctor').click();
      await page.waitForURL(/login/);
      await signInHere(page, 'karim.doctor@smarthealth.eg');
      await page.waitForURL((u) => u.pathname === `${prefix}/doctor`);
      // Signed in: the front door opens the own portal at once.
      await page.goto(`${prefix}/`);
      await page.waitForURL((u) => u.pathname === `${prefix}/doctor`);
      // Another role's address, typed by hand: says who you are and brings you home.
      await page.goto(`${prefix}/admin`);
      await page.waitForURL(/not-authorized/);
      await expect(page.getByTestId('current-role')).toBeVisible();
      await expect(page.getByTestId('switch-account')).toBeVisible();
      await shot(page, `web-not-authorized-${device}`);
      await page.getByTestId('go-home').click();
      await page.waitForURL((u) => u.pathname === `${prefix}/doctor`);
      expect(problems).toEqual([]);
    });

    test('without internet: assistant, saved card and medicines work, and a change waits', async ({ page, context }) => {
      await page.goto(`${prefix}/login`);
      await signInHere(page, MONA);
      await page.waitForURL((u) => u.pathname === `${prefix}/patient`);
      await page.waitForLoadState('networkidle');
      await page.goto(`${prefix}/patient/medicines`);
      const remind = page.getByTestId('reminder-switch').first();
      await expect(remind).toBeVisible();
      await workerReady(page);

      await context.setOffline(true);
      await expect(page.getByTestId('network-banner')).toBeVisible();
      await remind.click();
      await expect(page.getByTestId('online-guard')).toBeVisible();
      await shot(page, `web-online-guard-${device}`);
      const sent = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.ok());
      await context.setOffline(false);
      await page.getByTestId('guard-retry').click().catch(() => undefined); // it may already have gone on by itself
      await sent;
      await remind.click(); // as it was
      await page.waitForResponse((r) => r.request().method() === 'PATCH' && r.ok());

      await context.setOffline(true);
      await page.goto(`${prefix}/patient`);
      await expect(page.getByTestId('offline-hub')).toBeVisible();
      await page.getByTestId('offline-question').fill(locale === 'en' ? 'I have chest pain and I am sweating' : 'عندي وجع في صدري وعرقان');
      await page.getByTestId('offline-send').click();
      await expect(page.getByTestId('offline-answer').last()).toContainText('123');
      await shot(page, `web-offline-assistant-${device}`);
      await page.getByRole('tab').nth(1).click();
      await expect(page.getByTestId('saved-card')).toContainText('O+');
      await page.getByRole('tab').nth(2).click();
      await expect(page.getByTestId('saved-medicines')).toContainText(/Glucophage|Concor/);
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(2);
      await context.setOffline(false);
    });

    test('Senior Comfort, colours and the password eye', async ({ page }) => {
      const problems = watch(page);
      await page.goto(`${prefix}/login`);
      const password = page.locator('#login-password');
      await password.fill('Secret#123');
      await page.getByTestId('login-password-eye').press('Enter');
      await expect(password).toHaveAttribute('type', 'text');
      await page.getByTestId('login-password-eye').press('Enter');
      await expect(password).toHaveAttribute('type', 'password');

      const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
      const before = await size();
      await page.getByTestId('open-settings').first().click();
      const paper = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--background').trim().toLowerCase());
      const dark = await paper();
      await page.getByTestId('themes').locator('button').nth(1).click();
      await expect.poll(paper).toBe('#f3f4f6'); // really light, not only marked as light
      await page.getByTestId('themes').locator('button').nth(0).click();
      await expect.poll(paper).toBe(dark);
      await page.getByTestId('preset-senior').click();
      await expect.poll(size).toBeGreaterThanOrEqual(before * 1.25);
      await shot(page, `web-settings-${device}`);
      await page.goto(`${prefix}/login`);
      expect(await size()).toBeGreaterThanOrEqual(before * 1.25);
      const small = await page.locator('form button[type=submit]').evaluate((b) => b.getBoundingClientRect().height);
      expect(small).toBeGreaterThanOrEqual(52);
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(2);
      await shot(page, `web-senior-login-${device}`);
      expect(problems).toEqual([]);
    });

    test('the guide of a page: picture, film, and the walk over the page', async ({ page }) => {
      const problems = watch(page);
      await page.goto(`${prefix}/login`);
      await signInHere(page, MONA);
      await page.waitForURL((u) => u.pathname === `${prefix}/patient`);
      for (const path of ['/patient', '/patient/medicines', '/patient/appointments']) {
        await page.goto(`${prefix}${path}`);
        await page.getByTestId('open-guide').first().click();
        const picture = page.getByTestId('guide-picture');
        await picture.scrollIntoViewIfNeeded();
        await expect.poll(() => page.evaluate(() => {
          const el = document.querySelector('[data-testid="guide-picture"]');
          return ((el instanceof HTMLImageElement ? el : el?.querySelector('img')) as HTMLImageElement | null)?.naturalWidth ?? 0;
        })).toBeGreaterThan(300);
        await expect(page.getByTestId('guide-listen')).toBeVisible();
        if (path === '/patient') await shot(page, `web-guide-${device}`);
        await page.getByTestId('guide-tour').click();
        await expect(page.getByTestId('guide-tour-layer')).toBeVisible();
        await page.getByTestId('tour-next').click();
        if (path === '/patient') await shot(page, `web-tour-${device}`);
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('guide-tour-layer')).toBeHidden();
      }
      expect(problems).toEqual([]);
    });
  });
}

test('the portal can be installed, and no starter icon is left', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = await (await request.get(href!)).json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose?.includes('maskable'))).toBe(true);
  const files = [...manifest.icons.map((i: { src: string }) => i.src), '/favicon.ico', '/sw.js', '/offline/kit.json'];
  for (const sel of ['link[rel="apple-touch-icon"]', 'link[rel="icon"]']) files.push((await page.locator(sel).first().getAttribute('href'))!);
  for (const file of files) expect((await request.get(file)).status(), file).toBe(200);
});

test('after signing out, nothing of the patient stays on the device', async ({ page, context }) => {
  test.skip(LIVE, 'makes an account');
  const { email } = await newPatient();
  await signIn(page, email, '/patient');
  await page.waitForLoadState('networkidle');
  await workerReady(page);
  await page.goto('/offline?tab=card');
  await expect(page.getByTestId('saved-card')).toBeVisible();
  await page.goto('/patient');
  await page.getByTestId(/^logout-button/).locator('visible=true').first().click();
  await page.waitForURL(/\/login/);
  await context.setOffline(true);
  await page.goto('/offline?tab=card');
  await expect(page.getByTestId('saved-card-empty')).toBeVisible();
  await context.setOffline(false);
});
