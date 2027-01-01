/* eslint-disable no-console */
/**
 * Runs backend-api (and optionally the seed) against the local Firebase Auth + Firestore
 * emulators with throw-away crypto keys. Never touches the real Firebase project or Redis.
 *
 *   npx firebase-tools emulators:start --only auth,firestore --project demo-smarthealth
 *   npm run dev:emulator -w backend-api            # API on :4000
 *   npm run dev:emulator -w backend-api -- --seed  # seed 5 demo accounts first, then serve
 *   npm run dev:emulator -w backend-api -- --seed-lite  # all 24 accounts, 30 doctors, 50 patients
 *   npm run dev:emulator -w backend-api -- --seed-lite --seed-only  # fill the emulators and stop
 *   npm run dev:emulator -w backend-api -- --dist  # serve the compiled dist/ build instead of src/
 */
import { createHash, generateKeyPairSync } from 'node:crypto';
import { existsSync } from 'node:fs';

const PROJECT_ID = process.env.EMULATOR_PROJECT_ID ?? 'demo-smarthealth';

/** Same key on every start, so restarting the API can still read what the emulator holds. Demo data only. */
const demoKey = (name: string): string =>
  createHash('sha256').update(`${PROJECT_ID}:${name}`).digest('base64');

function ed25519Pem(): string {
  const { privateKey } = generateKeyPairSync('ed25519');
  return (privateKey.export({ format: 'pem', type: 'pkcs8' }) as string).trim();
}

const env: Record<string, string> = {
  // NODE_ENV=test disables backend-api/.env hydration so production credentials are never loaded.
  NODE_ENV: 'test',
  APP_ENV: 'local',
  PORT: process.env.PORT ?? '4000',
  WEB_ORIGIN: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
  FIREBASE_PROJECT_ID: PROJECT_ID,
  FIREBASE_AUTH_EMULATOR_HOST: process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099',
  FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080',
  DEV_AUTO_VERIFY_STAFF: process.env.DEV_AUTO_VERIFY_STAFF ?? 'false',
  KEK_CURRENT_ID: 'k1',
  KEK_K1: demoKey('kek'),
  BLIND_INDEX_KEY: demoKey('blind-index'),
  RX_SIGNING_PRIVATE_KEY: ed25519Pem(),
  EMERGENCY_CARD_SIGNING_PRIVATE_KEY: ed25519Pem(),
  BIOMETRIC_TRANSFORM_SECRET: demoKey('biometric'),
};
for (const [k, v] of Object.entries(env)) process.env[k] = v;

const seedSteps = process.argv.includes('--seed-lite')
  ? [
      // The generated people are not in git; the fixed seed makes them the same on every machine.
      ...(existsSync('scripts/seed/generated/doctors.json')
        ? []
        : [['scripts/seed/generate-synthetic-egypt-data.ts', '--seed=2026', '--doctors=300']]),
      ['scripts/seed/seed-firestore.ts', '--preset=lite'],
      ['scripts/seed/seed-commerce.ts', '--apply'],
    ]
  : process.argv.includes('--seed')
    ? [['scripts/seed-firebase.ts']]
    : [];
for (const seedArgs of seedSteps) {
  const { spawnSync } = await import('node:child_process');
  const res = spawnSync(process.execPath, ['--import', 'tsx', ...seedArgs], {
    stdio: 'inherit',
    env: process.env,
  });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

if (process.argv.includes('--seed-only')) process.exit(0);

console.log(`backend-api -> Firebase emulators (project ${PROJECT_ID})`);
// --dist boots the compiled ESM build (proves `node dist/main.js` has no ERR_MODULE_NOT_FOUND).
await import(process.argv.includes('--dist') ? '../dist/main.js' : '../src/main.js');
