#!/usr/bin/env node
/**
 * Starts web-admin against the local Firebase Auth emulator + backend-api (dev:emulator).
 * Real Firebase credentials from .env.local are overridden so nothing touches production.
 *
 *   npm run dev:emulator -w web-admin            # next dev on :3000
 *   npm run dev:emulator -w web-admin -- build   # production build wired to the emulators
 *   npm run dev:emulator -w web-admin -- start   # next start on that build (PORT=3100 to change port)
 */
import { spawn } from 'node:child_process';
import process from 'node:process';
import { URL } from 'node:url';

const projectId = process.env.EMULATOR_PROJECT_ID ?? 'demo-smarthealth';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';

const env = {
  ...process.env,
  NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000',
  NEXT_PUBLIC_FIREBASE_API_KEY: 'fake-api-key',
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: projectId,
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: `${projectId}.appspot.com`,
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '000000000000',
  NEXT_PUBLIC_FIREBASE_APP_ID: '1:000000000000:web:emulator',
  NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST: authHost,
  FIREBASE_AUTH_EMULATOR_HOST: authHost,
  FIREBASE_PROJECT_ID: projectId,
  // Empty values win over .env.local, so the Admin SDK runs credential-less against the emulator.
  FIREBASE_CLIENT_EMAIL: '',
  FIREBASE_PRIVATE_KEY: '',
  FIREBASE_SERVICE_ACCOUNT_JSON: '',
};

const mode = ['start', 'build'].includes(process.argv[2] ?? '') ? process.argv[2] : 'dev';
const port = /^\d+$/.test(process.env.PORT ?? '') ? process.env.PORT : '3000';
// Run Next's CLI with the current Node binary (no shell, works the same on Windows/macOS/Linux).
const nextBin = new URL('../node_modules/next/dist/bin/next', import.meta.url);
const resolvedBin = (await import('node:fs')).existsSync(nextBin)
  ? nextBin
  : new URL('../../node_modules/next/dist/bin/next', import.meta.url);
const args = mode === 'build' ? [mode] : [mode, '-p', port];
const child = spawn(process.execPath, [resolvedBin.pathname.replace(/^\/([A-Za-z]:)/, '$1'), ...args], {
  stdio: 'inherit',
  env,
});
child.on('exit', (code) => process.exit(code ?? 0));
