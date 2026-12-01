import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkDefines } from './check-release-defines.mjs';

const good = {
  API_BASE_URL: 'https://smart-healthcare-system-huyh.onrender.com',
  FIREBASE_API_KEY: 'AIzaSyExampleKey000000000000000000000',
  FIREBASE_APP_ID: '1:123456:web:abcdef',
  FIREBASE_MESSAGING_SENDER_ID: '123456',
  FIREBASE_PROJECT_ID: 'smart-healthcare-system-cce19',
};

test('accepts a complete production defines file', () => {
  assert.deepEqual(checkDefines(good), []);
});

test('rejects an empty or missing API_BASE_URL (issue #25)', () => {
  assert.ok(checkDefines({ ...good, API_BASE_URL: '' }).some((p) => p.includes('API_BASE_URL')));
  const { API_BASE_URL: _omit, ...rest } = good;
  assert.ok(checkDefines(rest).some((p) => p.includes('API_BASE_URL is missing')));
});

test('rejects localhost, emulator and plain-http API URLs', () => {
  for (const url of ['http://localhost:4000', 'https://localhost:4000', 'https://10.0.2.2:4000', 'http://api.example.com']) {
    assert.ok(checkDefines({ ...good, API_BASE_URL: url }).length > 0, url);
  }
});

test('rejects a trailing comma pasted from the Firebase console snippet', () => {
  assert.ok(checkDefines({ ...good, FIREBASE_API_KEY: 'AIzaSyExampleKey000000000000000000000",' }).some((p) => p.includes('FIREBASE_API_KEY')));
});

test('CLI exits 1 on bad defines and 0 on good ones', () => {
  const script = fileURLToPath(new URL('./check-release-defines.mjs', import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), 'defines-'));
  const badFile = join(dir, 'bad.json');
  const goodFile = join(dir, 'good.json');
  writeFileSync(badFile, JSON.stringify({ ...good, API_BASE_URL: '' }));
  writeFileSync(goodFile, JSON.stringify(good));
  assert.equal(spawnSync(process.execPath, [script, badFile]).status, 1);
  assert.equal(spawnSync(process.execPath, [script, goodFile]).status, 0);
});
