import { expect, test } from '@playwright/test';
import { sidewaysScroll, signIn, VIEWPORTS, watch } from './helpers';

test('adds a passkey, uses it instead of the password, and removes it', async ({ page, context }) => {
  const problems = watch(page);
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  await signIn(page, 'mona.patient@smarthealth.eg', '/patient');
  await page.goto('/patient/security');
  await expect(page.getByTestId('passkey-add')).toBeEnabled();
  // An interrupted earlier run may have left a passkey whose virtual device is gone.
  for (let left = await page.getByTestId('passkey').count(); left > 0; left -= 1) {
    await page.getByTestId('passkey').first().getByRole('button').click();
    await expect(page.getByTestId('passkey')).toHaveCount(left - 1);
  }
  await page.getByTestId('passkey-add').click();
  await expect(page.getByTestId('passkey')).toHaveCount(1);

  // A pharmacy pickup code needs step-up: the passkey answers it with no password.
  await page.goto('/patient/prescriptions');
  await page.getByTestId('pickup-button').first().click();
  await page.getByTestId('step-up-passkey').click();
  await expect(page.getByTestId('pickup-qr').locator('img')).toBeVisible();

  await page.goto('/patient/security');
  await page.getByTestId('passkey').getByRole('button').click();
  await expect(page.getByTestId('passkey')).toHaveCount(0);
  expect(problems).toEqual([]);
});

for (const [device, viewport] of Object.entries(VIEWPORTS)) {
  test(`identifies by National ID in the emergency console (${device})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const problems = watch(page);
    await signIn(page, 'tarek.paramedic@smarthealth.eg', '/er');
    await page.getByTestId('er-mode-national_id').click();
    const input = page.getByTestId('er-id-number');

    await input.fill('29613121234567');
    await expect(page.getByTestId('nid-error')).toBeVisible();
    await expect(page.getByTestId('er-id-submit')).toBeDisabled();
    // Arabic digits, valid but unknown: a clear "not found", never an empty profile.
    await input.fill('٢٩٠٠١٠١٠١١١١١٨');
    await expect(page.getByTestId('nid-reads')).toBeVisible();
    await page.getByTestId('er-id-submit').click();
    await expect(page.getByTestId('er-no-match')).toBeVisible();

    await input.fill('29605120110129');
    await page.getByTestId('er-id-submit').click();
    await expect(page.getByTestId('er-blood')).toContainText('O+');
    await expect(page.getByTestId('er-allergies')).toContainText(/بنسلين|Penicillin/i);
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(2);
    await page.getByTestId('er-extend').click();
    await expect(page.getByTestId('er-extend')).toBeDisabled();
    await page.getByTestId('er-close').click();
    await expect(page.getByTestId('er-mode-face')).toBeVisible();
    expect(problems).toEqual([]);
  });
}

test('the patient sees who opened their record in an emergency', async ({ page }) => {
  await signIn(page, 'mona.patient@smarthealth.eg', '/patient');
  await page.goto('/patient/access');
  await expect(page.getByText(/طوارئ/).first()).toBeVisible();

});
