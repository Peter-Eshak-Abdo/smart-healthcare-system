import { expect, test } from '@playwright/test';
import { sidewaysScroll, signIn, VIEWPORTS, watch } from './helpers';

const DOCTOR = { email: 'nadia.cardio@smarthealth.eg', search: 'نادية' };

for (const [device, viewport] of Object.entries(VIEWPORTS)) {
  test(`books, waits, is seen and gets reminders (${device})`, async ({ browser }) => {
    const doctorPage = await browser.newPage({ viewport });
    const patientPage = await browser.newPage({ viewport });
    const problems = [watch(doctorPage), watch(patientPage)];
    const reason = `كشف ${device} ${Date.now()}`;

    // The doctor opens the clinic all day so the flow works at any hour the suite runs.
    await signIn(doctorPage, DOCTOR.email, '/doctor');
    await doctorPage.goto('/doctor/clinic');
    const hours = doctorPage.getByTestId('clinic-hours');
    const from = hours.getByLabel('من', { exact: true });
    const to = hours.getByLabel('لحد', { exact: true });
    await expect(from.first()).toBeVisible();
    const today = Number(
      new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date())).getUTCDay(),
    );
    await hours.getByLabel('اليوم', { exact: true }).first().selectOption(String(today));
    while ((await from.count()) > 1) await hours.getByLabel('امسح', { exact: true }).last().click();
    await from.first().fill('00:00');
    await to.first().fill('23:59');
    await doctorPage.getByTestId('save-hours').click();
    await expect(hours.getByRole('status')).toHaveText('اتحفظت.');

    // An earlier run that stopped half-way leaves its visit open; finish it so this one is first in the queue.
    const unfinished = doctorPage.locator(
      ['checked_in', 'in_consultation', 'completed'].map((s) => `[data-testid=clinic-${s}]`).join(),
    );
    await expect(async () => {
      if (await unfinished.count()) await unfinished.last().click({ timeout: 2000 });
      await doctorPage.reload();
      await expect(doctorPage.getByTestId('clinic-hours').getByLabel('من', { exact: true }).first()).toBeVisible();
      await doctorPage.waitForLoadState('networkidle');
      expect(await unfinished.count()).toBe(0);
    }).toPass({ timeout: 60_000 });

    // The patient finds the doctor, takes the first free time and shares the record.
    await signIn(patientPage, 'ahmed.patient@smarthealth.eg', '/patient');
    await patientPage.goto('/patient/appointments');
    await patientPage.getByTestId('doctor-query').fill(DOCTOR.search);
    const result = patientPage.getByTestId('doctor-result').filter({ hasText: 'نادية محمد' });
    await result.first().click();
    await patientPage.getByTestId('slot').first().click();
    await patientPage.getByRole('textbox', { name: 'سبب الزيارة' }).fill(reason);
    await patientPage.getByTestId('share-record').check();
    await patientPage.getByTestId('confirm-booking').click();
    const mine = patientPage.getByTestId('my-appointments').getByTestId('appointment').first();
    await expect(mine.getByTestId('appointment-status')).toHaveAttribute('data-status', 'booked');
    expect(await sidewaysScroll(patientPage)).toBeLessThanOrEqual(2);

    await mine.getByTestId('check-in').click();
    await expect(mine.getByTestId('queue')).toContainText('الدور عليك');

    await doctorPage.reload();
    const row = doctorPage.getByTestId('clinic-row').filter({ hasText: reason });
    await expect(row).toHaveAttribute('data-status', 'checked_in');
    await row.getByTestId('clinic-in_consultation').click();
    await expect(row.getByTestId('open-record')).toBeVisible();
    expect(await sidewaysScroll(doctorPage)).toBeLessThanOrEqual(2);
    await row.getByTestId('open-record').click();
    await expect(doctorPage.getByText('أحمد محمود الشافعي').first()).toBeVisible();
    await doctorPage.goto('/doctor/clinic');
    await doctorPage.getByTestId('clinic-row').filter({ hasText: reason }).getByTestId('clinic-completed').click();

    // Medicines: price with its date, alternatives, and a reminder that can be ticked off.
    await patientPage.goto('/patient/medicines');
    await patientPage.getByTestId('drug-query').fill('كونكور');
    await expect(patientPage.getByTestId('price').first()).toContainText('جنيه');
    await expect(patientPage.getByText('السعر المطبوع على العلبة هو المعتمد', { exact: false })).toBeVisible();
    await patientPage.getByTestId('show-alternatives').first().click();
    await patientPage.getByTestId('reminder-add').click();
    const form = patientPage.getByTestId('reminder-form');
    const name = `Concor ${device}`;
    await form.locator('[name=medicine]').fill(name);
    await form.locator('[name=dose]').fill('قرص');
    await form.getByLabel('المواعيد').first().fill('23:59');
    await form.getByRole('button', { name: 'احفظ' }).click();
    await expect(patientPage.getByTestId('reminder').filter({ hasText: name })).toBeVisible();
    await expect(patientPage.getByTestId('dose').filter({ hasText: name })).toHaveAttribute('data-status', 'due');
    expect(await sidewaysScroll(patientPage)).toBeLessThanOrEqual(2);
    await patientPage.getByTestId('reminder').filter({ hasText: name }).getByRole('button', { name: 'امسح' }).click();
    await expect(patientPage.getByTestId('reminder').filter({ hasText: name })).toHaveCount(0);

    expect(problems.flat()).toEqual([]);
    await Promise.all([doctorPage.close(), patientPage.close()]);
  });
}
