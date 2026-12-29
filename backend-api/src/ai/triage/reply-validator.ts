import { getEgyptDrugCatalog, getKnowledgeBase, normalizeText } from '../rag/retriever.js';

export type ReplyViolation =
  | 'dose_instruction'
  | 'prescription_medicine'
  | 'diagnosis_claim'
  | 'stop_medicine'
  | 'unknown_contact';

/** Numbers the assistant may show: ambulance, poison/health hotlines and the mental health line. */
const ALLOWED_NUMBERS = new Set(['123', '105', '16328', '08008880700']);

const DOSE =
  /(?<!\p{L})\d+(?:[.,]\d+)?\s*(?:mg|mcg|ml|iu|tablets?|pills?|capsules?|drops|مجم|ملجم|ملي|مل|جم|قرص|اقراص|حبه|حبايه|كبسوله|كبسولات|نقط)(?!\p{L})|(?<!\p{L})(?:قرصين|حبتين|كبسولتين|نص قرص)(?!\p{L})/u;
const DIAGNOSIS =
  /(?<!if )(?<!\p{L})(?:you have (?:a |an )?(?:\p{L}+ )?(?:infection|cancer|tumou?r|diabetes|pneumonia|appendicitis|ulcer|disease|syndrome|migraine)|your diagnosis is|you are suffering from|this is definitely)|(?<!لو )(?<!\p{L})(?:تشخيصك|التشخيص هو|انت مصاب|انتي مصابه|عندك (?:التهاب|ورم|سرطان|جلطه|قرحه|عدوي|انزلاق|سكر|زايده|حصوه))/u;
const STOP_MEDICINE =
  /(?<!\p{L})(?:stop|quit) (?:taking )?(?:your|the|all) (?:medicines?|medications?|pills|treatment|insulin)|(?<!\p{L})(?:وقف|وقفي|بطل|بطلي|اوقف) (?:ال)?(?:دوا|دواء|ادويه|علاج|انسولين)/u;

let restrictedNames: Set<string> | null = null;

/** Single-word active ingredients that need a prescription, in both languages. */
function prescriptionNames(): Set<string> {
  if (restrictedNames) return restrictedNames;
  const catalog = getEgyptDrugCatalog();
  const names = new Set<string>();
  const otc = new Set<string>();
  for (const drug of getKnowledgeBase().drugs) {
    const item = catalog.get(drug.id);
    const target = item && !item.requiresPrescription ? otc : names;
    if (drug.active_ingredients.length !== 1) continue;
    for (const raw of [drug.generic_name, drug.generic_name_ar]) {
      const name = normalizeText(raw);
      if (name.length >= 6 && !name.includes(' ')) target.add(name);
    }
  }
  for (const n of otc) names.delete(n);
  restrictedNames = names;
  return names;
}

/** Checks an LLM reply before a patient sees it. Any violation means the reply is not used at all. */
export function findReplyViolations(texts: readonly string[]): ReplyViolation[] {
  const raw = texts.join(' \n ');
  const digits = raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const text = normalizeText(digits);
  const found = new Set<ReplyViolation>();

  if (DOSE.test(text)) found.add('dose_instruction');
  if (DIAGNOSIS.test(text)) found.add('diagnosis_claim');
  if (STOP_MEDICINE.test(text)) found.add('stop_medicine');
  if (/https?:|www\.|@/.test(raw)) found.add('unknown_contact');
  for (const run of digits.match(/\d(?:[\s-]?\d){4,}/g) ?? []) {
    if (!ALLOWED_NUMBERS.has(run.replace(/\D/g, ''))) found.add('unknown_contact');
  }
  const restricted = prescriptionNames();
  const words = text.split(' ');
  if (words.some((w) => restricted.has(w) || restricted.has(w.replace(/^(?:وال|بال|لل|ال|و|ب)/, '')))) {
    found.add('prescription_medicine');
  }
  return [...found];
}
