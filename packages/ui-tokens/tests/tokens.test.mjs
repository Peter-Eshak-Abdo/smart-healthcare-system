import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkContrast, contrastRatio } from '../scripts/contrast.mjs';
import { validateTokens } from '../scripts/validate.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const tokens = JSON.parse(readFileSync(resolve(here, '../tokens.json'), 'utf8'));

test('tokens.json is valid', () => {
  assert.deepEqual(validateTokens(tokens), []);
});

test('Dark is a full theme and the UI-08 prototype palette is in place', () => {
  assert.equal(tokens.modes.dark.background, '#0B1220');
  assert.equal(tokens.modes.dark.primary, '#60A5FA');
  assert.equal(tokens.modes.emergency.background, '#000000');
  assert.equal(tokens.modes.emergency.destructive, '#FF3B30');
  assert.equal(tokens.modes.sunlight.primary, '#0040C1');
  assert.deepEqual(tokens.fonts, { display: 'Cairo', body: 'IBM Plex Sans Arabic', mono: 'Inter' });
});

test('every mode meets its WCAG contrast floor', () => {
  const failing = checkContrast(tokens.modes).filter((r) => !r.ok);
  assert.deepEqual(failing, []);
});

test('the standard colours stand before every other theme, or Light would never show', () => {
  const css = readFileSync(resolve(here, '../../../web-admin/app/tokens.css'), 'utf8');
  for (const mode of ['light', 'emergency', 'sunlight']) assert.ok(css.indexOf(':root, [data-theme="dark"]') < css.indexOf(`[data-theme="${mode}"]`), mode);
});

test('contrastRatio is correct for known pairs', () => {
  assert.ok(Math.abs(contrastRatio('#000000', '#FFFFFF') - 21) < 0.01);
  assert.ok(Math.abs(contrastRatio('#777777', '#777777') - 1) < 0.01);
});

test('validateTokens rejects a broken token set', () => {
  const broken = structuredClone(tokens);
  broken.modes.dark.primary = 'blue';
  delete broken.modes.light.card;
  const errors = validateTokens(broken);
  assert.ok(errors.some((e) => e.includes('modes.dark.primary')));
  assert.ok(errors.some((e) => e.includes('variable set differs')));
});

test('validateTokens rejects low-contrast text', () => {
  const low = structuredClone(tokens);
  low.modes.light.foreground = '#F8FAFC';
  assert.ok(validateTokens(low).some((e) => e.startsWith('contrast light-fg-bg')));
});
