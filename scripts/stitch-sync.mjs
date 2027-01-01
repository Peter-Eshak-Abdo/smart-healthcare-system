#!/usr/bin/env node
/**
 * Stitch -> Code sync.
 *
 *   npm run stitch:sync                 detect changes, regenerate tokens/CSS/Dart, print Change Diff Report
 *   npm run stitch:sync -- --accept     also record the new baseline (manifest, tokens snapshot, lastSyncedAt)
 *   npm run stitch:sync -- --check      read-only; exit 1 when anything is pending (CI)
 *   npm run stitch:sync -- --tokens-only  only regenerate tokens.json / tokens.css / sh_colors.dart
 *
 * Input is the Stitch export folder (stitch.config.json -> exportDir). Stitch sits behind a Google
 * sign-in, so the export itself is fetched by /sync-stitch (Chrome) or by hand: Stitch > Export > .zip
 * (max 16 screens per zip) and extract into exportDir. This script never touches presentation code;
 * it only reports what changed so the UI layer can be updated surgically.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const ACCEPT = args.has('--accept');
const CHECK = args.has('--check');
const TOKENS_ONLY = args.has('--tokens-only');

const p = (...s) => join(ROOT, ...s);
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
const sha256 = (text) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
const writeIfChanged = (file, content) => {
  const prev = existsSync(file) ? readFileSync(file, 'utf8') : null;
  if (prev === content) return false;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  return true;
};

const cfg = readJson(p('stitch.config.json'));
const exportDir = p(cfg.exportDir);
const snapDir = p(cfg.snapshotDir);

if (!existsSync(join(exportDir, 'smarthealth_design_system.md'))) {
  console.error(`No Stitch export found in ${cfg.exportDir}/.
Export it: open ${cfg.stitchUrl} > Export > .zip (16 screens max per zip; do two batches),
extract both zips into ${cfg.exportDir}/, then rerun. Inside Claude Code just run /sync-stitch.`);
  process.exit(2);
}

// ---- minimal YAML (indent maps only: what the Stitch design-system front matter uses) ----------
function parseYamlMap(text) {
  const root = {};
  const stack = [{ indent: -1, obj: root }];
  for (const raw of text.split('\n')) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const indent = raw.match(/^ */)[0].length;
    const m = raw.trim().match(/^("?)([^":]+)\1:\s*(.*)$/);
    if (!m) continue;
    while (stack.at(-1).indent >= indent) stack.pop();
    const parent = stack.at(-1).obj;
    const [, , key, rest] = m;
    if (rest === '') {
      parent[key] = {};
      stack.push({ indent, obj: parent[key] });
    } else {
      parent[key] = rest.replace(/^"(.*)"$/, '$1');
    }
  }
  return root;
}

function parseDesignSystem(md) {
  const out = {};
  for (const block of md.matchAll(/```yaml\n([\s\S]*?)```/g)) Object.assign(out, parseYamlMap(block[1]));
  const need = ['colors', 'typography', 'spacing', 'rounded', 'motion'];
  const missing = need.filter((k) => !out[k]);
  if (missing.length) throw new Error(`design system is missing yaml blocks: ${missing.join(', ')}`);
  return out;
}

const dsText = readFileSync(join(exportDir, 'smarthealth_design_system.md'), 'utf8');
const ds = parseDesignSystem(dsText);

// ---- resolve semantic modes ---------------------------------------------------------------------
const HEX = /^#[0-9A-Fa-f]{6}$/;
function resolveColor(ref) {
  if (ref.startsWith('carry:')) return ref.slice(6).toUpperCase();
  let cur = ds.colors;
  for (const part of ref.split('.')) cur = cur?.[part];
  if (typeof cur !== 'string' || !HEX.test(cur)) {
    throw new Error(`tokenMap path "${ref}" does not resolve to a hex colour in the Stitch design system`);
  }
  return cur.toUpperCase();
}
const modes = {};
for (const [mode, map] of Object.entries(cfg.tokenMap)) {
  if (mode === '$comment') continue;
  modes[mode] = {};
  for (const [name, ref] of Object.entries(map)) if (name !== '$comment') modes[mode][name] = resolveColor(ref);
}

