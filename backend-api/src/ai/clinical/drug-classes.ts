/**
 * Ingredient-level drug classes and class-level interactions for the safety engine.
 *
 * The drug list assigns ONE class per product from name matching, which is unsafe: atorvastatin +
 * amlodipine was only a CCB, nystatin was a statin. Classes here come from each active ingredient.
 * Everything is deterministic (SD-05); a clinical pharmacist must review changes to these tables.
 */

type Severity = 'minor' | 'moderate' | 'major' | 'contraindicated';

const SALT_SUFFIX =
  /-(HYDROCHLORIDE|HCL|SODIUM-PHOSPHATE|SODIUM|POTASSIUM|FUMARATE|DIPROPIONATE|PROPIONATE|FUROATE|CILEXETIL|ETEXILATE|TROMETHAMINE|HUMAN|ACETATE|TARTRATE|TARTARATE|NITRATE|HYDROBROMIDE|BROMIDE|ACEPONATE|VALERATE|SUCCINATE|\d+(-\d+)?-?(MG|MCG))$/;

/** `ING-BISOPROLOL-FUMARATE` and `ING-BISOPROLOL` are the same medicine to every rule. */
export function canonicalIngredient(code: string): string {
  let out = code.toUpperCase();
  while (SALT_SUFFIX.test(out)) out = out.replace(SALT_SUFFIX, '');
  return out;
}

const CLASS_PATTERNS: ReadonlyArray<readonly [string, RegExp]> = [
  ['CLS-PENICILLINS', /CILLIN|CLAVULAN|TAZOBACTAM/],
  ['CLS-CEPHALOSPORINS', /^ING-(CEF(?!YL|YLL)|CEPH)/],
  ['CLS-NSAIDS', /FENAC$|PROFEN$|OXICAM$|COXIB$|KETOROLAC|ACEMETACIN|NAPROXEN|INDOMET(H)?ACIN|MEFENAMIC/],
  ['CLS-STATINS', /(ATOR|SIM|ROSU|PRA|FLU|LO|PITA)VASTATIN|ROSUVASTATIN/],
  ['CLS-MACROLIDES', /THROMYCIN$|SPIRAMYCIN$/],
  ['CLS-FLUOROQUINOLONES', /FLOXACIN$/],
  ['CLS-SULFONAMIDES', /^ING-(SULFAMETHOXAZOLE|SULFACETAMIDE|SULFASALAZINE|SULFADIAZINE|SUCCINYLSULPHATHIAZOLE)/],
  ['CLS-ACEI', /PRIL$/],
  ['CLS-ARBS', /SARTAN$/],
  ['CLS-BETA-BLOCKERS', /(BISOPRO|ATENO|CARVEDI|METOPRO|PROPRANO|NEBIVO|BETAXO|TIMO|LABETA)LOL$/],
  ['CLS-CCB', /DIPINE$|VERAPAMIL|DILTIAZEM/],
  ['CLS-PPIS', /^ING-(OME|ESOME|PANTO|LANSO|DEXLANSO|RABE)PRAZOLE/],
  ['CLS-ANTICOAGULANTS', /WARFARIN|XABAN$|DABIGATRAN|HEPARIN|PARIN$/],
  ['CLS-ANTIPLATELETS', /^ING-(ASPIRIN|CLOPIDOGREL|TICAGRELOR|PRASUGREL|TIROFIBAN|EPTIFIBATIDE)/],
  ['CLS-SULFONYLUREAS', /^ING-(GLIMEPIRIDE|GLICLAZIDE|GLIBENCLAMIDE|GLIPIZIDE)/],
  ['CLS-BIGUANIDES', /^ING-METFORMIN/],
  ['CLS-LOOP-DIURETICS', /^ING-(FUROSEMIDE|TORSEMIDE|BUMETANIDE)/],
  [
    'CLS-ANTIDEPRESSANTS',
    /CITALOPRAM$|SERTRALINE|FLUOXETINE|PAROXETINE|DULOXETINE|VENLAFAXINE|VORTIOXETINE|CLOMIPRAMINE|AMITRIPTYLINE|MIRTAZAPINE|AGOMELATINE/,
  ],
  [
    'CLS-CORTICOSTEROIDS',
    /PREDNISOLONE|PREDNISONE|METHASONE|HYDROCORTISONE|TRIAMCINOLONE|DEFLAZACORT|BUDESONIDE|FLUTICASONE|MOMETASONE|CLOBETASOL|FLUOROMETHOLONE|DIFLUCORTOLONE/,
  ],
  [
    'CLS-ANTIHISTAMINES',
    /CETIRIZINE|LORATADINE|FEXOFENADINE|EBASTINE|BILASTINE|PHENIRAMINE|DIPHENHYDRAMINE|DOXYLAMINE|CARBINOXAMINE|KETOTIFEN/,
  ],
  ['CLS-NITROIMIDAZOLES', /NIDAZOLE$/],
  ['CLS-THYROID', /^ING-(LEVOTHYROXINE|LIOTHYRONINE)/],
  ['CLS-INSULINS', /^ING-INSULIN/],
  ['CLS-BENZODIAZEPINES', /ZEPAM$|ZOLAM$/],
  ['CLS-OPIOIDS', /^ING-(TRAMADOL|CODEINE|MORPHINE|FENTANYL|OXYCODONE|NALBUPHINE|PETHIDINE)/],
  ['CLS-AZOLE-ANTIFUNGALS', /^ING-(FLUCONAZOLE|VORICONAZOLE|ITRACONAZOLE|KETOCONAZOLE)/],
];

