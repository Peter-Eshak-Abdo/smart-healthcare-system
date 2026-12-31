/**
 * Pictures of real code for the documentation: docs/assets/code_images/<id>.png
 *   node scripts/docs/render-code.mjs [part of an id]
 * Each block starts at the line that matches `from` and ends where that block closes. Needs Chrome and Pygments.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const MAX = 52;
const out = 'docs/assets/code_images';
mkdirSync(out, { recursive: true });
const only = process.argv[2] ?? '';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ deviceScaleFactor: 2.5, viewport: { width: 1200, height: 900 } });

for (const s of JSON.parse(readFileSync('scripts/docs/snippets.json', 'utf8')).filter((x) => x.id.includes(only))) {
  const all = readFileSync(s.file, 'utf8').split(/\r?\n/);
  const start = all.findIndex((l) => new RegExp(`^${s.from}`).test(l));
  if (start < 0) throw new Error(`${s.id}: "${s.from}" is not in ${s.file}`);
  const indent = /^\s*/.exec(all[start])[0];
  let end = start + 1;
  while (end < all.length && !(all[end].startsWith(indent) && /^[}\])]/.test(all[end].slice(indent.length)) && !/[({[]$/.test(all[end]) && !/=> ?\{$/.test(all[end]))) end += 1;
  const cut = end - start + 1 > MAX;
  const rows = all.slice(start, cut ? start + MAX : end + 1).map((l) => (l.startsWith(indent) ? l.slice(indent.length) : l.trimStart()));
  const lexer = s.file.endsWith('.dart') ? 'dart' : s.file.endsWith('.js') ? 'javascript' : s.file.endsWith('.css') ? 'css' : 'typescript';
  const p = spawnSync('python', ['-X', 'utf8', '-m', 'pygments', '-f', 'html', '-l', lexer, '-O', 'style=one-dark,noclasses=True,nowrap=True,stripnl=False'], { input: rows.join('\n'), encoding: 'utf8' });
  if (p.status !== 0) throw new Error(p.stderr);
  const code = p.stdout.replace(/\n$/, '').split('\n');
  const more = cut ? `<tr><td></td><td class="more">... ${end + 1 - start - MAX} more lines</td></tr>` : '';
  await page.setContent(`<style>
    body{margin:0;background:#fff}#w{display:inline-block;min-width:760px;background:#282c34;border-radius:10px;overflow:hidden;font-family:Consolas,monospace}
    #h{display:flex;align-items:center;gap:8px;padding:11px 16px;background:#21252b;color:#abb2bf;font-size:14px}
    i{width:12px;height:12px;border-radius:50%}#h span{margin-inline-start:12px}
    table{border-collapse:collapse;margin:10px 18px 14px 0;font-size:14.5px;line-height:1.5;color:#abb2bf}
    td{padding:0;white-space:pre-wrap;max-width:900px;overflow-wrap:anywhere;unicode-bidi:plaintext}td:first-child{width:52px;min-width:52px;text-align:right;padding-right:16px;color:#636d83;vertical-align:top}.more{color:#7f848e;font-style:italic}</style>
    <div id="w"><div id="h"><i style="background:#ff5f56"></i><i style="background:#ffbd2e"></i><i style="background:#27c93f"></i><span>${esc(s.file)}</span></div>
    <table>${code.map((c, i) => `<tr><td>${start + 1 + i}</td><td>${c || ' '}</td></tr>`).join('')}${more}</table></div>`);
  await page.locator('#w').screenshot({ path: `${out}/${s.id}.png`, omitBackground: true });
  const b = await page.locator('#w').boundingBox();
  console.log(s.id, `${rows.length} lines`, `${Math.round(b.width)}x${Math.round(b.height)}`, cut ? 'shortened' : '');
}
await browser.close();
