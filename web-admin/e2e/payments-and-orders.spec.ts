import { expect, test, type Browser, type Page } from '@playwright/test';
import { as, newPatient, TEST_DOCTOR } from './api';
import { digits, shot, sidewaysScroll, signIn, VIEWPORTS, watch } from './helpers';

const SIZES = { desktop: VIEWPORTS.desktop, mobile: VIEWPORTS.mobile };
const reference = () => `E2E${digits(9)}`;
const open = async (browser: Browser, viewport: { width: number; height: number }): Promise<Page> =>
  (await browser.newContext({ viewport, locale: 'ar-EG', permissions: ['geolocation'], geolocation: { latitude: 30.0566, longitude: 31.3301 } })).newPage();

/** The secretary's card of one payment. */
const card = (page: Page, ref: string) => page.locator(`[data-testid="desk-payment"][data-reference="${ref}"]`);

for (const [device, viewport] of Object.entries(SIZES)) {
  test(`visit: InstaPay, wrong then right proof, receipt, refund (${device})`, async ({ browser }) => {
    const { email } = await newPatient();
    const [patient, desk] = [await open(browser, viewport), await open(browser, viewport)];
    const problems = [...[watch(patient), watch(desk)]];
    await Promise.all([signIn(patient, email, '/patient'), signIn(desk, 'heba.secretary@smarthealth.eg', '/desk')]);

    await patient.goto('/patient/appointments');
    await patient.getByTestId('doctor-query').fill('شريف');
    await patient.getByTestId('doctor-result').filter({ hasText: 'شريف' }).first().click();
    // Each size takes its own time, so that both can run at once.
    await patient.getByTestId('slot').nth(device === 'desktop' ? 0 : 1).click();
    await patient.getByTestId('confirm-booking').click();
    await patient.getByTestId('pay-after-booking').getByRole('link').click();
    await patient.getByTestId('method-INSTAPAY').click();
    await patient.getByTestId('pay-go').click();
    await expect(patient.getByTestId('instapay-steps')).toBeVisible();
    await expect(patient.getByTestId('countdown')).toBeVisible();
    await shot(patient, `pay-instapay-${device}`);
    const ref = (await patient.getByTestId('pay-reference').innerText()).trim();
    expect(ref).toMatch(/^SH-PAY-[A-Z0-9]{6}$/);

    await patient.getByTestId('proof-ref').fill(reference());
    await patient.getByTestId('proof-send').click();
    await expect(patient.getByTestId('verifying')).toBeVisible();

    // The secretary does not find the money and says so; the patient sends the right number.
    await desk.goto('/desk/payments');
    await card(desk, ref).getByTestId('reject-transfer').click();
    await card(desk, ref).getByTestId('ask-reason').fill('الرقم ده مش موجود في كشف الحساب');
    await card(desk, ref).getByTestId('ask-send').click();
    await expect(card(desk, ref)).toHaveCount(0);
    await patient.reload();
    await expect(patient.getByTestId('refused')).toContainText('الرقم ده مش موجود');
    await patient.getByTestId('proof-ref').fill(reference());
    await patient.getByTestId('proof-send').click();
    await expect(patient.getByTestId('verifying')).toBeVisible();
    await desk.reload();
    await shot(desk, `desk-payments-${device}`);
    await card(desk, ref).getByTestId('accept-transfer').click();
    await expect(card(desk, ref)).toHaveCount(0);

    await patient.reload();
    await expect(patient.getByTestId('payment')).toHaveAttribute('data-status', 'CONFIRMED');
    await patient.getByTestId('open-receipt').click();
    await expect(patient.getByTestId('receipt-qr')).toBeVisible();
    await shot(patient, `receipt-${device}`);
    const link = (await patient.getByTestId('receipt-qr').getAttribute('alt'))!;
    await patient.goto(new URL(link).pathname);
    await expect(patient.getByTestId('receipt-check')).toHaveAttribute('data-valid', 'true');
    await patient.goto(new URL(link).pathname.slice(0, -3) + 'AAA');
    await expect(patient.getByTestId('receipt-check')).toHaveAttribute('data-valid', 'false');

    // The secretary gives half of it back and the patient chooses credit.
    await desk.getByTestId('tab-all').click();
    await card(desk, ref).getByTestId('start-refund').click();
    await card(desk, ref).getByRole('spinbutton').fill('100');
    await card(desk, ref).getByTestId('ask-reason').fill('خصم متفق عليه');
    await card(desk, ref).getByTestId('ask-send').click();
    await expect(card(desk, ref).getByTestId('refund-todo')).toBeVisible();
    await patient.goto('/patient/payments');
    await patient.getByTestId('payment-row').first().click();
    await patient.getByTestId('refund-credit').click();
    await patient.getByTestId('refund-send').click();
    await expect(patient.getByTestId('refund')).toHaveAttribute('data-status', 'done');
    for (const p of [patient, desk]) expect(await sidewaysScroll(p)).toBeLessThanOrEqual(2);
    expect(problems.flat().filter((p) => !p.includes('/public/receipts/'))).toEqual([]);
  });

  test(`order: cart, cash on delivery, check, pack, courier, delivered (${device})`, async ({ browser }) => {
    const { email } = await newPatient();
    const [patient, manager] = [await open(browser, viewport), await open(browser, viewport)];
    const problems = [watch(patient), watch(manager)];
    await Promise.all([signIn(patient, email, '/patient'), signIn(manager, 'hany.manager@smarthealth.eg', '/pharmacy')]);

    await patient.goto('/patient/pharmacies');
    await patient.getByTestId('pharmacy-card').filter({ hasText: 'الأمل' }).getByTestId('order-here').click();
    await patient.getByTestId('otc-search').fill('adolor 10');
    await patient.getByTestId('otc-add').first().click();
    await patient.getByTestId('more').first().click();
    await expect(patient.getByTestId('quantity').first()).toHaveText('2');
    await patient.getByTestId('governorate').selectOption('01');
    await patient.getByTestId('district').selectOption({ index: 3 });
    await patient.getByTestId('street').fill('١٢ شارع التجربة');
    await expect(patient.getByTestId('map-picker')).toBeVisible();
    await patient.getByTestId('method-CASH').click();
    await shot(patient, `checkout-${device}`);
    await patient.getByTestId('place-order').click();
    await patient.waitForURL(/\/patient\/orders\/[\w-]+$/);
    const number = (await patient.getByTestId('order').innerText()).match(/SH-ORD-[A-Z0-9]+/)![0];

    await manager.goto('/pharmacy/orders');
    const order = manager.getByTestId('pharmacy-order').filter({ hasText: number });
    await shot(manager, `pharmacy-orders-${device}`);
    await order.getByTestId('verify-order').click();
    await expect(order).toHaveAttribute('data-status', 'pharmacist_verified');
    // One of the two packs is missing, so the customer pays for one.
    await order.getByTestId('packed').fill('1');
    await order.getByTestId('pack-order').click();
    await expect(order).toHaveAttribute('data-status', 'preparing');
    await order.getByTestId('courier').fill('عم سيد');
    await order.getByTestId('dispatch').click();
    await expect(order).toHaveAttribute('data-status', 'out_for_delivery');
    await patient.reload();
    await expect(patient.getByTestId('order-status').first()).toHaveAttribute('data-value', 'out_for_delivery');
    await shot(patient, `order-${device}`);
    await order.getByTestId('delivered').click();
    await order.getByTestId('ask-send').click();
    await expect(order).toHaveCount(0);
    await patient.reload();
    await expect(patient.getByTestId('order-status').first()).toHaveAttribute('data-value', 'delivered');
    await expect(patient.getByTestId('partial')).toBeVisible();
    for (const p of [patient, manager]) expect(await sidewaysScroll(p)).toBeLessThanOrEqual(2);
    expect(problems.flat()).toEqual([]);
  });

  test(`online payment: unclear answer, decline, switch to cash (${device})`, async ({ browser }) => {
    const { email, call } = await newPatient();
    const doctor = await as(TEST_DOCTOR);
    const me = (await doctor('GET', '/v1/me')).id as string;
    const { days } = await call('GET', `/v1/doctors/${me}/slots?days=7`);
    const starts_at = (days as Array<{ slots: string[] }>).flatMap((d) => d.slots).at(device === 'desktop' ? -1 : -2)!;
    const visit = await call('POST', '/v1/appointments', { doctor_id: me, starts_at }, { 'Idempotency-Key': crypto.randomUUID() });
    const page = await open(browser, viewport);
    const problems = watch(page);
    await signIn(page, email, '/patient');
    await page.goto(`/patient/payments/new?type=appointment&id=${visit.id ?? visit.appointment?.id}`);
    await page.getByTestId('method-card').click();
    await page.getByTestId('pay-go').click();
    await page.getByTestId('sandbox-timeout_failed').click();
    // No second try until the company has answered; its first answer is "not known yet".
    await expect(page.getByTestId('ask-gateway')).toBeVisible();
    await expect(page.getByTestId('switch-method')).toHaveCount(0);
    await expect(async () => {
      if (await page.getByTestId('ask-gateway').count()) await page.getByTestId('ask-gateway').click({ timeout: 2000 });
      await expect(page.getByTestId('payment')).toHaveAttribute('data-status', 'FAILED', { timeout: 2000 });
    }).toPass();
    await page.getByTestId('switch-method').click();
    await page.getByTestId('method-CASH').click();
    await page.getByTestId('switch-send').click();
    await expect(page.getByTestId('cash-note')).toBeVisible();
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(2);
    expect(problems).toEqual([]);
  });

  test(`desk: walk-in, representative, cash, call next, finish (${device})`, async ({ browser }) => {
    const desk = await open(browser, viewport);
    const problems = watch(desk);
    await signIn(desk, 'heba.secretary@smarthealth.eg', '/desk');
    const name = `مريض ${device} ${digits(4)}`;
    const row = (text: string) => desk.getByTestId('queue-row').filter({ hasText: text });
    await desk.getByTestId('add-walk-in').click();
    await desk.getByTestId('walk-ins-name').fill(name);
    await desk.getByTestId('walk-ins-priority_reason').fill('سخونية عالية جدًا');
    await desk.getByTestId('walk-ins-add').click();
    await expect(row(name)).toHaveAttribute('data-status', 'checked_in');
    await desk.getByTestId('add-rep').click();
    await desk.getByTestId('reps-name').fill(`مندوب ${name}`);
    await desk.getByTestId('reps-company').fill('شركة تجربة');
    await desk.getByTestId('reps-add').click();
    await expect(row(`مندوب ${name}`)).toHaveAttribute('data-kind', 'rep');
    await row(name).first().getByTestId('queue-cash').click();
    await row(name).first().getByTestId('ask-send').click();
    await expect(row(name).first().locator('[data-value="CONFIRMED"]')).toBeVisible();
    await shot(desk, `desk-queue-${device}`);
    // Urgent people are first, so the next call is this one.
    await desk.getByTestId('call-next').click();
    await expect(desk.getByTestId('now-serving')).toContainText(name);
    await row(name).first().getByTestId('finish').click();
    await expect(desk.getByTestId('now-serving')).not.toContainText(name);
    await desk.goto('/desk/payments');
    await desk.getByTestId('tab-cashup').click();
    await expect(desk.getByTestId('net')).not.toHaveText(/^٠/);
    expect(await sidewaysScroll(desk)).toBeLessThanOrEqual(2);
    expect(problems).toEqual([]);
  });
}

