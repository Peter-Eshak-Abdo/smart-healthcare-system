#!/usr/bin/env node
/**
 * Fails a Flutter RELEASE build when its --dart-define-from-file JSON is unusable:
 *   - API_BASE_URL missing, or pointing at localhost / 10.0.2.2 (cannot work on a real device)
 *   - a required FIREBASE_* value missing
 *   - any value with a trailing comma/quote pasted from the Firebase console snippet (login fails with
 *     "API key not valid")
 *
 *   node scripts/check-release-defines.mjs path/to/defines.json
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const REQUIRED = [
  'API_BASE_URL',
  'FIREBASE_API_KEY',
  'FIREBASE_APP_ID',
  'FIREBASE_MESSAGING_SENDER_ID',
  'FIREBASE_PROJECT_ID',
];

export function checkDefines(defines) {
  const problems = [];
  for (const key of REQUIRED) {
    const value = defines[key];
    if (typeof value !== 'string' || value.trim() === '') problems.push(`${key} is missing or empty`);
  }
  for (const [key, value] of Object.entries(defines)) {
    if (typeof value === 'string' && /[",;]\s*$/.test(value)) {
      problems.push(`${key} ends with a stray comma/quote (pasted from a console snippet)`);
    }
  }
  const api = String(defines.API_BASE_URL ?? '').trim();
  if (api) {
    if (!/^https:\/\//i.test(api)) problems.push('API_BASE_URL must be an https:// URL for release builds');
    if (/\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|\[::1\])(:|\/|$)/i.test(api)) {
      problems.push('API_BASE_URL points at a local host, which cannot work on a real device');
    }
  }
  return problems;
}

const file = process.argv[2];
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  if (!file) {
    process.stderr.write('usage: node scripts/check-release-defines.mjs <defines.json>\n');
    process.exit(2);
  }
  let defines;
  try {
    defines = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    process.stderr.write(`cannot read ${file}: ${err instanceof Error ? err.message : err}\n`);
    process.exit(2);
  }
  const problems = checkDefines(defines);
  if (problems.length) {
    process.stderr.write(`Release defines rejected:\n  - ${problems.join('\n  - ')}\n`);
    process.exit(1);
  }
  process.stdout.write('Release defines OK\n');
}