const tokens = {
  $generatedBy: 'scripts/stitch-sync.mjs — do not edit by hand; change the Stitch design and run npm run stitch:sync',
  source: cfg.stitchUrl,
  fonts: {
    display: ds.typography['display-lg'].fontFamily,
    body: ds.typography['body-md'].fontFamily,
    mono: ds.typography['mono-md'].fontFamily,
  },
  colors: ds.colors,
  typography: ds.typography,
  spacing: ds.spacing,
  rounded: ds.rounded,
  motion: ds.motion,
  modes,
};
const tokensText = JSON.stringify(tokens, null, 2) + '\n';
const tokensHash = sha256(JSON.stringify({ c: ds.colors, t: ds.typography, s: ds.spacing, r: ds.rounded, m: ds.motion }));

// ---- generated outputs --------------------------------------------------------------------------
function buildCss() {
  const standard = cfg.defaultMode ?? 'dark';
  const sel = (mode) =>
    mode === standard ? `:root, [data-theme="${mode}"]` : `[data-theme="${mode}"]`;
  // `:root` weighs as much as `[data-theme]`, so the standard colours come first or they win over the others.
  const ordered = Object.entries(modes).sort(([a], [b]) => Number(b === standard) - Number(a === standard));
  const blocks = ordered.map(
    ([mode, vars]) =>
      `${sel(mode)} {\n${Object.entries(vars).map(([k, v]) => `  --${k}: ${v};`).join('\n')}\n}`,
  );
  const shared = [
    `  --sh-font-display: "${tokens.fonts.display}", "${tokens.fonts.body}", system-ui, sans-serif;`,
    `  --sh-font-body: "${tokens.fonts.body}", "${tokens.fonts.display}", system-ui, sans-serif;`,
    `  --sh-font-mono: "${tokens.fonts.mono}", ui-monospace, monospace;`,
    ...Object.entries(ds.rounded).map(([k, v]) => `  --sh-radius-${k.toLowerCase()}: ${v};`),
    ...Object.entries(ds.spacing).map(([k, v]) => `  --sh-space-${k}: ${v};`),
    ...Object.entries(ds.motion).flatMap(([k, v]) => [
      `  --sh-motion-${k}-duration: ${v.duration};`,
      `  --sh-motion-${k}-easing: ${v.timingFunction};`,
    ]),
    ...[
      'electric-blue',
      'on-electric-blue',
      'bio-cyan',
      'emerald-verified',
      'amber-moderate',
      'critical-red',
      'emergency-accent',
      'on-emergency-accent',
    ].map(
      (k) => `  --sh-brand-${k}: ${ds.colors[k]};`,
    ),
  ];
  return `/* GENERATED by scripts/stitch-sync.mjs from packages/ui-tokens/tokens.json — do not edit by hand. */\n${blocks.join('\n\n')}\n\n:root {\n${shared.join('\n')}\n}\n`;
}

const dartColor = (hex) => `Color(0xFF${hex.slice(1)})`;
function buildDart(prev) {
  let out = prev.replace(/\/\/\/ Semantic colors matching [^\n]*\n\/\/\/ [^\n]*\n/, '');
  for (const mode of Object.keys(modes)) {
    const body = Object.entries(cfg.flutterFieldMap)
      .map(([field, css]) => `    ${field}: ${dartColor(modes[mode][css])},`)
      .join('\n');
    const re = new RegExp(`(static const ${mode} = ShColors\\(\\n)[\\s\\S]*?(\\n  \\);)`);
    if (!re.test(out)) throw new Error(`sh_colors.dart has no "static const ${mode} = ShColors(" block`);
    out = out.replace(re, `$1${body}$2`);
  }
  const header =
    '/// Semantic colors generated from packages/ui-tokens/tokens.json (Stitch design system) by\n' +
    '/// scripts/stitch-sync.mjs. Edit stitch.config.json tokenMap, not the values below.\n';
  return out.includes('Semantic colors generated') ? out : out.replace('@immutable', `${header}@immutable`);
}