test('doctor: own medicines list, days off, and no desk for a doctor', async ({ browser }) => {
  const page = await open(browser, VIEWPORTS.desktop);
  const problems = watch(page);
  await signIn(page, TEST_DOCTOR, '/doctor');
  await page.goto('/doctor/formulary');
  await page.getByTestId('f-add').click();
  await page.getByTestId('browse-search').fill('paracetamol');
  await page.getByTestId('browse-group').first().click();
  await page.getByTestId('browse-drug').first().click();
  const brand = await page.getByTestId('f-brand_name').inputValue();
  await page.getByTestId('f-default_dose').fill('قرص بعد الأكل');
  await page.getByTestId('f-save').click();
  await expect(page.getByTestId('formulary-row').filter({ hasText: brand }).first()).toContainText('قرص بعد الأكل');
  await shot(page, 'formulary-desktop');
  await page.getByTestId('formulary-row').filter({ hasText: brand }).first().getByRole('button', { name: 'شيل' }).click();
  await page.getByTestId('ask-send').click();

  await page.goto('/doctor/clinic/leaves');
  const inHalfAYear = new Date(Date.now() + 180 * 864e5).toISOString().slice(0, 10);
  await page.getByTestId('leave-from').fill(inHalfAYear);
  await page.getByTestId('save-leave').click();
  const leave = page.getByTestId('leave-row').last();
  await expect(leave).toBeVisible();
  await leave.getByTestId('leave-remove').click();
  await leave.getByTestId('ask-send').click();
  await expect(page.getByTestId('leave-row')).toHaveCount(0);
  await page.goto('/desk');
  await expect(page).toHaveURL(/\/doctor\/payments$/);
  expect(problems).toEqual([]);
});

