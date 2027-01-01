import { getEgyptDrugCatalog, getKnowledgeBase, normalizeText } from '../rag/retriever.js';

/** Words of medicine names that people also use for other things. */
const ORDINARY = new Set(
  (
    'vitamin vitamins calcium iron zinc magnesium potassium sodium water glucose sugar alcohol oxygen insulin protein caffeine cold night fast free plus active total care baby kids family power energy relax fresh clear clean natural extra ' +
    'advance advanced normal original forte rapid quick simple daily first ' +
    'حديد كالسيوم زنك ماغنسيوم بوتاسيوم صوديوم انسولين سكر ميه ماء اكسجين كحول فيتامين فيتامينات بروتين كافيين اكتيف بلس'
  ).split(' '),
);
const NOISE = /^(?:\d.*|mg|gm|g|ml|mcg|iu|tabs?|tablets?|caps?|capsules?|syrup|susp|suspension|amps?|ampoules?|vials?|cream|gel|oint|ointment|drops|sachets?|مجم|جم|مل|قرص|اقراص|كبسول|كبسوله|كبسولات|شراب|معلق|امبول|حقن|حقنه|كريم|مرهم|نقط|قطره|اكياس)$/;

let index: Map<string, string[]> | null = null;
/** Foreign names are written with different long vowels: بانادول and بنادول. Only for names with four consonants or more. */
let bySound: Map<string, string> | null = null;
const soundOf = (word: string): string | null => {
  if (!/^(?!ال|بال|وال|لل)[\u0621-\u064A]{6,}$/u.test(word)) return null;
  const s = word.replace(/[اويى]/g, '').replace(/ث/g, 'س').replace(/ڤ/g, 'ف');
  return s.length >= 4 ? s : null;
};

function names(): Map<string, string[]> {
  if (index) return index;
  const out = new Map<string, string[]>();
  const add = (raw: string, id: string) => {
    const words = normalizeText(raw).split(' ').filter((w) => w && !NOISE.test(w));
    const name = words.join(' ');
    if (words.length === 0 || words.length > 4 || name.length < 5 || ORDINARY.has(name)) return;
    const list = out.get(name) ?? [];
    if (!list.includes(id)) list.push(id);
    out.set(name, list);
  };
  for (const d of getKnowledgeBase().drugs) for (const n of [...d.brand_names_en, ...d.brand_names_ar, d.generic_name, d.generic_name_ar]) add(n, d.id);
  for (const d of getEgyptDrugCatalog().values()) for (const n of [d.brandNameEn, d.brandNameAr, d.genericNameEn, d.genericNameAr]) add(n, d.id);
  index = out;
  bySound = new Map();
  for (const name of out.keys()) {
    const sound = soundOf(name);
    if (sound && !bySound.has(sound)) bySound.set(sound, name);
  }
  return out;
}

export interface Mention {
  name: string;
  ids: string[];
}

/** Every medicine of the Egyptian catalogue that a text names, in either language, the longest names first. */
export function findMedicines(text: string): Mention[] {
  const words = normalizeText(text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))).split(' ');
  const known = names();
  const found: Mention[] = [];
  for (let i = 0; i < words.length; ) {
    let step = 1;
    for (let n = Math.min(4, words.length - i); n >= 1; n -= 1) {
      const bare = words.slice(i, i + n).join(' ');
      // Arabic joins "and", "with" and "the" to the word.
      const forms = [bare, bare.replace(/^(?:وال|بال|لل|ال|و|ب|ل)/, '')];
      const hit = forms.find((w) => known.has(w)) ?? forms.map((w) => bySound?.get(soundOf(w) ?? '')).find(Boolean);
      if (!hit) continue;
      if (!found.some((f) => f.name === hit)) found.push({ name: hit, ids: known.get(hit)! });
      step = n;
      break;
    }
    i += step;
  }
  return found;
}

/** Endings of international medicine names: they catch a name that no catalogue contains. */
const SUFFIX =
  /\b[a-z]{3,}(?:cillin|mycin|floxacin|cycline|azole|sartan|statin|olol|dipine|prazole|gliptin|gliflozin|formin|oxetine|azepam|zolam|caine|triptan|xaban|parin|tidine|setron|solone|sonide|vudine|ciclovir|glutide|tinib|ximab|zumab)\b/gu;
export const inventedNames = (text: string, allowed: string): string[] => {
  const ok = normalizeText(allowed);
  return [...new Set(normalizeText(text).match(SUFFIX) ?? [])].filter((w) => !ok.includes(w));
};
