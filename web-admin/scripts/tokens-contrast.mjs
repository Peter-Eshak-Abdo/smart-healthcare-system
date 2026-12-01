import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { checkContrast } from '../../packages/ui-tokens/scripts/contrast.mjs';

// Source of truth: packages/ui-tokens/tokens.json (generated from the Stitch design system).
const tokensPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../packages/ui-tokens/tokens.json');
const { modes } = JSON.parse(readFileSync(tokensPath, 'utf8'));

let failed = false;
for (const { name, ratio, min, ok } of checkContrast(modes)) {
  if (ok) {
    process.stdout.write(`PASS ${name}: ${ratio.toFixed(2)} >= ${min}\n`);
  } else {
    process.stderr.write(`FAIL ${name}: ${ratio.toFixed(2)} < ${min}\n`);
    failed = true;
  }
}

if (failed) {
  process.exit(1);
}
