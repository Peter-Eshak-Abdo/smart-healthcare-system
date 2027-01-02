import { expect, test, type Page } from '@playwright/test';
import { signedPrescription } from './api';
import { DEMO_PASSWORD, digits, shot, VIEWPORTS } from './helpers';

/**
 * The Flutter site on Firebase Hosting. Locally: build it with the emulator settings (AGENTS.md), then
 * `node scripts/serve-hosting.mjs`, which applies the live security headers.
 * Flutter draws on a canvas, so the tests use its accessibility tree, as a screen reader does.
 */
const APP = process.env.E2E_APP_BASE_URL ?? 'http://localhost:5050';

async function open(page: Page, route = '/login'): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message.split('\n')[0]}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`console: ${m.text().slice(0, 200)}`);
  });
  page.on('response', (r) => {
    // After a reload the Auth emulator's token is first shown to Google, which refuses it. Live has no emulator.
    if (r.status() >= 400 && !r.url().includes('key=demo-key')) problems.push(`http ${r.status()}: ${r.url().slice(0, 140)}`);
  });
  await page.goto(`${APP}/#${route}`);
  await page.waitForSelector('#sh-splash', { state: 'detached', timeout: 60_000 });
  await page.locator('flt-semantics-placeholder').evaluate((e: HTMLElement) => e.click());
  return problems;
}

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name }).first();

/**
 * Types like a person: Flutter reads the keyboard, not the value of the field. It opens the field a moment after the
 * tap and loses keys that come before, so look at what arrived and type again, as a person would.
 */
async function type(page: Page, label: string | RegExp | number, text: string): Promise<void> {
  const field = typeof label === 'number' ? page.locator('input').nth(label) : page.getByLabel(label).last();
  await expect(async () => {
    await field.click();
    await page.keyboard.press('Control+A');
    // Nobody types a signed code of hundreds of letters; it is pasted.
    if (text.length > 100) await page.keyboard.insertText(text);
    else await page.keyboard.type(text, { delay: 5 });
    await expect(field).toHaveValue(text, { timeout: 3000 });
  }).toPass({ timeout: 45_000 });
}

/** Everything a screen reader could say on this page. */
const words = (page: Page): Promise<string> =>
  page.evaluate(() =>
    [...document.querySelectorAll('flt-semantics')].map((e) => `${e.getAttribute('aria-label') ?? ''} ${e.textContent ?? ''}`).join('\n'),
  );
const sees = (page: Page, text: string | RegExp) => expect.poll(() => words(page), { timeout: 30_000 }).toMatch(text);

async function go(page: Page, route: string): Promise<void> {
  await page.evaluate((r) => { window.location.hash = `#${r}`; }, route);
  await page.waitForTimeout(1200);
}

async function signIn(page: Page, email: string, home: string, password = DEMO_PASSWORD): Promise<string[]> {
  const problems = await open(page);
  await type(page, 'البريد الإلكتروني', email);
  await type(page, 'كلمة السر', password);
  await button(page, 'دخول').click();
  await page.waitForURL((u) => u.hash === `#${home}`, { timeout: 60_000 });
  return problems;
}

