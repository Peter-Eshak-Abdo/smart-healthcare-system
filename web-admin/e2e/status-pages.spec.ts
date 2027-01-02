import { expect, test } from '@playwright/test';

const rnd = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');

test('unknown URL -> friendly localised 404 with ways out (ar + en)', async ({ page }) => {
  const res = await page.goto('/this/page/does-not-exist');
  expect(res?.status()).toBe(404);
  await expect(page.getByTestId('not-found-page')).toBeVisible();
  await expect(page.locator('h1')).toHaveText('الصفحة دي مش موجودة');
  await expect(page.getByRole('link', { name: 'الصفحة الرئيسية' })).toBeVisible();

  await page.goto('/en/nothing-here');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('h1')).toHaveText('This page doesn’t exist');
});

test('terms and privacy pages exist and are linked from sign-up (new tab keeps the form)', async ({ page }) => {
  for (const [path, title] of [
    ['/terms', 'شروط الاستخدام'],
    ['/privacy', 'سياسة الخصوصية'],
  ] as const) {
    await page.goto(path);
    await expect(page.locator('h1')).toHaveText(title);
    expect(await page.locator('section').count()).toBeGreaterThanOrEqual(8);
    await expect(page.getByText('اتصل بالإسعاف على 123').first()).toBeVisible();
  }

  await page.goto('/register');
  await page.locator('#reg-name').fill('مريض روابط الشروط');
  await page.locator('#reg-email').fill(`terms.${Date.now()}@example.test`);
  await page.locator('#reg-phone').fill(`010${rnd(8)}`);
  await page.locator('#reg-password').fill('Terms#2026x');
  await page.locator('#reg-confirm').fill('Terms#2026x');
  await page.getByRole('button', { name: 'التالي' }).click();
  const consent = page.getByTestId('terms-consent');
  await expect(consent.getByRole('link', { name: 'شروط الاستخدام' })).toHaveAttribute('target', '_blank');
  await expect(consent.getByRole('link', { name: 'سياسة الخصوصية' })).toHaveAttribute('href', '/privacy');
});

test('the offline page says when the connection drops and offers the way back', async ({ page, context }) => {
  await page.goto('/offline?from=/terms'); // full load: without the page's scripts nothing can notice the connection
  await context.setOffline(true);
  await expect(page.locator('h1')).toHaveText('سمارت هيلث من غير إنترنت');
  await expect(page.getByTestId('offline-chat')).toBeVisible();
  await expect(page.locator('a[href$="/terms"]')).toBeHidden();
  await context.setOffline(false);
  await page.locator('a[href$="/terms"]').click();
  await page.waitForURL(/\/terms$/);
});

test('sign-up validation error explains what to do and points at the field', async ({ page }) => {
  await page.goto('/register');
  await page.locator('#reg-name').fill('مريض تجربة الأخطاء');
  await page.locator('#reg-email').fill(`ux.${Date.now()}@example.test`);
  await page.locator('#reg-phone').fill(`010${rnd(8)}`);
  await page.locator('#reg-password').fill('Probe#2026x');
  await page.locator('#reg-confirm').fill('Probe#2026x');
  await page.getByRole('button', { name: 'التالي' }).click();
  // Governorate 12 exists; a random one can be refused first. National ID says born 2005, the form says 1999 -> 422 dob_mismatch_with_national_id
  await page.locator('#reg-nid').fill(`305010112${rnd(5)}`);
  await page.locator('#reg-dob').fill('1999-01-01');
  await page.locator('#reg-sex').selectOption('female');
  await page.locator('input[name="accept_terms"]').check();
  await page.getByRole('button', { name: 'إنشاء الحساب' }).click();

  const alert = page.getByTestId('problem-alert');
  await expect(alert).toHaveAttribute('data-error-key', 'dob_mismatch_with_national_id');
  await expect(alert).toContainText('تعمل إيه دلوقتي؟');
  await expect(alert.getByTestId('problem-fields')).toContainText('تاريخ الميلاد');
  await expect(alert).not.toContainText('VALIDATION_FAILED');
});

test('wrong password offers the next step instead of a dead end', async ({ page }) => {
  await page.goto('/login');
  await page.locator('#login-email').fill('mona.patient@smarthealth.eg');
  await page.locator('#login-password').fill('definitely-wrong');
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  const alert = page.getByTestId('problem-alert');
  await expect(alert).toHaveAttribute('data-error-key', 'INVALID_CREDENTIALS');
  await expect(alert).toContainText('Caps Lock');
  await expect(alert.getByRole('link', { name: 'اعمل حساب جديد' })).toBeVisible();
});
