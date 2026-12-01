// Validates packages/ui-tokens/tokens.json: shape, hex values, parity across modes, WCAG contrast.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { checkContrast } from './contrast.mjs';

const REQUIRED_MODES = ['light', 'dark', 'emergency', 'sunlight'];
const HEX = /^#[0-9A-F]{6}$/;

export function validateTokens(tokens) {
  const errors = [];
  for (const key of ['fonts', 'colors', 'typography', 'spacing', 'rounded', 'motion', 'modes']) {
    if (!tokens[key] || typeof tokens[key] !== 'object') errors.push(`missing "${key}"`);
  }
  if (errors.length) return errors;

  for (const f of ['display', 'body', 'mono']) {
    if (!tokens.fonts[f]) errors.push(`fonts.${f} is empty`);
  }
  for (const mode of REQUIRED_MODES) {
    if (!tokens.modes[mode]) errors.push(`modes.${mode} is missing`);
  }
  if (errors.length) return errors;

  const reference = Object.keys(tokens.modes.dark).sort();
  for (const mode of REQUIRED_MODES) {
    const names = Object.keys(tokens.modes[mode]).sort();
    if (names.join() !== reference.join()) {
      errors.push(`modes.${mode} variable set differs from modes.dark`);
    }
    for (const [name, value] of Object.entries(tokens.modes[mode])) {
      if (!HEX.test(value)) errors.push(`modes.${mode}.${name} is not an uppercase #RRGGBB hex (${value})`);
    }
  }
  // Contrast is only meaningful once every mode is structurally valid.
  if (errors.length === 0) {
    for (const r of checkContrast(tokens.modes)) {
      if (!r.ok) errors.push(`contrast ${r.name}: ${r.ratio.toFixed(2)} < ${r.min}`);
    }
  }
  return errors;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const file = resolve(dirname(fileURLToPath(import.meta.url)), '../tokens.json');
  const errors = validateTokens(JSON.parse(readFileSync(file, 'utf8')));
  if (errors.length) {
    process.stderr.write(`ui-tokens validation failed:\n  ${errors.join('\n  ')}\n`);
    process.exit(1);
  }
  process.stdout.write('ui-tokens: tokens.json is valid\n');
}