// ---- contrast gate (WCAG) -----------------------------------------------------------------------
const lum = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const contrastFailures = [];
for (const [mode, v] of Object.entries(modes)) {
  const strict = mode === 'emergency' || mode === 'sunlight' ? 7 : 4.5;
  const pairs = [
    ['foreground/background', v.foreground, v.background, strict],
    ['card-foreground/card', v['card-foreground'], v.card, strict],
    ['primary-foreground/primary', v['primary-foreground'], v.primary, strict],
    ['muted-foreground/background', v['muted-foreground'], v.background, mode === 'emergency' ? 7 : 4.5],
    // Stitch's Emergency Neon (#FF1E42) is an accent for large/graphical alerts; AA large-text floor.
    ['destructive-foreground/destructive', v['destructive-foreground'], v.destructive, mode === 'emergency' ? 4.5 : 4.5],
  ];
  for (const [name, fg, bg, min] of pairs) {
    const r = ratio(fg, bg);
    if (r < min) contrastFailures.push(`${mode} ${name}: ${r.toFixed(2)} < ${min}`);
  }
}

// ---- write generated artefacts ------------------------------------------------------------------
const generated = [];
if (!CHECK) {
  if (writeIfChanged(p(cfg.tokensFile), tokensText)) generated.push(cfg.tokensFile);
  if (writeIfChanged(p(cfg.outputs.webCss), buildCss())) generated.push(cfg.outputs.webCss);
  const dartFile = p(cfg.outputs.flutterColors);
  if (writeIfChanged(dartFile, buildDart(readFileSync(dartFile, 'utf8')))) generated.push(cfg.outputs.flutterColors);
} else {
  const drift = [
    [cfg.tokensFile, tokensText],
    [cfg.outputs.webCss, buildCss()],
    [cfg.outputs.flutterColors, buildDart(readFileSync(p(cfg.outputs.flutterColors), 'utf8'))],
  ];
  for (const [f, c] of drift) if (!existsSync(p(f)) || readFileSync(p(f), 'utf8') !== c) generated.push(f);
}

if (TOKENS_ONLY) {
  console.log(generated.length ? `Tokens regenerated:\n  ${generated.join('\n  ')}` : 'Tokens already up to date.');
  if (contrastFailures.length) {
    console.error(`Contrast failures:\n  ${contrastFailures.join('\n  ')}`);
    process.exit(1);
  }
  process.exit(0);
}

// ---- hash + diff screens ------------------------------------------------------------------------
const manifestFile = join(snapDir, 'manifest.json');
const prev = existsSync(manifestFile) ? readJson(manifestFile) : { screens: {}, designSystemHash: null, tokensHash: null };
const screens = {};
for (const [id, s] of Object.entries(cfg.screenMap)) {
  const f = join(exportDir, s.src, 'code.html');
  if (existsSync(f)) {
    const text = readFileSync(f, 'utf8');
    screens[id] = { name: s.name, src: s.src, sha256: sha256(text), bytes: Buffer.byteLength(text) };
  }
}
const knownSrc = new Set(Object.values(cfg.screenMap).map((s) => s.src));
const unmapped = readdirSync(exportDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(exportDir, d.name, 'code.html')) && !knownSrc.has(d.name))
  .map((d) => d.name);

const added = Object.keys(screens).filter((id) => !prev.screens[id]);
const removed = Object.keys(prev.screens).filter((id) => !screens[id]);
const modified = Object.keys(screens).filter((id) => prev.screens[id] && prev.screens[id].sha256 !== screens[id].sha256);

