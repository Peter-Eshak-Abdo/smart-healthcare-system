import { expect, test, type Page } from '@playwright/test';

/**
 * Role-by-role UI audit: every portal page must render without console/page errors, failed API
 * calls, raw i18n keys, horizontal overflow (desktop + phone width), and with the right direction.
 */
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'SmartHealth@2026!';

const ROLES = [
  {
    email: 'mona.patient@smarthealth.eg',
    home: '/patient',
    pages: ['/patient', '/patient/prescriptions', '/patient/appointments', '/patient/medicines', '/patient/security', '/patient/history', '/patient/health', '/patient/access', '/patient/contacts', '/patient/assistant', '/patient/scanner', '/patient/pharmacies', '/patient/orders', '/patient/payments', '/patient/profile'],
    forbidden: '/admin',
  },
  {
    email: 'karim.doctor@smarthealth.eg',
    home: '/doctor',
    pages: ['/doctor', '/doctor/clinic', '/doctor/patients', '/doctor/access/redeem', '/doctor/prescriptions', '/doctor/clinic/queue', '/doctor/clinic/leaves', '/doctor/clinic/team', '/doctor/clinic/settings', '/doctor/formulary', '/doctor/payments', '/doctor/ask', '/doctor/profile'],
    forbidden: '/pharmacy',
  },
  {
    email: 'salma.pharmacist@smarthealth.eg',
    home: '/pharmacy',
    pages: ['/pharmacy', '/pharmacy/history', '/pharmacy/orders', '/pharmacy/stock', '/pharmacy/shifts', '/pharmacy/payments', '/pharmacy/ask', '/pharmacy/profile'],
    forbidden: '/doctor',
  },
  {
    email: 'hany.manager@smarthealth.eg',
    home: '/pharmacy',
    pages: ['/pharmacy', '/pharmacy/orders', '/pharmacy/stock', '/pharmacy/shifts', '/pharmacy/team', '/pharmacy/settings', '/pharmacy/pos'],
    forbidden: '/desk',
  },
  { email: 'mai.staff@smarthealth.eg', home: '/pharmacy', pages: ['/pharmacy', '/pharmacy/orders', '/pharmacy/stock', '/pharmacy/shifts'], forbidden: '/admin' },
  { email: 'noha.secretary@smarthealth.eg', home: '/desk', pages: ['/desk', '/desk/payments', '/desk/leaves', '/desk/profile'], forbidden: '/doctor/patients' },
  { email: 'tarek.paramedic@smarthealth.eg', home: '/er', pages: ['/er', '/er/profile'], forbidden: '/admin' },
  {
    email: 'admin@smarthealth.eg',
    home: '/admin',
    pages: ['/admin', '/admin/users', '/admin/audit', '/admin/facilities', '/admin/security-flags', '/admin/emergency-review', '/admin/finance', '/admin/profile'],
    forbidden: '/er',
  },
] as const;

function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message.split('\n')[0]}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (/Failed to load resource/.test(text)) return;
    problems.push(`console: ${text.slice(0, 200)}`);
  });
  page.on('response', (res) => {
    const s = res.status();
    if (s < 400 || s === 401 || s === 403) return;
    problems.push(`http ${s}: ${res.request().method()} ${res.url()}`);
  });
  return problems;
}

async function audit(page: Page, path: string, problems: string[]) {
  await page.goto(path);
  await page.waitForLoadState('networkidle').catch(() => undefined);
  // Addresses such as e2e.doctor.desktop.1@example.test look like a key but are data.
  const body = (await page.locator('body').innerText()).replace(/\S+@\S+/g, '');
  const raw = body.match(/\b(auth|errors|nav|patient|admin|doctor|pharmacy|er|common)\.[a-zA-Z_]+(\.[a-zA-Z_]+)*\b/);
  if (raw) problems.push(`raw i18n key on ${path}: ${raw[0]}`);
  if (/حصلت مشكلة مش متوقعة|Something went wrong/.test(body)) problems.push(`error boundary on ${path}`);
  if (/undefined|NaN|\[object Object\]/.test(body)) problems.push(`undefined/NaN text on ${path}`);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 2) problems.push(`horizontal overflow ${overflow}px on ${path} @${page.viewportSize()?.width}`);
}

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
};

for (const role of ROLES) for (const [device, viewport] of Object.entries(VIEWPORTS)) {
  test(`UI audit: ${role.email} (${device})`, async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize(viewport);
    await page.goto('/login');
    await page.locator('#login-email').fill(role.email);
    await page.locator('#login-password').fill(DEMO_PASSWORD);
    await page.getByRole('button', { name: 'دخول', exact: true }).click();
    await page.waitForURL(new RegExp(`${role.home}$`));
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    for (const p of role.pages) await audit(page, p, problems);

    // English locale renders LTR on the home page.
    await page.goto(`/en${role.home}`);
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

    // Another role's portal -> clean not-authorized page (never a crash or a login loop).
    await page.goto(role.forbidden);
    await page.waitForURL(/not-authorized/);
    await expect(page.locator('body')).not.toContainText('Internal Server Error');

    expect(problems).toEqual([]);
  });
}
