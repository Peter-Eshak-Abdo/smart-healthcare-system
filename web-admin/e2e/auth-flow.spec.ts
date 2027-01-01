import { expect, test, type Page } from '@playwright/test';

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'SmartHealth@2026!';
const rnd = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');

/** Fails the test on uncaught errors, hydration mismatches and raw i18n keys. */
function watchPage(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    // HTTP failures are tracked (with their URL) by the response listener below.
    if (/Failed to load resource/.test(text)) return;
    problems.push(`console: ${text}`);
  });
  page.on('response', (res) => {
    const status = res.status();
    // Expected: 401/403 while probing a signed-out or pending session; 400 from the emulator on wrong password.
    if (status < 400 || status === 401 || status === 403) return;
    if (status === 400 && res.url().includes('identitytoolkit')) return;
    problems.push(`http ${status}: ${res.url()}`);
  });
  return problems;
}

async function expectNoRawKeys(page: Page) {
  const body = await page.locator('body').innerText();
  expect(body).not.toMatch(/\b(auth|errors|nav|patient|admin|doctor)\.[a-zA-Z_]+\b/);
}

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
}

async function logout(page: Page) {
  await page.getByTestId('logout-button').click();
  await page.waitForURL(/\/login(\?|$)/);
}

test('patient: sign-up -> patient portal -> logout -> guarded -> login again', async ({ page }) => {
  const problems = watchPage(page);
  const email = `web.patient.${Date.now()}@example.test`;
  const password = 'Patient#2026x';

  await page.goto('/login');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('link', { name: 'اعمل حساب جديد' }).click();
  await page.waitForURL(/\/register$/);

  await page.locator('#reg-name').fill('مريضة اختبار المتصفح');
  await page.locator('#reg-email').fill(email);
  await page.locator('#reg-phone').fill(`010${rnd(8)}`);
  await page.locator('#reg-password').fill(password);
  await page.locator('#reg-confirm').fill(password);
  await page.getByRole('button', { name: 'التالي' }).click();

  await page.locator('#reg-nid').fill(`2990101${'12'}${rnd(5)}`);
  await page.locator('#reg-dob').fill('1999-01-01');
  await page.locator('#reg-sex').selectOption('female');
  await page.locator('#reg-blood').selectOption('B+');
  await page.locator('input[name="accept_terms"]').check();
  await page.getByRole('button', { name: 'إنشاء الحساب' }).click();

  await page.waitForURL(/\/patient$/);
  await expect(page.getByTestId('patient-name')).toHaveText('مريضة اختبار المتصفح');
  await expect(page.getByTestId('patient-mrn')).toHaveText(/^SH-[0-9A-HJKMNP-TV-Z]{8}$/);
  await expectNoRawKeys(page);

  // Session survives a full reload (server-side cookie, not just client state).
  await page.reload();
  await page.waitForURL(/\/patient$/);
  await expect(page.getByTestId('patient-name')).toHaveText('مريضة اختبار المتصفح');

  await logout(page);
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === 'sh_id_token')).toBeUndefined();

  await page.goto('/patient');
  await page.waitForURL(/\/login\?role=patient&next=%2Fpatient/);

  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await page.waitForURL(/\/patient$/);

  expect(problems).toEqual([]);
});

test('doctor sign-up lands on the pending-licence screen (no redirect loop)', async ({ page }) => {
  const problems = watchPage(page);
  const password = 'Doctor#2026x';
  await page.goto('/register');
  await page.locator('[data-role="doctor"]').click();
  await page.locator('#reg-name').fill('د. اختبار المتصفح');
  await page.locator('#reg-email').fill(`web.doctor.${Date.now()}@example.test`);
  await page.locator('#reg-phone').fill(`012${rnd(8)}`);
  await page.locator('#reg-password').fill(password);
  await page.locator('#reg-confirm').fill(password);
  await page.getByRole('button', { name: 'التالي' }).click();
  await page.locator('#reg-dob').fill('1987-03-04');
  await page.locator('#reg-license').fill(`EG-MED-${rnd(5)}`);
  await page.locator('#reg-specialty').selectOption('cardiology');
  await page.locator('input[name="accept_terms"]').check();
  await page.getByRole('button', { name: 'إنشاء الحساب' }).click();

  await page.waitForURL(/\/pending-approval$/);
  await expect(page.getByTestId('pending-license-status')).toHaveText('pending');

  // Trying to open the portal directly must bounce back to pending, not loop via /login.
  await page.goto('/doctor');
  await page.waitForURL(/\/pending-approval$/);
  await expectNoRawKeys(page);
  expect(problems).toEqual([]);
});

test('wrong password shows Egyptian-Arabic error, not a raw key', async ({ page }) => {
  await login(page, 'karim.doctor@smarthealth.eg', 'definitely-wrong');
  await expect(page.getByTestId('login-error')).toContainText('البريد الإلكتروني أو كلمة السر غلط');
});

// Signing out ends every session of the account, so no other spec may use these accounts.
for (const [email, path] of [
  ['heba.neuro@smarthealth.eg', '/doctor'],
  ['amr.pharmacist@smarthealth.eg', '/pharmacy'],
  ['mostafa.ems@smarthealth.eg', '/er'],
  ['security.admin@smarthealth.eg', '/admin'],
  ['mariam.patient@smarthealth.eg', '/patient'],
] as const) {
  test(`seeded ${email} -> ${path} -> logout`, async ({ page }) => {
    const problems = watchPage(page);
    await login(page, email, DEMO_PASSWORD);
    await page.waitForURL(new RegExp(`${path}$`));
    await expectNoRawKeys(page);
    await page.reload();
    await page.waitForURL(new RegExp(`${path}$`));
    await expectNoRawKeys(page);
    await logout(page);
    expect(problems).toEqual([]);
  });
}

test('English locale renders LTR login with register link', async ({ page }) => {
  await page.goto('/en/login');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('link', { name: 'Create a new account' })).toBeVisible();
  await expectNoRawKeys(page);
});
