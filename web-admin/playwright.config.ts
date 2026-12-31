import { defineConfig } from '@playwright/test';

/**
 * Browser E2E for the auth lifecycle. Expects these to be running first (see BUILD-PROGRESS.md):
 *   npx firebase-tools emulators:start --only auth,firestore --project demo-smarthealth
 *   npm run dev:emulator -w backend-api -- --seed
 *   npm run dev:emulator -w web-admin
 * Uses the locally installed Google Chrome (no Playwright browser download needed).
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_WEB_BASE_URL ?? 'http://localhost:3000',
    channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome',
    headless: true,
    locale: 'ar-EG',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
