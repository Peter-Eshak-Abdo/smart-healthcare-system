import { expect, test } from '@playwright/test';
import { as } from './api';
import { DEMO_PASSWORD } from './helpers';

/** Signs out everywhere, so this account belongs to no other spec. */
const WHO = 'dina.pharmacist@smarthealth.eg';

test('signing out on another device leads this page to sign-in, without a pile of failed calls', async ({ page }) => {
  const refused: string[] = [];
  page.on('response', (r) => void (r.status() === 401 && refused.push(r.url())));
  await page.goto('/login?role=pharmacist&next=%2Fpharmacy');
  await page.locator('#login-email').fill(WHO);
  await page.locator('#login-password').fill(DEMO_PASSWORD);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(/\/pharmacy$/);
  // The menu is there only after the page has loaded its own data.
  await expect(page.locator('a[href$="/pharmacy/stock"]').first()).toBeVisible();

  await (await as(WHO))('POST', '/v1/auth/logout');
  await page.locator('a[href$="/pharmacy/stock"]').first().click();

  await page.waitForURL(/\/login\?/);
  await expect(page.getByTestId('login-error')).toContainText('تم تسجيل خروجك');
  // One page asks for a few things at once; after that nothing may go on asking.
  const first = refused.length;
  expect(first).toBeLessThanOrEqual(6);
  await page.waitForTimeout(5_000);
  expect(refused.length).toBe(first);

  // And back to the page that was open.
  await page.locator('#login-email').fill(WHO);
  await page.locator('#login-password').fill(DEMO_PASSWORD);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(/\/pharmacy(\/stock)?$/);
});
