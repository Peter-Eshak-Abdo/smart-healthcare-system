// Writes the governorates and districts of the shared contracts into the phone app, so both use one list.
// `--check` only says whether the file is up to date.
import { readFileSync, writeFileSync } from 'node:fs';
import { EGYPT_GEO } from '../packages/contracts/dist/geo/egypt.js';

const file = new URL('../mobile-app/assets/geo/egypt.json', import.meta.url);
const json = `${JSON.stringify(EGYPT_GEO)}\n`;
if (!process.argv.includes('--check')) writeFileSync(file, json);
else if (readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== json) {
  console.error('mobile-app/assets/geo/egypt.json is old. Run: npm run geo:build');
  process.exit(1);
}
console.log(`${EGYPT_GEO.length} governorates, ${EGYPT_GEO.reduce((n, g) => n + g.districts.length, 0)} districts`);
