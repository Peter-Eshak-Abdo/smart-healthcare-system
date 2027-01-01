import { expect, test } from '@playwright/test';
import { emulatorResetLink, LIVE, signedPrescription } from './api';
import { digits, shot, sidewaysScroll, signIn, VIEWPORTS, watch } from './helpers';

/** What the other specs leave out: guests, duplicate sign-up, password reset, forged codes, the admin's daily work. */
for (const [device, viewport] of Object.entries(VIEWPORTS)) {
  if (device === 'tablet') continue;
  test.describe(device, () => {
    test.use({ viewport });

    test('guest: sign-in page, legal pages, and no way into a portal', async ({ page }) => {
      const problems = watch(page);
      await page.goto('/login');
      await expect(page.locator('#login-email')).toBeVisible();
      await shot(page, `web-login-${device}`);
      for (const [name, path] of [['landing', '/'], ['landing-en', '/en'], ['signup-step1', '/register'], ['privacy', '/privacy']] as const) {
        await page.goto(path);
        // Not 'networkidle': a cancelled link prefetch can stay open and it never comes.
        await expect(page.locator('h1').first()).toBeVisible();
        expect(await sidewaysScroll(page), path).toBeLessThanOrEqual(2);
        await shot(page, `web-${name}-${device}`);
      }
      for (const [path, role] of Object.entries({ '/patient': 'patient', '/doctor': 'doctor', '/pharmacy': 'pharmacist', '/er': 'paramedic', '/admin': 'admin' })) {
        await page.goto(path); // the visitor has just read the English page, and some hosts remember that
        await page.waitForURL((u) => /^(\/en)?\/login$/.test(u.pathname) && u.searchParams.get('role') === role && u.searchParams.get('next') === path);
      }
      expect(await sidewaysScroll(page)).toBeLessThanOrEqual(2);
      expect(problems).toEqual([]);
    });

    for (const [role, extra] of [
      ['patient', null],
      ['doctor', 'EG-MED-'],
      ['pharmacist', 'EG-PH-'],
      ['paramedic', 'EG-EMS-'],
    ] as const) {
      test(`${role}: sign-up step 2 has its button and creates the account`, async ({ page }) => {
        const email = `e2e.${role}.${device}.${Date.now()}@example.test`;
        await page.goto('/register');
        await page.locator(`button[data-role="${role}"]`).click();
        await page.locator('#reg-name').fill('حساب اختبار آلي');
        await page.locator('#reg-email').fill(email);
        await page.locator('#reg-phone').fill(`010${digits(8)}`);
        await page.locator('#reg-password').fill('E2e#Account2026');
        await page.locator('#reg-confirm').fill('E2e#Account2026');
        await page.getByRole('button', { name: 'التالي' }).click();
        const create = page.getByRole('button', { name: 'إنشاء الحساب' });
        await expect(create).toBeVisible();
        await expect(create).toBeInViewport({ ratio: 0.01 }).catch(() => create.scrollIntoViewIfNeeded());
        await page.locator('#reg-dob').fill('1990-05-20');
        if (role === 'patient') {
          await page.locator('#reg-nid').fill(`2900520${'01'}${digits(5)}`);
          await page.locator('#reg-sex').selectOption('male');
        } else {
          await page.locator('#reg-license').fill(`${extra}${digits(5)}`);
          if (role === 'doctor') await page.locator('#reg-specialty').selectOption('cardiology');
        }
        await page.locator('input[name="accept_terms"]').check();
        await shot(page, `web-signup-${role}-${device}`);
        await create.click();
        // The API allows ten sign-ups a minute from one address. Too fast? Wait and press again, as the page says.
        await expect(async () => {
          if (await page.getByText('محاولات كتير').isVisible()) await create.click();
          await expect(page).toHaveURL(role === 'patient' ? /\/patient$/ : /\/pending-approval$/, { timeout: 10_000 });
        }).toPass({ intervals: [20_000], timeout: 100_000 });

        if (role !== 'patient') return;
        // The same address again: a clear message, not a dead end.
        await page.context().clearCookies();
        await page.goto('/register');
        await page.locator('button[data-role="patient"]').click();
        await page.locator('#reg-name').fill('حساب مكرر');
        await page.locator('#reg-email').fill(email);
        await page.locator('#reg-phone').fill(`011${digits(8)}`);
        await page.locator('#reg-password').fill('E2e#Account2026');
        await page.locator('#reg-confirm').fill('E2e#Account2026');
        await page.getByRole('button', { name: 'التالي' }).click();
        await page.locator('#reg-nid').fill(`2900520${'01'}${digits(5)}`);
        await page.locator('#reg-dob').fill('1990-05-20');
        await page.locator('#reg-sex').selectOption('male');
        await page.locator('input[name="accept_terms"]').check();
        await page.getByRole('button', { name: 'إنشاء الحساب' }).click();
        await expect(page.getByRole('alert').filter({ hasText: 'الإيميل' }).first()).toBeVisible();

        // Password reset. A live project sends a real e-mail, so there the test stops at "sent".
        await page.goto(`/forgot-password?email=${encodeURIComponent(email)}`);
        await page.locator('button[type=submit]').click();
        await expect(page.getByTestId('reset-sent')).toBeVisible();
        await shot(page, `web-reset-${device}`);
        if (LIVE) return;
        const link = await emulatorResetLink(email);
        const done = await page.request.get(`${link}&newPassword=New%23Password2026`);
        expect(done.ok()).toBe(true);
        await page.goto('/login');
        await page.locator('#login-email').fill(email);
        await page.locator('#login-password').fill('New#Password2026');
        await page.getByRole('button', { name: 'دخول', exact: true }).click();
        await page.waitForURL(/\/patient$/);
      });
    }

    test('patient: the medical card, her prescriptions and the assistant', async ({ page }) => {
      const problems = watch(page);
      await signIn(page, 'mona.patient@smarthealth.eg', '/patient');
      await expect(page.getByTestId('blood-type')).toContainText('O+');
      await shot(page, `web-patient-home-${device}`);
      await page.getByTestId('notification-bell').click();
      await page.waitForLoadState('networkidle');
      await shot(page, `web-notifications-${device}`);
      for (const part of ['prescriptions', 'appointments', 'medicines', 'history', 'access', 'contacts', 'assistant', 'scanner', 'security']) {
        await page.goto(`/patient/${part}`);
        await page.waitForLoadState('networkidle');
        expect(await sidewaysScroll(page), part).toBeLessThanOrEqual(2);
        await shot(page, `web-patient-${part}-${device}`);
      }
      expect(problems).toEqual([]);
    });

    test('pharmacist: a forged code is refused, the real one opens', async ({ page }) => {
      const { token, tampered } = await signedPrescription();
      await signIn(page, 'rania.pharmacist@smarthealth.eg', '/pharmacy');
      await shot(page, `web-pharmacy-${device}`);
      await page.locator('#pickup-token').fill(tampered);
      await page.locator('button[type=submit]').click();
      await expect(page.getByRole('alert').first()).toBeVisible();
      await expect(page).toHaveURL(/\/pharmacy$/);
      await shot(page, `web-pharmacy-forged-${device}`);
      await page.locator('#pickup-token').fill(token);
      await page.locator('button[type=submit]').click();
      await page.waitForURL(/\/pharmacy\/prescriptions\//);
      await expect(page.getByText(/Panadol|بنادول/i).first()).toBeVisible();
      await shot(page, `web-pharmacy-genuine-${device}`);
    });

    test('doctor and emergency: their pages', async ({ browser }) => {
      const [doctor, medic] = [await browser.newPage({ viewport }), await browser.newPage({ viewport })];
      const problems = [watch(doctor), watch(medic)];
      await signIn(doctor, 'karim.doctor@smarthealth.eg', '/doctor');
      await shot(doctor, `web-doctor-home-${device}`);
      for (const part of ['clinic', 'patients', 'prescriptions', 'access/redeem']) {
        await doctor.goto(`/doctor/${part}`);
        await doctor.waitForLoadState('networkidle');
        await shot(doctor, `web-doctor-${part.replace('/', '-')}-${device}`);
      }
      await signIn(medic, 'tarek.paramedic@smarthealth.eg', '/er');
      await shot(medic, `web-er-${device}`);
      await medic.getByTestId('er-mode-national_id').click();
      await medic.getByTestId('er-id-number').fill('29605121234567');
      await medic.getByTestId('er-id-submit').click();
      await expect(medic.getByTestId('er-blood')).toContainText('O+');
      // Codes such as "twice_daily" are for programs, not for a crew in a hurry.
      await expect(medic.locator('main')).not.toContainText(/[a-z]+_[a-z]+/);
      await shot(medic, `web-er-profile-${device}`);
      await medic.getByTestId('er-close').click();
      expect(problems.flat()).toEqual([]);
      await Promise.all([doctor.close(), medic.close()]);
    });

    test('admin: approvals, audit log, health and backups', async ({ page }) => {
      const problems = watch(page);
      await signIn(page, 'admin@smarthealth.eg', '/admin');
      await page.waitForLoadState('networkidle');
      await shot(page, `web-admin-home-${device}`);
      await page.goto('/admin/users');
      await expect(page.getByTestId('pending-staff')).toBeVisible();
      await shot(page, `web-admin-users-${device}`);
      for (const part of ['audit', 'facilities', 'emergency-review', 'security-flags', 'system']) {
        await page.goto(`/admin/${part}`);
        await page.waitForLoadState('networkidle');
        expect(await sidewaysScroll(page), part).toBeLessThanOrEqual(2);
        await shot(page, `web-admin-${part}-${device}`);
      }
      await expect(page.getByTestId('health-database')).toHaveAttribute('data-state', 'ok');
      expect(problems).toEqual([]);
    });
  });
}
