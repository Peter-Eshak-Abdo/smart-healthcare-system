import { expect, test, type Page } from '@playwright/test';
import { sidewaysScroll, signIn, VIEWPORTS, watch } from './helpers';

const SCOPE = '/firebase-cloud-messaging-push-scope';

/** Starts the real service worker and returns a way to hand it a push, as the browser's push service would. */
async function pushChannel(page: Page) {
  await page.context().grantPermissions(['notifications']);
  const cdp = await page.context().newCDPSession(page);
  const registered = new Promise<string>((resolve) => {
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const mine = registrations.find((r) => r.scopeURL.endsWith(SCOPE));
      if (mine) resolve(mine.registrationId);
    });
  });
  await cdp.send('ServiceWorker.enable');
  await page.evaluate(async (scope) => {
    const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope });
    while (!reg.active) await new Promise((r) => setTimeout(r, 50));
  }, SCOPE);
  const registrationId = await registered;
  return (message: object) =>
    cdp.send('ServiceWorker.deliverPushMessage', {
      origin: new URL(page.url()).origin,
      registrationId,
      data: JSON.stringify(message),
    });
}

test('push: a toast while the site is open, a system notification while it is closed', async ({ page }) => {
  const problems = watch(page);
  await signIn(page, 'mona.patient@smarthealth.eg', '/patient');
  const deliver = await pushChannel(page);
  const shown = () =>
    page.evaluate(async (scope) => {
      const reg = await navigator.serviceWorker.getRegistration(scope);
      return (await reg!.getNotifications()).map((n) => ({ title: n.title, route: n.data.route_web }));
    }, SCOPE);
  const message = {
    notification: { title: 'روشتة جديدة', body: 'افتح سمارت هيلث عشان تشوفها.' },
    data: { template: 'rx_issued', notification_id: 'e2e-1', route_web: '/patient/prescriptions', route_mobile: '/p/history' },
  };

  // Open: the page hears it and asks the API at once.
  const refetch = page.waitForRequest((r) => r.url().endsWith('/v1/notifications/unread-count'));
  await deliver(message);
  await refetch;
  expect(await shown()).toEqual([]);

  // Closed: no page of the site is left, so the system shows it.
  const home = page.url();
  await page.goto('about:blank');
  await deliver(message).catch(() => undefined);
  await page.goto(home);
  await expect.poll(shown).toEqual([{ title: 'روشتة جديدة', route: '/patient/prescriptions' }]);
  expect(problems).toEqual([]);
});

for (const [size, viewport] of Object.entries(VIEWPORTS)) {
  test(`${size}: the bell lists notifications and fits the screen`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const problems = watch(page);
    await signIn(page, 'mona.patient@smarthealth.eg', '/patient');
    await page.getByTestId('notification-bell').click();
    const panel = page.getByTestId('notification-panel');
    await expect(panel.getByRole('heading', { name: 'الإشعارات' })).toBeVisible();
    await expect(panel.getByText('بنحمّل…')).toBeHidden();
    const box = (await panel.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0);
    expect(problems).toEqual([]);
  });

  test(`${size}: admin sees the health of every service and makes, tests and downloads a backup`, async ({ page }) => {
    // A backup reads every record: on the live site it would use up the free reads of the day.
    test.skip(Boolean(process.env.E2E_WEB_BASE_URL?.startsWith('https')), 'a backup costs too much on the live site');
    await page.setViewportSize(viewport);
    const problems = watch(page);
    await signIn(page, 'admin@smarthealth.eg', '/admin');
    await page.goto('/admin/system');
    await expect(page.getByTestId('health-overall')).toBeVisible();
    for (const part of ['database', 'encryption_keys', 'signing_keys']) {
      await expect(page.getByTestId(`health-${part}`)).toHaveAttribute('data-state', 'ok');
    }
    await page.getByTestId('start-backup').click();
    const newest = page.getByTestId('backup-row').first();
    await expect(newest).toHaveAttribute('data-status', 'completed');
    await expect(page.getByTestId('start-backup')).toBeEnabled();
    await newest.getByRole('button', { name: 'اختبار' }).click();
    await expect(page.getByTestId('backup-message')).toContainText('ينفع نسترجعها');
    const download = page.waitForEvent('download');
    await newest.getByRole('button', { name: 'تنزيل' }).click();
    expect((await download).suggestedFilename()).toMatch(/^smarthealth-\d{8}-\d{4}-[a-f0-9]{8}\.shbk$/);
    expect(await sidewaysScroll(page)).toBeLessThanOrEqual(0);
    expect(problems).toEqual([]);
  });
}
