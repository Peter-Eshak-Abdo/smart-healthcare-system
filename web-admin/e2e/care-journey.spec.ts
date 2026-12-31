import { expect, test } from '@playwright/test';
import { newPatient, TEST_DOCTOR } from './api';
import { DEMO_PASSWORD, shot, sidewaysScroll, signIn, VIEWPORTS, watch } from './helpers';

/** One visit across three people: an allergy is recorded, stops the wrong medicine, and the right one is dispensed. */
for (const [device, viewport] of Object.entries(VIEWPORTS)) {
  test(`allergy, diagnosis, prescription, dispensing (${device})`, async ({ browser }) => {
    test.setTimeout(240_000);
    const [patient, doctor, pharmacist] = await Promise.all(
      [1, 2, 3].map(() => browser.newPage({ viewport })),
    ) as [import('@playwright/test').Page, import('@playwright/test').Page, import('@playwright/test').Page];
    const problems = [watch(patient), watch(doctor), watch(pharmacist)];
    const latex = process.env.E2E_SHOTS
      ? { desktop: 'لاتكس', tablet: 'سمسم', mobile: 'جمبري' }[device]!
      : `لاتكس ${device} ${Date.now() % 100000}`;

    // The patient writes down an allergy that is not in the list.
    await signIn(patient, (await newPatient()).email, '/patient');
    const mrn = (await patient.getByTestId('patient-mrn').filter({ hasText: 'SH-' }).textContent())!.trim();
    await patient.getByTestId('allergy-add').click();
    const form = patient.getByTestId('allergy-form');
    await form.locator('[name=allergen]').fill(latex);
    await form.locator('[name=severity]').selectOption('severe');
    await form.locator('[name=reaction]').fill('طفح جلدي');
    await form.getByRole('button', { name: 'احفظ' }).click();
    await expect(patient.getByTestId('allergy-list')).toContainText(latex);
    expect(await sidewaysScroll(patient)).toBeLessThanOrEqual(2);

    // ...and gives the doctor a code.
    await patient.getByTestId('generate-share-code').click();
    await patient.locator('#stepup-password').fill(DEMO_PASSWORD);
    await patient.getByTestId('step-up-confirm').click();
    const code = (await patient.getByTestId('share-code').textContent())!.trim();
    await patient.getByTestId('share-code').scrollIntoViewIfNeeded();
    await shot(patient, `web-patient-share-code-${device}`);

    await signIn(doctor, TEST_DOCTOR, '/doctor');
    await doctor.goto('/doctor/access/redeem');
    await doctor.locator('#redeem-mrn').fill(mrn);
    await doctor.locator('[id^=redeem-code]:is(input)').first().click();
    await doctor.keyboard.type(code, { delay: 30 });
    await doctor.locator('button[type=submit]').click();
    await doctor.waitForURL(/\/doctor\/patients\/[^/]+$/);
    const chart = new URL(doctor.url()).pathname;
    await expect(doctor.getByText(latex).first()).toBeVisible();

    await shot(doctor, `web-doctor-chart-${device}`);

    // The doctor adds a coded allergy.
    await doctor.getByTestId('allergy-add').click();
    const doctorForm = doctor.getByTestId('allergy-form');
    await doctorForm.locator('[name=allergen]').fill('بنسل');
    await doctorForm.getByTestId('allergen-option').first().click();
    await doctorForm.locator('[name=severity]').selectOption('severe');
    await doctorForm.getByRole('button', { name: 'احفظ' }).click();
    await expect(doctorForm).toHaveCount(0);

    // Visit and diagnosis.
    await doctor.getByRole('button', { name: 'فتح مساحة الكشف' }).click();
    await doctor.waitForURL(/\/encounters\/[^/]+$/);
    await doctor.getByPlaceholder('ابحث بالكود أو اسم المرض...').fill('E11');
    await doctor.getByRole('button', { name: /E11\.9/ }).click();
    await doctor.getByRole('checkbox', { name: 'أضف للأمراض المزمنة' }).check();
    await doctor.getByRole('button', { name: 'تثبيت التشخيص' }).click();
    await expect(doctor.getByText('تم تسجيل التشخيص بنجاح.')).toBeVisible();
    expect(await sidewaysScroll(doctor)).toBeLessThanOrEqual(2);

    await shot(doctor, `web-doctor-encounter-${device}`);

    // A penicillin is stopped; paracetamol goes through.
    await doctor.getByRole('link', { name: 'كتابة روشتة لهذه الزيارة' }).click();
    await doctor.waitForURL(/\/prescribe/);
    const search = doctor.locator('input[type=text]').first();
    const add = async (query: string) => {
      await search.fill(query);
      await doctor.locator('ul button').filter({ hasText: new RegExp(query, 'i') }).first().click();
    };
    const sign = doctor.locator('button:has(svg.lucide-file-pen-line), button:has(svg.lucide-file-signature)').first();
    await add('Augmentin');
    await expect(doctor.locator('[data-severity=contraindicated]').first()).toBeVisible();
    await expect(sign).toBeDisabled();
    await shot(doctor, `web-doctor-rx-blocked-${device}`);
    await doctor.getByRole('button', { name: 'امسح الصنف' }).click();
    await add('Panadol');
    await expect(sign).toBeEnabled();
    expect(await sidewaysScroll(doctor)).toBeLessThanOrEqual(2);
    await sign.click();
    const number = doctor.getByText(/^RX-\d{4}-\d+$/).first();
    await expect(number).toBeVisible();
    await shot(doctor, `web-doctor-rx-signed-${device}`);
    const rxNumber = (await number.textContent())!.trim();

    // The patient shows the pickup code (read from the reply; the page draws it as a QR).
    await patient.goto('/patient/prescriptions');
    const [reply] = await Promise.all([
      patient.waitForResponse((r) => r.url().endsWith('/pickup-tokens') && r.request().method() === 'POST'),
      patient.getByTestId(`rx-${rxNumber}`).getByTestId('pickup-button').click().then(async () => {
        const password = patient.locator('#stepup-password');
        if (await password.waitFor({ timeout: 5000 }).then(() => true, () => false)) {
          await password.fill(DEMO_PASSWORD);
          await patient.getByTestId('step-up-confirm').click();
        }
      }),
    ]);
    const token = Object.values((await reply.json()) as Record<string, unknown>).find(
      (v): v is string => typeof v === 'string' && v.startsWith('SH1.'),
    )!;

    await shot(patient, `web-patient-pickup-${device}`);

    // The pharmacist checks it, sees the allergies, and hands the medicine over.
    await signIn(pharmacist, 'salma.pharmacist@smarthealth.eg', '/pharmacy');
    await pharmacist.locator('#pickup-token').fill(token);
    await pharmacist.locator('button[type=submit]').click();
    await pharmacist.waitForURL(/\/pharmacy\/prescriptions\//);
    await expect(pharmacist.getByText(latex).first()).toBeVisible();
    await expect(pharmacist.getByText('مرتين في اليوم').first()).toBeVisible();
    expect(await sidewaysScroll(pharmacist)).toBeLessThanOrEqual(2);
    await shot(pharmacist, `web-pharmacy-dispense-${device}`);
    await pharmacist.locator('input[type=checkbox]').last().check();
    await pharmacist.locator('button.w-full.bg-primary').click();
    await expect(pharmacist.getByText('تم الصرف بنجاح')).toBeVisible();
    await shot(pharmacist, `web-pharmacy-done-${device}`);

    await patient.reload();
    await expect(patient.getByTestId(`rx-${rxNumber}`).getByTestId('rx-status')).toHaveAttribute('data-status', 'dispensed');

    // The doctor's chart now shows the diagnosis to the next visit.
    await doctor.goto(chart);
    await expect(doctor.getByText('E11.9').first()).toBeVisible();

    expect(problems.flat()).toEqual([]);
    await Promise.all([patient.close(), doctor.close(), pharmacist.close()]);
  });
}