test('pharmacy: shift with a difference, and a till key that works and is revoked', async ({ browser }) => {
  const [staff, manager] = [await open(browser, VIEWPORTS.mobile), await open(browser, VIEWPORTS.desktop)];
  await Promise.all([signIn(staff, 'mai.staff@smarthealth.eg', '/pharmacy'), signIn(manager, 'hany.manager@smarthealth.eg', '/pharmacy')]);
  await staff.goto('/pharmacy/shifts');
  await staff.getByTestId('drawer').waitFor();
  if (await staff.getByTestId('clock-out-form').count()) {
    await staff.getByTestId('drawer').fill('0');
    await staff.getByTestId('clock-out').click();
  }
  await expect(staff.getByTestId('clock-in')).toBeVisible();
  await staff.getByTestId('drawer').fill('200');
  await staff.getByTestId('clock-in').click();
  await expect(staff.getByTestId('clock-out-form')).toBeVisible();
  await staff.getByTestId('drawer').fill('190');
  await staff.getByTestId('clock-out').click();
  await expect(staff.getByTestId('shift-row').first()).toContainText('الفرق');

  await manager.goto('/pharmacy/pos');
  await manager.getByTestId('pos-on').check();
  await manager.getByTestId('scope-READ_STOCK_AVAILABILITY').check();
  await manager.getByTestId('pos-save').click();
  await expect(manager.getByTestId('pos').getByRole('status')).toHaveText('اتحفظ');
  await manager.getByTestId('key-label').fill(`تجربة ${digits(4)}`);
  await manager.getByTestId('key-create').click();
  const key = (await manager.getByTestId('new-key').locator('bdi, code').first().innerText()).trim();
  await manager.getByTestId('key-paste').fill(key);
  await manager.getByTestId('key-check').click();
  await expect(manager.getByTestId('key-works')).toContainText('READ_STOCK_AVAILABILITY');
  await manager.getByTestId('pos-send').click();
  await expect(manager.getByTestId('pos-result')).toContainText('X-SmartHealth-Signature');
  await manager.getByTestId('key-row').filter({ hasText: key.slice(0, 8) }).getByTestId('key-revoke').click();
  await manager.getByTestId('ask-send').click();
  await expect(manager.getByTestId('key-row').filter({ hasText: key.slice(0, 8) })).toContainText('ملغي');
  await manager.getByTestId('key-check').click();
  await expect(manager.getByTestId('pos-test').getByRole('alert')).toBeVisible();
});
