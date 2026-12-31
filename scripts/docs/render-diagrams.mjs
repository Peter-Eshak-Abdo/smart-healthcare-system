/**
 * Draws every diagram of the documentation into docs/assets/diagrams (PNG, 3x).
 *   node scripts/docs/render-diagrams.mjs [part of a name]
 * Needs Chrome and, for the Mermaid ones, internet (a pinned Mermaid version is loaded from jsDelivr).
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import activities from './diagrams/activities.mjs';
import dataflow from './diagrams/dataflow.mjs';
import mermaidSources from './diagrams/mermaid.mjs';
import usecases from './diagrams/usecases.mjs';

const only = process.argv[2] ?? '';
const out = 'docs/assets/diagrams';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ deviceScaleFactor: 3, viewport: { width: 1600, height: 1200 } });
await page.setContent('<style>body{margin:0;background:#fff}#d{display:inline-block;padding:14px;background:#fff}#d svg{display:block}</style><div id="d"></div>');
const wanted = (o) => Object.entries(o).filter(([n]) => n.includes(only));
let bad = 0;

async function save(name) {
  const box = await page.locator('#d').boundingBox();
  await page.setViewportSize({ width: Math.max(800, Math.ceil(box.width)), height: Math.max(600, Math.ceil(box.height)) });
  await page.locator('#d').screenshot({ path: `${out}/${name}.png` });
  // Text outside the picture would be cut off without anybody noticing.
  const cut = await page.evaluate(() => {
    const s = document.querySelector('#d svg').getBoundingClientRect();
    return [...document.querySelectorAll('#d text, #d foreignObject')].filter((t) => { const b = t.getBoundingClientRect(); return b.width && (b.left < s.left - 1 || b.right > s.right + 1 || b.top < s.top - 1 || b.bottom > s.bottom + 1); }).length;
  });
  if (cut) bad += 1;
  console.log(name, `${Math.round(box.width)}x${Math.round(box.height)}`, cut ? `CUT OFF: ${cut}` : '');
}

for (const [name, draw] of [...wanted(usecases), ...wanted(dataflow), ...wanted(activities)]) {
  await page.evaluate((s) => { document.querySelector('#d').innerHTML = s; }, draw());
  await save(name);
}
const charts = wanted(mermaidSources);
if (charts.length) {
  await page.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.min.js' });
  await page.evaluate(() => window.mermaid.initialize({
    startOnLoad: false, theme: 'base', fontFamily: 'Segoe UI, Arial, sans-serif',
    themeVariables: { fontSize: '15px', primaryColor: '#eff6ff', primaryBorderColor: '#3b82f6', primaryTextColor: '#0f172a', lineColor: '#475569', secondaryColor: '#f0fdf4', tertiaryColor: '#f8fafc', clusterBkg: '#f8fafc', clusterBorder: '#94a3b8', noteBkgColor: '#fffbeb', noteBorderColor: '#d97706', actorBkg: '#dbeafe', actorTextColor: '#0f172a', actorBorder: '#1e3a8a', actorLineColor: '#cbd5e1', loopTextColor: '#1d4ed8', labelTextColor: '#0f172a', labelBoxBkgColor: '#dbeafe', labelBoxBorderColor: '#94a3b8', sequenceNumberColor: '#fff', signalColor: '#334155', activationBkgColor: '#dbeafe' },
    themeCSS: '.messageText,.loopText,.loopText>tspan{paint-order:stroke;stroke:#fff;stroke-width:5px;stroke-linejoin:round} .loopText,.loopText>tspan{font-weight:600}',
    flowchart: { useMaxWidth: false, htmlLabels: true, subGraphTitleMargin: { top: 6, bottom: 16 }, curve: 'basis', nodeSpacing: 34, rankSpacing: 38 },
    sequence: { useMaxWidth: false, mirrorActors: false, width: 116, height: 74, actorMargin: 30, messageFontSize: 16, noteFontSize: 15, actorFontSize: 16, wrap: true },
    er: { useMaxWidth: false }, state: { useMaxWidth: false },
  }));
  for (const [name, text] of charts) {
    await page.evaluate(async ([n, t]) => { document.querySelector('#d').innerHTML = (await window.mermaid.render(`g-${n}`, t)).svg; }, [name, text]);
    await save(name);
  }
}
await browser.close();
if (bad) process.exit(1);