for (const [device, viewport] of Object.entries(VIEWPORTS)) {
  if (device === 'tablet') continue;
  test.describe(`patient site, ${device}`, () => {
    test.use({ viewport });

    test('guest: sign-in, reset, emergency card, 404, and no way in', async ({ page }) => {
      const problems = await open(page);
      await expect(button(page, 'دخول')).toBeVisible();
      await shot(page, `app-login-${device}`);
      await go(page, '/forgot-password');
      await type(page, 'البريد الإلكتروني', 'nobody@example.test');
      await button(page, 'ابعت اللينك').click();
      await sees(page, /لو الإيميل|بعت/);
      await shot(page, `app-reset-${device}`);
      await go(page, '/card');
      await shot(page, `app-offline-card-${device}`);
      await go(page, '/nowhere');
      await sees(page, /404/);
      for (const path of ['/p/home', '/rx/scan', '/er/scan', '/notifications']) {
        await go(page, path);
        await expect.poll(() => decodeURIComponent(page.url())).toContain(`next=${path}`);
        expect(page.url()).toContain('#/login?');
      }
      // The Auth emulator answers 400 for an unknown address; the app hides that on purpose.
      expect(problems.filter((p) => !/sendOobCode/.test(p))).toEqual([]);
    });

    for (const role of ['المريض', 'طبيب', 'الصيدلي', 'الإسعاف والطوارئ']) {
      test(`sign-up step 2 shows its button: ${role}`, async ({ page }) => {
        const problems = await open(page, '/register');
        await page.getByRole('checkbox', { name: role, exact: true }).click();
        await type(page, 'الاسم بالكامل', 'حساب اختبار آلي');
        await type(page, 'البريد الإلكتروني', `e2e.app.${device}.${Date.now()}@example.test`);
        await type(page, 'رقم الموبايل', `012${digits(8)}`);
        await type(page, /^كلمة السر$/, 'E2e#Account2026');
        await type(page, 'تأكيد كلمة السر', 'E2e#Account2026');
        await button(page, 'التالي').click();
        await expect(button(page, /إنشاء الحساب|اعمل الحساب/)).toBeVisible();
        await shot(page, `app-signup-step2-${['المريض', 'طبيب', 'الصيدلي'].indexOf(role)}-${device}`);
        expect(problems).toEqual([]);
      });
    }

    test('patient: every page, notifications, reload, sign-out', async ({ page }) => {
      const problems = await signIn(page, 'omar.patient@smarthealth.eg', '/p/home');
      await sees(page, /عمر حسن/);
      await sees(page, /AB\+/);
      await shot(page, `app-patient-home-${device}`);
      for (const [route, text] of [
        ['/p/history', /زيارات/],
        ['/p/assistant', /عندي صداع/],
        ['/p/profile', /جهات اتصال الطوارئ/],
        ['/p/appointments', /احجز عند دكتور/],
        ['/p/medicines', /جرعات النهارده/],
      ] as const) {
        await go(page, route);
        await sees(page, text);
        await page.waitForLoadState('networkidle');
        await shot(page, `app-${route.replace(/\W+/g, '-').slice(1)}-${device}`);
      }
      // Opened directly, a page still offers a way home.
      await page.getByRole('button').first().click();
      await page.waitForURL((u) => u.hash === '#/p/home');
      await button(page, /^الإشعارات/).click();
      await sees(page, /الإشعارات/);
      await page.waitForLoadState('networkidle');
      await shot(page, `app-inbox-${device}`);
      await page.reload();
      await page.waitForSelector('#sh-splash', { state: 'detached' });
      await page.locator('flt-semantics-placeholder').evaluate((e: HTMLElement) => e.click());
      await sees(page, /عمر حسن|الإشعارات/);
      await go(page, '/p/home');
      await page.waitForLoadState('networkidle'); // or the server refuses what is still on its way
      await button(page, 'تسجيل الخروج').click();
      await page.waitForURL((u) => u.hash === '#/login');
      await go(page, '/p/home');
      await page.waitForURL((u) => u.hash.startsWith('#/login'));
      expect(problems).toEqual([]);
    });

    test('pharmacist: a forged code is refused, the real one opens', async ({ page }) => {
      const { token, tampered } = await signedPrescription();
      await signIn(page, 'khaled.pharmacist@smarthealth.eg', '/rx/scan');
      await shot(page, `app-pharmacy-${device}`);
      await type(page, 0, tampered);
      await button(page, 'تأكيد الصرف').click();
      await sees(page, /غير صالح/);
      expect(page.url()).toMatch(/#\/rx\/scan$/);
      await shot(page, `app-pharmacy-forged-${device}`);
      await type(page, 0, token);
      // Flutter takes over pasted text a moment after the field shows it; a press before that sends the forged code again.
      await expect(async () => {
        const sent = page.waitForRequest((r) => r.url().endsWith('/verify') && (r.postData() ?? '').includes(token), { timeout: 3000 });
        await button(page, 'تأكيد الصرف').click();
        await sent;
      }).toPass({ timeout: 20_000 });
      await sees(page, /روشتة أصلية/);
      await shot(page, `app-pharmacy-genuine-${device}`);
    });

    test('paramedic: finds a patient by National ID and closes the session', async ({ page }) => {
      const problems = await signIn(page, 'sara.ems@smarthealth.eg', '/er/scan');
      await button(page, 'الرقم القومي').click();
      await type(page, 'الرقم القومي', '29605121234567');
      await shot(page, `app-er-${device}`);
      await button(page, 'مسح فوري').click();
      await sees(page, /O\+/);
      await sees(page, /بنسلين ومشتقاته \(شديدة/);
      await shot(page, `app-er-profile-${device}`);
      await button(page, 'اقفل جلسة الطوارئ').click();
      await page.waitForURL((u) => u.hash.startsWith('#/er/scan'));
      expect(problems).toEqual([]);
    });

    test('without internet the site opens: saved record, assistant, medicines', async ({ page, context }) => {
      await signIn(page, 'mona.patient@smarthealth.eg', '/p/home');
      await sees(page, /O\+/);
      await go(page, '/p/medicines');
      await sees(page, /Glucophage|Concor/);
      await expect.poll(() => page.evaluate(async () => Boolean(await caches.match('/main.dart.js')) && Boolean(await caches.match('/'))), { timeout: 60_000 }).toBe(true);
      await page.waitForTimeout(9000); // the page names its letters and pictures to the worker
      await context.setOffline(true);
      await page.goto('about:blank');
      const problems = await open(page, '/offline');
      await type(page, 0, 'عندي وجع في صدري وعرقان');
      await page.keyboard.press('Enter');
      await sees(page, /123/);
      await sees(page, /الإسعاف/);
      await shot(page, `app-offline-${device}`);
      await page.getByRole('tab', { name: /الكارت/ }).click();
      await sees(page, /O\+/);
      await page.getByRole('tab', { name: /دوا/ }).click();
      await sees(page, /Glucophage|Concor/);
      expect(problems.filter((p) => !/Failed host|ERR_INTERNET|network|when fetching the script/i.test(p))).toEqual([]);
      await context.setOffline(false);
    });

    test('1.5.0: icon of the role, emergency card with and without internet, 123 on a computer, measurements, devices', async ({ page, context }) => {
      // English on the large screen, Arabic on the phone.
      const t = device === 'desktop'
        ? { email: 'Email', password: 'Password', enter: 'Sign in', live: /Up to date/, saved: /Saved on this device/, call: /^Call an ambulance: 123/, free: /free/i, close: 'Close', add: /Write down a measurement/, devices: /Devices signed in/ }
        : { email: 'البريد الإلكتروني', password: 'كلمة السر', enter: 'دخول', live: /محدّث/, saved: /محفوظ على الجهاز/, call: /^اتصل بالإسعاف: 123/, free: /مجاني/, close: 'قفل', add: /سجّل قياس/, devices: /الأجهزة الداخلة على حسابك/ };
      const icon = page.locator('link[rel="icon"]').first();
      const problems = await open(page);
      await expect(icon).not.toHaveAttribute('href', /roles/);
      if (device === 'desktop') await button(page, 'English').click();
      await type(page, t.email, 'mona.patient@smarthealth.eg');
      await type(page, t.password, DEMO_PASSWORD);
      await button(page, t.enter).click();
      await page.waitForURL((u) => u.hash === '#/p/home', { timeout: 60_000 });
      await expect(icon).toHaveAttribute('href', /roles\/patient/);

      await go(page, '/p/health');
      await sees(page, t.add);
      await shot(page, `app-health-${device}`);
      await go(page, '/me');
      await sees(page, t.devices);

      await go(page, '/card');
      await sees(page, t.live);
      await sees(page, /O\+/);
      await shot(page, `app-card-${device}`);
      await button(page, t.call).click();
      await sees(page, t.free);
      await button(page, t.close).click();
      expect(problems).toEqual([]);

      await expect.poll(() => page.evaluate(async () => Boolean(await caches.match('/main.dart.js')) && Boolean(await caches.match('/'))), { timeout: 60_000 }).toBe(true);
      await page.waitForTimeout(9000); // the page names its letters and pictures to the worker
      await context.setOffline(true);
      await page.goto('about:blank');
      await open(page, '/card');
      await sees(page, t.saved);
      await sees(page, /O\+/);
      await context.setOffline(false);
    });

    test('addresses of the web portal lead to sign-in for that role, and settings are remembered', async ({ page }) => {
      const problems = await open(page, '/login');
      await page.goto('about:blank');
      await page.goto(`${APP}/ar/doctor`);
      await page.waitForURL((u) => u.hash.startsWith('#/login') && u.hash.includes('role=doctor'));
      await page.goto('about:blank');
      await open(page, '/settings');
      await button(page, /راحة الكبار/).click();
      await expect.poll(() => page.evaluate(() => JSON.stringify(localStorage))).toMatch(/senior/);
      await shot(page, `app-settings-${device}`);
      expect(problems).toEqual([]);
    });

    test('doctor and admin are sent to the web portal', async ({ page }) => {
      const problems = await signIn(page, 'youssef.ortho@smarthealth.eg', '/web-only');
      await expect(button(page, 'افتح بوابة الويب')).toBeVisible();
      await shot(page, `app-web-only-${device}`);
      expect(problems).toEqual([]);
    });
  });
}