const DERIVED_CLASSES = new Set([...CLASS_PATTERNS.map(([c]) => c), 'CLS-BETA-LACTAMS']);

export function classesOfIngredient(code: string): string[] {
  const ing = canonicalIngredient(code);
  const out = CLASS_PATTERNS.filter(([, re]) => re.test(ing)).map(([c]) => c);
  if (out.includes('CLS-PENICILLINS') || out.includes('CLS-CEPHALOSPORINS')) out.push('CLS-BETA-LACTAMS');
  return out;
}

/** Classes from the ingredients, plus catalogue groups (vitamins, dermatology...) no rule derives. */
export function classesOfDrug(ingredients: readonly string[], catalogue: readonly string[]): string[] {
  return [
    ...new Set([
      ...ingredients.flatMap(classesOfIngredient),
      ...catalogue.filter((c) => !DERIVED_CLASSES.has(c)),
    ]),
  ];
}

/** Two of these together is a duplicate. Left out where combining is normal (insulins, dual antiplatelets, inhalers). */
export const DUPLICATE_CLASSES: ReadonlySet<string> = new Set([
  'CLS-PENICILLINS', 'CLS-CEPHALOSPORINS', 'CLS-NSAIDS', 'CLS-STATINS', 'CLS-MACROLIDES',
  'CLS-FLUOROQUINOLONES', 'CLS-ACEI', 'CLS-ARBS', 'CLS-BETA-BLOCKERS', 'CLS-CCB', 'CLS-PPIS',
  'CLS-ANTICOAGULANTS', 'CLS-SULFONYLUREAS', 'CLS-BIGUANIDES', 'CLS-LOOP-DIURETICS',
  'CLS-ANTIDEPRESSANTS', 'CLS-CORTICOSTEROIDS', 'CLS-ANTIHISTAMINES', 'CLS-THYROID',
  'CLS-BENZODIAZEPINES', 'CLS-OPIOIDS',
]);

/** Being allergic to one member means the whole class needs care. */
export const ALLERGY_CLASSES: ReadonlySet<string> = new Set([
  'CLS-PENICILLINS', 'CLS-CEPHALOSPORINS', 'CLS-SULFONAMIDES', 'CLS-NSAIDS', 'CLS-MACROLIDES',
  'CLS-FLUOROQUINOLONES',
]);

