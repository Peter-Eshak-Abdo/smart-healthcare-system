import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// Source of truth: packages/ui-tokens/tokens.json (generated from the Stitch design system).
const tokensPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../packages/ui-tokens/tokens.json');
const { modes } = JSON.parse(readFileSync(tokensPath, 'utf8'));

function relativeLuminance(hex) {
  const num = Number.parseInt(hex.replace('#', ''), 16);
  const srgb = [(num >> 16) & 255, (num >> 8) & 255, num & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

function contrastRatio(fg, bg) {
  const [hi, lo] = [relativeLuminance(fg), relativeLuminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

// Emergency / Sunlight demand AAA (7:1). Stitch's Emergency Neon (#FF1E42) is an accent for
// large text and graphics only, so destructive pairs use the AA floor (4.5:1) in every mode.
const PAIRS = [];
for (const [mode, v] of Object.entries(modes)) {
  const strict = mode === 'emergency' || mode === 'sunlight' ? 7 : 4.5;
  PAIRS.push(
    [`${mode}-fg-bg`, v.foreground, v.background, strict],
    [`${mode}-card-fg`, v['card-foreground'], v.card, strict],
    [`${mode}-primary-btn`, v['primary-foreground'], v.primary, strict],
    [`${mode}-muted-fg`, v['muted-foreground'], v.background, strict],
    [`${mode}-destructive-btn`, v['destructive-foreground'], v.destructive, 4.5],
  );
}

let failed = false;
for (const [name, fg, bg, minRatio] of PAIRS) {
  const ratio = contrastRatio(fg, bg);
  if (ratio < minRatio) {
    process.stderr.write(`FAIL ${name}: ${ratio.toFixed(2)} < ${minRatio}\n`);
    failed = true;
  } else {
    process.stdout.write(`PASS ${name}: ${ratio.toFixed(2)} >= ${minRatio}\n`);
  }
}

if (failed) {
  process.exit(1);
}