const prevTokensFile = join(snapDir, 'tokens.snapshot.json');
const prevTokens = existsSync(prevTokensFile) ? readJson(prevTokensFile) : null;
const flat = (o, pre = '') =>
  Object.entries(o ?? {}).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${pre}${k}.`) : [[`${pre}${k}`, v]]));
const tokenDiff = { added: [], modified: [], removed: [] };
{
  const a = new Map(flat(prevTokens ? { c: prevTokens.colors, t: prevTokens.typography, s: prevTokens.spacing, r: prevTokens.rounded, m: prevTokens.motion } : {}));
  const b = new Map(flat({ c: ds.colors, t: ds.typography, s: ds.spacing, r: ds.rounded, m: ds.motion }));
  for (const [k, v] of b) {
    if (!a.has(k)) tokenDiff.added.push(`${k} = ${v}`);
    else if (a.get(k) !== v) tokenDiff.modified.push(`${k}: ${a.get(k)} -> ${v}`);
  }
  for (const k of a.keys()) if (!b.has(k)) tokenDiff.removed.push(k);
}

const tokenChanges = tokenDiff.added.length + tokenDiff.modified.length + tokenDiff.removed.length;
const pending = added.length + removed.length + modified.length + tokenChanges + unmapped.length;

// ---- report -------------------------------------------------------------------------------------
const targets = (id) => {
  const s = cfg.screenMap[id] ?? { web: [], mobile: [] };
  return [...(s.web ?? []), ...(s.mobile ?? [])].join(', ') || '(no existing target — new screen)';
};
const lines = ['# Stitch Change Diff Report', '', `Source: ${cfg.stitchUrl}`, `Last synced: ${cfg.lastSyncedAt ?? 'never'}`, ''];
const section = (title, ids, fmt) => {
  if (!ids.length) return;
  lines.push(`## ${title} (${ids.length})`, ...ids.map(fmt), '');
};
section('Screens added', added, (id) => `- ${id} ${screens[id].name} -> ${targets(id)}`);
section('Screens modified', modified, (id) => `- ${id} ${screens[id].name} -> ${targets(id)}`);
section('Screens removed', removed, (id) => `- ${id} ${prev.screens[id].name}`);
section('Unmapped export folders (add to screenMap)', unmapped, (d) => `- ${d}`);
section('Tokens added', tokenDiff.added, (t) => `- ${t}`);
section('Tokens modified', tokenDiff.modified, (t) => `- ${t}`);
section('Tokens removed', tokenDiff.removed, (t) => `- ${t}`);
if (generated.length) lines.push(`## Generated files updated (${generated.length})`, ...generated.map((g) => `- ${g}`), '');
if (contrastFailures.length) lines.push('## Contrast failures', ...contrastFailures.map((c) => `- ${c}`), '');
const report = lines.join('\n');

if (contrastFailures.length) console.error(`Contrast failures:\n  ${contrastFailures.join('\n  ')}`);

if (pending === 0 && generated.length === 0) {
  console.log(`Up to date — 0 pending changes (${Object.keys(screens).length} screens, tokens ${tokensHash.slice(0, 8)})`);
  process.exit(contrastFailures.length ? 1 : 0);
}

console.log(report);
if (!CHECK) writeIfChanged(join(snapDir, 'last-diff.md'), report + '\n');

if (ACCEPT && !CHECK) {
  const now = new Date().toISOString();
  const dsHash = sha256(dsText);
  writeIfChanged(manifestFile, JSON.stringify({ stitchUrl: cfg.stitchUrl, acceptedAt: now, designSystemHash: dsHash, tokensHash, screens }, null, 2) + '\n');
  writeIfChanged(prevTokensFile, JSON.stringify({ colors: ds.colors, typography: ds.typography, spacing: ds.spacing, rounded: ds.rounded, motion: ds.motion }, null, 2) + '\n');
  let cfgText = readFileSync(p('stitch.config.json'), 'utf8');
  cfgText = cfgText.replace(/"lastSyncedAt": [^,\n]*,/, `"lastSyncedAt": "${now}",`).replace(/"designSystemHash": [^,\n]*,/, `"designSystemHash": "${dsHash}",`);
  writeFileSync(p('stitch.config.json'), cfgText);
  writeIfChanged(join(snapDir, 'last-diff.md'), `# Stitch Change Diff Report\n\nUp to date — baseline accepted ${now}.\n`);
  console.log(`\nBaseline accepted ${now}. Rerun to confirm "Up to date — 0 pending changes".`);
} else if (!CHECK) {
  console.log(`Pending: ${pending} change(s). Update the mapped presentation files, then run: npm run stitch:sync -- --accept`);
}
process.exit(CHECK && (pending || generated.length) ? 1 : contrastFailures.length ? 1 : 0);