const CLASS_LABELS: Record<string, { en: string; ar: string }> = {
  'CLS-PENICILLINS': { en: 'penicillins', ar: 'البنسلين ومشتقاته' },
  'CLS-CEPHALOSPORINS': { en: 'cephalosporins', ar: 'السيفالوسبورين' },
  'CLS-BETA-LACTAMS': { en: 'beta-lactam antibiotics', ar: 'مضادات البيتا لاكتام' },
  'CLS-NSAIDS': { en: 'NSAIDs', ar: 'مسكنات الالتهاب (NSAIDs)' },
  'CLS-STATINS': { en: 'statins', ar: 'الستاتين' },
  'CLS-MACROLIDES': { en: 'macrolides', ar: 'الماكروليد' },
  'CLS-FLUOROQUINOLONES': { en: 'fluoroquinolones', ar: 'الفلوروكينولون' },
  'CLS-SULFONAMIDES': { en: 'sulfa medicines', ar: 'السلفا' },
  'CLS-ACEI': { en: 'ACE inhibitors', ar: 'مثبطات الإنزيم المحول (ACE)' },
  'CLS-ARBS': { en: 'ARBs', ar: 'السارتان (ARB)' },
  'CLS-BETA-BLOCKERS': { en: 'beta blockers', ar: 'حاصرات بيتا' },
  'CLS-CCB': { en: 'calcium channel blockers', ar: 'حاصرات الكالسيوم' },
  'CLS-PPIS': { en: 'proton pump inhibitors', ar: 'مثبطات حموضة المعدة (PPI)' },
  'CLS-ANTICOAGULANTS': { en: 'anticoagulants', ar: 'أدوية السيولة' },
  'CLS-ANTIPLATELETS': { en: 'antiplatelets', ar: 'مضادات الصفائح' },
  'CLS-SULFONYLUREAS': { en: 'sulfonylureas', ar: 'السلفونيل يوريا' },
  'CLS-BIGUANIDES': { en: 'metformin products', ar: 'الميتفورمين' },
  'CLS-LOOP-DIURETICS': { en: 'loop diuretics', ar: 'مدرات البول القوية' },
  'CLS-ANTIDEPRESSANTS': { en: 'antidepressants', ar: 'مضادات الاكتئاب' },
  'CLS-CORTICOSTEROIDS': { en: 'corticosteroids', ar: 'الكورتيزون' },
  'CLS-ANTIHISTAMINES': { en: 'antihistamines', ar: 'مضادات الهيستامين' },
  'CLS-THYROID': { en: 'thyroid hormones', ar: 'هرمونات الغدة الدرقية' },
  'CLS-BENZODIAZEPINES': { en: 'benzodiazepines', ar: 'المهدئات (بنزوديازيبين)' },
  'CLS-OPIOIDS': { en: 'opioids', ar: 'المسكنات الأفيونية' },
};

export function labelOfCode(code: string): { en: string; ar: string } {
  const known = CLASS_LABELS[code];
  if (known) return known;
  const words = code.replace(/^(ING|CLS)-/, '').replace(/-/g, ' ').toLowerCase();
  const pretty = words.charAt(0).toUpperCase() + words.slice(1);
  return { en: pretty, ar: pretty };
}

const ALLERGY_WORDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/penicil|pencil|بنسل|بنسيل|بنسيلين/, 'CLS-PENICILLINS'],
  [/cephalo|cefal|سيفالو|سيفا/, 'CLS-CEPHALOSPORINS'],
  [/sulfa|sulpha|سلفا/, 'CLS-SULFONAMIDES'],
  [/nsaid|anti.?inflammator|مضادات? الالتهاب/, 'CLS-NSAIDS'],
  [/aspirin|اسبرين/, 'ING-ASPIRIN'],
];

/** Codes for an allergy written as words ("بنسلين", "Augmentin") or a legacy code ("PENICILLIN"). */
export function allergenCodesFromText(
  normalizedText: string,
  lookup: (name: string) => { active_ingredients: string[] } | undefined,
): string[] {
  const words = ALLERGY_WORDS.filter(([re]) => re.test(normalizedText)).map(([, code]) => code);
  if (words.length > 0) return words;
  return lookup(normalizedText)?.active_ingredients ?? [];
}

/** The class and ingredient codes one recorded allergy stands for: coded, an old code, or typed by hand. */
export function codesOfAllergy(
  allergy: { allergen_code?: string | null; normalizedText: string },
  lookup: (name: string) => { active_ingredients: string[] } | undefined,
): string[] {
  const code = allergy.allergen_code?.toUpperCase() ?? '';
  if (code.startsWith('ING-')) return [canonicalIngredient(code)];
  if (code.startsWith('CLS-')) return [code];
  return allergenCodesFromText(allergy.normalizedText || code.toLowerCase().replace(/[_-]+/g, ' '), lookup);
}

export interface ClassInteraction {
  id: string;
  a: readonly string[];
  b: readonly string[];
  severity: Severity;
  message: { en: string; ar: string };
  management: { en: string; ar: string };
}

