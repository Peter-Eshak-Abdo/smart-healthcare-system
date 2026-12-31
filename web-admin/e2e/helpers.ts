import type { Page } from '@playwright/test';

export const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'SmartHealth@2026!';

export const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
} as const;

export async function signIn(page: Page, email: string, home: string): Promise<void> {
  await page.goto('/login');
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await page.waitForURL(new RegExp(`${home}$`));
}

/** Fails a test on anything a user would notice: script errors, failed calls, sideways scrolling. */
export function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message.split('\n')[0]}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !/Failed to load resource/.test(msg.text())) {
      problems.push(`console: ${msg.text().slice(0, 200)}`);
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400) problems.push(`http ${res.status()}: ${res.request().method()} ${res.url()}`);
  });
  return problems;
}

export async function sidewaysScroll(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

/** Saves a picture for the documentation when E2E_SHOTS names a folder. */
export async function shot(page: Page, name: string): Promise<void> {
  const folder = process.env.E2E_SHOTS;
  if (!folder || name.includes('tablet')) return;
  await page.evaluate(() => document.querySelector('.firebase-emulator-warning')?.remove());
  await page.waitForTimeout(900); // entrance animations
  await page.screenshot({ path: `${folder}/${name}.png` });
}

export const digits = (n: number): string => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
