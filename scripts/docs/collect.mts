/** Reads facts out of the code for the documentation: npx tsx scripts/docs/collect.mts -> scripts/docs/facts.json */
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'yaml';
import { ERROR_HTTP_STATUS } from '../../packages/contracts/src/errors.js';
import { RULES } from '../../backend-api/src/ai/triage/red-flags.js';
import { COLLECTIONS } from '../../backend-api/src/firebase/firestore-types.js';
import { NOTIFICATION_TEMPLATES, renderCopy, routeOf } from '../../backend-api/src/integrations/notification-catalog.js';
import { BUCKET_CONFIGS } from '../../backend-api/src/middleware/rate-limit.js';
import { ROLE_PERMISSIONS } from '../../backend-api/src/security/permissions.js';

const read = (p: string) => readFileSync(p, 'utf8');
const json = (p: string) => JSON.parse(read(p));
const api = yaml.parse(read('packages/contracts/openapi/smarthealth.v1.yaml'));
const endpoints = Object.entries<any>(api.paths).flatMap(([path, ops]) =>
  Object.entries<any>(ops).map(([method, op]) => ({ method: method.toUpperCase(), path, summary: op.summary ?? '', tag: op.tags?.[0] ?? 'Other', ok: Object.keys(op.responses).filter((s) => s < '300').join(', ') })),
);
const tests = (dir: string, match: RegExp, call: RegExp) => {
  const out: { file: string; tests: number }[] = [];
  const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (match.test(n)) out.push({ file: n, tests: (read(p).match(call) ?? []).length }); } };
  walk(dir);
  return out;
};
const lines = (dir: string, ext: RegExp) => execSync(`git ls-files ${dir}`, { encoding: 'utf8' }).split('\n').filter((f) => ext.test(f)).reduce((a, f) => ({ files: a.files + 1, lines: a.lines + read(f).split('\n').length }), { files: 0, lines: 0 });
const deps = (p: string) => { const j = json(p); return { ...j.dependencies, ...j.devDependencies }; };
const drugs = json('backend-api/src/ai/datasets/drugs-dataset.json');
const ddi = json('backend-api/src/ai/datasets/drug-interactions-dataset.json');
const triage = json('backend-api/src/ai/datasets/conditions-triage-dataset.json');

writeFileSync('scripts/docs/facts.json', JSON.stringify({
  permissions: ROLE_PERMISSIONS,
  buckets: BUCKET_CONFIGS,
  errors: ERROR_HTTP_STATUS,
  collections: Object.values(COLLECTIONS),
  endpoints,
  notifications: NOTIFICATION_TEMPLATES.map((t: string) => ({ template: t, ar: renderCopy(t, 'ar'), en: renderCopy(t, 'en'), route: routeOf(t) })),
  redFlags: RULES.map((r: any) => ({ id: r.id, level: r.level, specialty: r.specialtyCode, crisis: Boolean(r.crisis), replyEn: r.replyEn, replyAr: r.replyAr })),
  datasets: {
    drugs: drugs.length,
    ingredients: new Set(drugs.flatMap((d: any) => d.active_ingredients)).size,
    classes: new Set(drugs.flatMap((d: any) => d.drug_classes)).size,
    interactions: ddi.ddi_rules.map((r: any) => ({ id: r.rule_id, a: r.ingredient_a, b: r.ingredient_b, severity: r.severity, why: r.mechanism_en, what: r.management_en })),
    cross: ddi.cross_reactivity_rules,
    triage: triage.map((t: any) => ({ id: t.id, en: t.specialty_name_en, ar: t.specialty_name_ar, symptoms: t.symptoms_ar.slice(0, 4), flags: t.red_flags_en })),
  },
  tests: {
    backend: tests('backend-api/test', /\.test\.ts$/, /\b(it|test)(\.each\([^]*?\))?\(/g),
    web: tests('web-admin/tests', /\.test\.tsx?$/, /\b(it|test)(\.each\([^]*?\))?\(/g),
    e2e: tests('web-admin/e2e', /\.spec\.ts$/, /\btest\(/g),
    mobile: tests('mobile-app/test', /_test\.dart$/, /\btest(Widgets)?\(/g),
  },
  size: {
    contracts: lines('packages', /\.ts$/), backend: lines('backend-api/src', /\.ts$/), web: lines('web-admin', /\.(tsx?|css)$/),
    mobile: lines('mobile-app/lib', /\.dart$/), tests: lines('backend-api/test web-admin/tests web-admin/e2e mobile-app/test', /\.(ts|tsx|dart)$/),
  },
  versions: { backend: deps('backend-api/package.json'), web: deps('web-admin/package.json'), pubspec: yaml.parse(read('mobile-app/pubspec.yaml')).dependencies },
  tokens: json('packages/ui-tokens/tokens.json'),
}, null, 1));