/** Well-established interactions, matched by class or ingredient. Pair-specific dataset rules win. */
export const CLASS_INTERACTIONS: readonly ClassInteraction[] = [
  {
    id: 'CDI-SILDENAFIL-NITRATE',
    a: ['ING-SILDENAFIL', 'ING-TADALAFIL', 'ING-VARDENAFIL'],
    b: ['ING-GTN', 'ING-ISOSORBIDE', 'ING-ISOSORBIDE-DINITRATE', 'ING-ISOSORBIDE-MONONITRATE'],
    severity: 'contraindicated',
    message: { en: 'Severe, sudden drop in blood pressure.', ar: 'هبوط حاد ومفاجئ في ضغط الدم.' },
    management: { en: 'Never combine.', ar: 'ممنوع الجمع بينهم نهائياً.' },
  },
  {
    id: 'CDI-ANTICOAG-NSAID',
    a: ['CLS-ANTICOAGULANTS'],
    b: ['CLS-NSAIDS'],
    severity: 'major',
    message: { en: 'High risk of serious bleeding.', ar: 'خطر عالي لنزيف شديد.' },
    management: { en: 'Avoid; paracetamol is usually preferred for pain.', ar: 'تجنب الجمع؛ الباراسيتامول عادة أأمن للألم.' },
  },
  {
    id: 'CDI-ANTICOAG-ANTIPLATELET',
    a: ['CLS-ANTICOAGULANTS'],
    b: ['CLS-ANTIPLATELETS'],
    severity: 'major',
    message: { en: 'Added bleeding risk.', ar: 'زيادة خطر النزيف.' },
    management: { en: 'Use only with a clear cardiology indication and monitoring.', ar: 'فقط لسبب واضح من دكتور القلب ومع متابعة.' },
  },
  {
    id: 'CDI-WARFARIN-POTENTIATORS',
    a: ['ING-WARFARIN'],
    b: ['CLS-MACROLIDES', 'CLS-FLUOROQUINOLONES', 'CLS-NITROIMIDAZOLES', 'CLS-AZOLE-ANTIFUNGALS', 'CLS-SULFONAMIDES', 'ING-AMIODARONE'],
    severity: 'major',
    message: { en: 'Raises INR and bleeding risk.', ar: 'بيرفع سيولة الدم (INR) وخطر النزيف.' },
    management: { en: 'Choose an alternative or check INR within 3-5 days.', ar: 'اختر بديل أو تابع تحليل INR خلال ٣-٥ أيام.' },
  },
  {
    id: 'CDI-RAAS-DUAL',
    a: ['CLS-ACEI'],
    b: ['CLS-ARBS'],
    severity: 'major',
    message: { en: 'High potassium, low pressure and kidney injury.', ar: 'ارتفاع البوتاسيوم وهبوط الضغط وضرر على الكلى.' },
    management: { en: 'Use one of the two only.', ar: 'استخدم واحد منهم فقط.' },
  },
  {
    id: 'CDI-RAAS-K',
    a: ['CLS-ACEI', 'CLS-ARBS'],
    b: ['ING-SPIRONOLACTONE', 'ING-AMILORIDE', 'ING-EPLERENONE'],
    severity: 'moderate',
    message: { en: 'Potassium can rise.', ar: 'ممكن البوتاسيوم يرتفع.' },
    management: { en: 'Check potassium and kidney function.', ar: 'تابع البوتاسيوم ووظائف الكلى.' },
  },
  {
    id: 'CDI-NSAID-RENAL',
    a: ['CLS-NSAIDS'],
    b: ['CLS-ACEI', 'CLS-ARBS', 'CLS-LOOP-DIURETICS'],
    severity: 'moderate',
    message: { en: 'Weaker blood-pressure control and kidney strain.', ar: 'بيقلل مفعول علاج الضغط ويجهد الكلى.' },
    management: { en: 'Shortest course possible; check kidney function.', ar: 'أقصر مدة ممكنة مع متابعة وظائف الكلى.' },
  },
  {
    id: 'CDI-MACROLIDE-STATIN',
    a: ['ING-CLARITHROMYCIN', 'ING-ERYTHROMYCIN'],
    b: ['ING-SIMVASTATIN', 'ING-ATORVASTATIN', 'ING-LOVASTATIN'],
    severity: 'major',
    message: { en: 'Muscle damage (rhabdomyolysis).', ar: 'خطر تكسير في العضلات.' },
    management: { en: 'Pause the statin during the antibiotic, or use azithromycin.', ar: 'وقف الستاتين مؤقتاً أو استخدم أزيثروميسين.' },
  },
  {
    id: 'CDI-SEROTONIN',
    a: ['CLS-ANTIDEPRESSANTS'],
    b: ['ING-TRAMADOL', 'ING-LINEZOLID'],
    severity: 'major',
    message: { en: 'Serotonin syndrome and seizures.', ar: 'خطر متلازمة السيروتونين والتشنجات.' },
    management: { en: 'Choose another pain relief or antibiotic.', ar: 'اختر مسكن أو مضاد حيوي بديل.' },
  },
  {
    id: 'CDI-SEDATION',
    a: ['CLS-BENZODIAZEPINES'],
    b: ['CLS-OPIOIDS'],
    severity: 'major',
    message: { en: 'Deep sedation and slowed breathing.', ar: 'نعاس شديد وبطء في التنفس.' },
    management: { en: 'Avoid; if essential, lowest doses with monitoring.', ar: 'تجنب الجمع؛ ولو ضروري أقل جرعة مع متابعة.' },
  },
  {
    id: 'CDI-BB-CCB',
    a: ['CLS-BETA-BLOCKERS'],
    b: ['ING-VERAPAMIL', 'ING-DILTIAZEM'],
    severity: 'major',
    message: { en: 'Very slow heartbeat or heart block.', ar: 'بطء شديد في ضربات القلب.' },
    management: { en: 'Avoid; amlodipine is an alternative.', ar: 'تجنب الجمع؛ أملوديبين ممكن يكون بديل.' },
  },
  {
    id: 'CDI-FQ-SULFONYLUREA',
    a: ['CLS-FLUOROQUINOLONES'],
    b: ['CLS-SULFONYLUREAS'],
    severity: 'major',
    message: { en: 'Severe low blood sugar.', ar: 'هبوط شديد في السكر.' },
    management: { en: 'Choose another antibiotic or monitor sugar closely.', ar: 'اختر مضاد حيوي تاني أو تابع السكر عن قرب.' },
  },
  {
    id: 'CDI-QT',
    a: ['CLS-MACROLIDES'],
    b: ['CLS-FLUOROQUINOLONES', 'ING-AMIODARONE'],
    severity: 'major',
    message: { en: 'Dangerous heart rhythm (long QT).', ar: 'خطر اضطراب في كهرباء القلب.' },
    management: { en: 'Avoid the combination.', ar: 'تجنب الجمع بينهم.' },
  },
  {
    id: 'CDI-STEROID-NSAID',
    a: ['CLS-CORTICOSTEROIDS'],
    b: ['CLS-NSAIDS'],
    severity: 'moderate',
    message: { en: 'Stomach ulcer and bleeding.', ar: 'خطر قرحة ونزيف في المعدة.' },
    management: { en: 'Avoid by mouth together, or add stomach protection.', ar: 'تجنب الجمع عن طريق الفم أو ضيف حماية للمعدة.' },
  },
  {
    id: 'CDI-AMIODARONE-SIMVASTATIN',
    a: ['ING-AMIODARONE'],
    b: ['ING-SIMVASTATIN'],
    severity: 'major',
    message: { en: 'Muscle damage.', ar: 'خطر تكسير في العضلات.' },
    management: { en: 'Do not exceed simvastatin 20 mg, or use rosuvastatin.', ar: 'سيمفاستاتين بحد أقصى ٢٠ مجم أو استخدم روزوفاستاتين.' },
  },
  {
    id: 'CDI-THYROID-MINERALS',
    a: ['CLS-THYROID'],
    b: ['ING-CALCIUM', 'ING-FERROUS', 'ING-MAGNESIUM'],
    severity: 'moderate',
    message: { en: 'Less thyroid hormone is absorbed.', ar: 'بيقلل امتصاص علاج الغدة.' },
    management: { en: 'Take 4 hours apart.', ar: 'افصل بينهم ٤ ساعات.' },
  },
];

function matches(selector: readonly string[], ingredient: string, classes: readonly string[]): boolean {
  return selector.some((s) => s === ingredient || classes.includes(s));
}

export function findClassInteractions(ingA: string, ingB: string): ClassInteraction[] {
  const a = canonicalIngredient(ingA);
  const b = canonicalIngredient(ingB);
  const ca = classesOfIngredient(a);
  const cb = classesOfIngredient(b);
  return CLASS_INTERACTIONS.filter(
    (r) => (matches(r.a, a, ca) && matches(r.b, b, cb)) || (matches(r.a, b, cb) && matches(r.b, a, ca)),
  );
}
