/* eslint-disable no-console */
/**
 * Builds the knowledge that the apps carry with them, so that the assistant answers without internet:
 * the red-flag rules of this server, the topics written by hand, and the Egyptian medicine list.
 *
 *   npm run offline:build            # writes the kit for the web portal and for the app
 *   npm run offline:build -- --check # fails when a file is out of date
 *
 * Both apps run the same rules as this server. `cases.json` holds this server's answer to every test phrase, and the
 * tests of both apps compare themselves with it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ASKING, evaluateRedFlags, NEGATED, normalize, RULES } from '../src/ai/triage/red-flags.js';

const root = path.join(import.meta.dirname, '..', '..');
const read = (file: string) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));

interface Topic { id: string; words: string[] }
interface Phrases { emergencies: string[]; calm: string[]; topics: Array<[string, string | null]>; medicines: Array<[string, string | null]> }
interface Drug {
  brandNameEn: string; brandNameAr: string; activeIngredients: string[]; genericNameEn: string; dosageForm: string;
  strength: string; timingInstructionAr: string; timingInstructionEn: string; requiresPrescription: boolean;
}
interface Interaction {
  ingredient_a: string; ingredient_b: string; severity: string; mechanism_ar: string; mechanism_en: string;
  management_ar: string; management_en: string;
}

export function buildKit() {
  const topics = read('packages/offline-kit/topics.json') as Topic[];
  const phrases = read('packages/offline-kit/phrases.json') as Phrases;
  const drugs = read('backend-api/src/ai/datasets/egypt-drugs-dataset.json') as Drug[];
  const { ddi_rules } = read('backend-api/src/ai/datasets/drug-interactions-dataset.json') as { ddi_rules: Interaction[] };

  const plain = (text: string) => normalize(text).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  // A brand named like an everyday word would answer questions nobody asked about it.
  const everyday = new Set(
    [...phrases.emergencies, ...phrases.calm, ...phrases.topics.map(([q]) => q), ...topics.flatMap((t) => t.words)].flatMap((t) => plain(t).split(' ')),
  );
  const index = <T>(list: T[], value: T, same: (a: T, b: T) => boolean) => {
    const at = list.findIndex((x) => same(x, value));
    return at >= 0 ? at : list.push(value) - 1;
  };
  const timings: Array<{ ar: string; en: string }> = [];
  const ingredients: string[] = [];
  const medicines = drugs.flatMap((d) => {
    const keys = [d.brandNameEn, d.brandNameAr].map((n) => plain(n).split(' ')[0] ?? '').filter((k) => k.length >= 4 && !everyday.has(k));
    if (keys.length === 0) return [];
    return [
      {
        k: [...new Set(keys)],
        en: d.brandNameEn,
        ar: d.brandNameAr,
        g: d.genericNameEn,
        s: d.strength === 'Standard' ? '' : d.strength,
        f: d.dosageForm,
        t: index(timings, { ar: d.timingInstructionAr, en: d.timingInstructionEn }, (a, b) => a.ar === b.ar && a.en === b.en),
        i: d.activeIngredients.map((name) => index(ingredients, name, (a, b) => a === b)),
        rx: d.requiresPrescription ? 1 : 0,
      },
    ];
  });
  const kit = {
    rules: RULES.map((r) => ({
      id: r.id, level: r.level, specialty: r.specialtyCode, crisis: r.crisis ?? false,
      all: r.all.map((re) => re.source), ar: r.replyAr, en: r.replyEn,
    })),
    negated: NEGATED.source,
    asking: ASKING.source,
    topics: topics.map((t) => ({ ...t, words: [...new Set(t.words.map(plain))] })),
    timings,
    medicines,
    interactions: ddi_rules
      .map((r) => ({
        a: ingredients.indexOf(r.ingredient_a), b: ingredients.indexOf(r.ingredient_b), level: r.severity,
        ar: `${r.mechanism_ar} ${r.management_ar}`, en: `${r.mechanism_en} ${r.management_en}`,
      }))
      .filter((r) => r.a >= 0 && r.b >= 0),
  };
  const cases = {
    redFlags: [...phrases.emergencies, ...phrases.calm].map((text) => ({
      text, level: evaluateRedFlags(text).highestLevel, rules: evaluateRedFlags(text).ruleIds,
    })),
    topics: phrases.topics.map(([text, topic]) => ({ text, topic })),
    medicines: phrases.medicines.map(([text, brand]) => ({ text, brand })),
  };
  return { kit: `${JSON.stringify(kit)}\n`, cases: `${JSON.stringify(cases, null, 1)}\n` };
}

export const OUTPUTS = {
  kit: ['web-admin/public/offline/kit.json', 'mobile-app/assets/offline/kit.json'],
  cases: ['packages/offline-kit/cases.json'],
} as const;

if (process.argv[1]?.endsWith('build-offline-kit.ts')) {
  const built = buildKit();
  let stale = false;
  for (const [name, files] of Object.entries(OUTPUTS)) {
    for (const file of files) {
      const text = built[name as keyof typeof OUTPUTS];
      const target = path.join(root, file);
      const same = fs.existsSync(target) && fs.readFileSync(target, 'utf8').replaceAll('\r\n', '\n') === text;
      if (!same && process.argv.includes('--check')) stale = true;
      else if (!same) fs.writeFileSync(target, text);
      console.log(`${same ? 'up to date' : stale ? 'OUT OF DATE' : 'written'}  ${file}  ${Math.round(text.length / 1024)} KB`);
    }
  }
  if (stale) process.exit(1);
}
