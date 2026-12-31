/* global console, process */
/**
 * How much script and font a visitor downloads for each page, compressed, from the last `npm run build`:
 *
 *   node scripts/page-weight.mjs           # table
 *   node scripts/page-weight.mjs --check   # fails if a page is heavier than its limit
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = 320;
const root = path.join(import.meta.dirname, '..', '.next');
const app = path.join(root, 'server', 'app');
const sizes = new Map();
const gzip = (file) => {
  if (!sizes.has(file)) sizes.set(file, gzipSync(fs.readFileSync(path.join(root, file))).length);
  return sizes.get(file);
};
const kb = (files) => Math.round([...files].reduce((sum, f) => sum + gzip(f), 0) / 1024);

const shared = JSON.parse(fs.readFileSync(path.join(root, 'build-manifest.json'), 'utf8')).rootMainFiles;
const rows = [];
for (const file of fs.readdirSync(app, { recursive: true })) {
  if (!file.endsWith('page_client-reference-manifest.js')) continue;
  const context = vm.createContext({ globalThis: {} });
  vm.runInContext(fs.readFileSync(path.join(app, file), 'utf8'), context);
  const [manifest] = Object.values(context.globalThis.__RSC_MANIFEST);
  const scripts = new Set([...shared, ...Object.values(manifest.entryJSFiles ?? {}).flat()]);
  const fonts = Object.values(JSON.parse(fs.readFileSync(path.join(root, 'server', 'next-font-manifest.json'), 'utf8')).app).flat();
  rows.push({
    page: file.replaceAll('\\', '/').replace(/^\[locale\]/, '').replace(/\/\([^)]+\)/g, '').replace('/page_client-reference-manifest.js', '') || '/',
    'script KB': kb(scripts),
    'preloaded fonts': new Set(fonts).size,
    'font KB': Math.round([...new Set(fonts)].reduce((sum, f) => sum + fs.statSync(path.join(root, f)).size, 0) / 1024),
  });
}
rows.sort((a, b) => b['script KB'] - a['script KB']);
console.table(rows);

const heavy = rows.filter((r) => r['script KB'] > LIMIT_KB);
if (process.argv.includes('--check') && heavy.length > 0) {
  console.error(`Heavier than ${LIMIT_KB} KB: ${heavy.map((r) => r.page).join(', ')}`);
  process.exit(1);
}
