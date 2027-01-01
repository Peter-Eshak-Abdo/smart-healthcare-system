/**
 * The only red-flag engine: runs locally before any LLM call, and again when the LLM is down.
 *
 * Patients write Egyptian Arabic freely ("صدري واجعني اوي", "بنتي بلعت كلور"), so rules describe
 * ideas (a chest word near a pain word) instead of fixed sentences. It leans towards false alarms:
 * an unnecessary "call 123" is recoverable, a missed heart attack is not. Clinicians must review
 * changes; `test/unit/red-flags.test.ts` holds the phrases that must and must not fire.
 */

export interface RedFlagMatch {
  highestLevel: 'emergency' | 'urgent' | null;
  ruleIds: string[];
  isCrisis: boolean;
  specialtyCode: string;
  replyAr: string;
  replyEn: string;
  emergencyAction: string | null;
}

interface RedFlagRule {
  id: string;
  level: 'emergency' | 'urgent';
  specialtyCode: string;
  crisis?: boolean;
  /** Every group must match somewhere in the message. */
  all: RegExp[];
  replyAr: string;
  replyEn: string;
}

export function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/['’‘`]/g, '')
    .replace(/(\p{L})\1{2,}/gu, '$1')
    .replace(/\b(3ndy|3andy|3andi|andi)\b/g, 'عندي')
    .replace(/\b(sadry|sadri|sedry)\b/g, 'صدري')
    .replace(/\b(alam|waga3|wag3)\b/g, 'وجع');
}

/** Whole-word match that also accepts the letters Arabic glues to the front of a word (و، ف، ب، ال...). */
function rx(...parts: string[]): RegExp {
  return new RegExp(
    `(?<![\\p{L}\\p{N}])(?:و|ف)?(?:ب|ل|ك)?(?:ال|ل)?(?:${parts.join('|')})(?![\\p{L}\\p{N}])`,
    'gu',
  );
}
const NEAR = '(?:\\s+\\S+){0,3}\\s+';
const W = '[\\p{L}]*';

const PAIN_AR = `(?:وجع|الم|واجع${W}|بيوجع${W}|بتوجع${W}|موجوع${W}|بيالم${W}|ضغط|كتمه|كاتم${W}|طابق${W}|عصره|تقل|نغز${W}|حرقان|سكاكين|بيتقطع|بتتقطع|بيتعصر)`;
const CHEST_AR = `(?:ال)?(?:صدر|صدري|صدره|صدرها|صدرك|قلبي|قلبه|قلبها)`;
const CHEST_PAIN = rx(
  `${PAIN_AR}${NEAR}${CHEST_AR}`,
  `${PAIN_AR}\\s+(?:في\\s+|ف\\s+)?(?:ال|ب)?${CHEST_AR}`,
  `${CHEST_AR}(?:\\s+\\S+){0,2}\\s+${PAIN_AR}`,
  `ضيق\\s+(?:في\\s+)?(?:ال)?صدر${W}`,
  'chest(?:\\s+\\S+){0,2}\\s+(?:pain|pressure|tightness|hurts?|hurting|aches?|heavy)',
  '(?:pain|pressure|tightness|ache|aching)\\s+(?:in|on|across)\\s+(?:my|the|his|her)?\\s*chest',
  'crushing chest',
  '(?:clutching|holding|grabbing) (?:my|his|her|the) chest',
  'chest\\s+(?:\\S+\\s+)?(?:feels?|is)\\s+(?:\\S+\\s+)?(?:tight|heavy)',
  // "حد قاعد على صدري": the classic way to describe pressure.
  `(?:قاعد|قاعده|واقف|تقيل|حجر|جبل)\\s+علي\\s+${CHEST_AR}`,
);
const SEVERE = rx(
  'شديد', 'شديده', 'جامد', 'جامده', 'اوي', 'قوي', 'قويه', 'رهيب', 'رهيبه', 'فظيع', 'فظيعه', 'بموت', 'هموت', 'بيموت', 'مش قادر', 'مش قادره', 'فجاه', 'مفاجي',
  'severe', 'severely', 'crushing', 'terrible', 'unbearable', 'worst', 'intense', 'sudden', 'suddenly', 'really bad', 'so bad',
);
/** The person names the emergency instead of describing it. An old event ("من سنتين") does not count. */
const OLD = '(?!\\s+(?:من|قبل|زمان|قديم|قديمه|years|last|in 20))';
const HAS_IT = '(?:عندي|عنده|عندها|جالي|جاله|جالها|جاتلي|جاتله|جاتلها|جالو|جتله|جتلي|جتلها)';

const HEART_SIGNS = rx(
  `عرق${W}`, `بعرق${W}`, `دراع${W}`, `كتف${W}`, 'فكي', 'فك', 'فكه', 'نهجان', `بنهج${W}`, `نفس`, 'نفسي', 'تنفس', `تنميل${W}`, `دوخ${W}`, 'دايخ', 'ترجيع', `برجع${W}`, 'غثيان',
  'sweat', 'sweats', 'sweating', 'sweaty', 'arm', 'jaw', 'shoulder', 'breath', 'breathless', 'breathing', 'nausea', 'dizzy', 'fainting',
);
const CANT_AR = '(?:مش\\s+(?:قادر|قادره|عارف|عارفه|بيعرف|بتعرف|بيقدر|بتقدر)|ماقدرش|مقدرش)';

const CHILD = rx(
  'رضيع', 'رضيعه', 'رضيعي', 'مولود', 'مولوده', 'حديث الولاده', 'بيبي', 'baby', 'infant', 'newborn',
  '(?:ابني|بنتي|الولد|البنت|طفل|طفله|طفلي|عمره|عمرها)(?:\\s+\\S+){0,3}\\s+(?:شهر|شهرين|اسبوع|اسبوعين|شهور|ايام)',
);

const TOXIC =
  '(?:كلور|كلوركس|منظف|منظفات|صابون|بطاريه|بطاريات|مبيد|سم|سم فيران|بنزين|جاز|كيروسين|فنيك|بوتاس|تنر|اسيد|ميه نار|مغناطيس|مغناطيسات|شريط|برشام كتير|حبوب كتير|حبوب كتيره|اقراص كتير|علبه دوا|علبه الدوا|علبه الدواء|دوا جدته|دوا جدها)';

const DEATH_AR = 'اموت(?!\\s+(?:من|في))';

const EMERGENCY_123_AR = 'اتصل بالإسعاف 123 فوراً أو روح أقرب طوارئ.';

export const RULES: RedFlagRule[] = [
  {
    id: 'RF-SUICIDE-01',
    level: 'emergency',
    specialtyCode: 'psychiatry',
    crisis: true,
    all: [
      rx(
        `(?:ه|ها|ب|ا)?نتحر`, 'الانتحار', 'انتحار', 'اقتل نفسي', 'هقتل نفسي', 'اموت نفسي', 'هموت نفسي', 'ازاي اموت', 'اخلص من حياتي', `مش\\s+(?:طايق|طايقه)\\s+(?:حياتي|الدنيا|العيشه)`, `حياتي(?:\\s+\\S+){0,2}\\s+اخلص\\s+منها`, 'انهي حياتي',
        `(?<!مش\\s)(?<!ما\\s)(?:عايز|عايزه|عاوز|عاوزه|نفسي)\\s+${DEATH_AR}`, `مش\\s+(?:عايز|عايزه|عاوز|عاوزه)\\s+اعيش`, 'مبقاش عندي سبب اعيش',
        '(?:اوذي|ا?اذي|اجرح|بجرح|باذي|ايذاء)\\s+نفسي',
        'kill(?:ing)? myself', 'suicide', 'suicidal', 'end(?:ing)? my life', '(?<!dont )want to die', 'dont want to live', '(?:hurt|harm)(?:ing)? myself', 'self harm', 'no reason to live',
      ),
    ],
    replyAr:
      'أنت مش لوحدك، وحياتك غالية. كلّم دلوقتي الخط الساخن للصحة النفسية 08008880700 (مجاني، ٢٤ ساعة)، ولو في خطر فوري اتصل بـ 123. لو تقدر، خلّي حد بتثق فيه جنبك.',
    replyEn:
      'You are not alone, and your life matters. Call the free 24-hour mental health line now on 08008880700, or 123 if you are in immediate danger. If you can, stay with someone you trust.',
  },
  {
    id: 'RF-CARDIAC-01',
    level: 'emergency',
    specialtyCode: 'emergency_medicine',
    all: [CHEST_PAIN, new RegExp(`${SEVERE.source}|${HEART_SIGNS.source}`, 'gu')],
    replyAr: `تنبيه طوارئ: ألم الصدر الشديد أو اللي معاه عرق أو نهجان أو ألم في الدراع أو الفك ممكن يكون أزمة قلبية. ${EMERGENCY_123_AR} متسوقش بنفسك.`,
    replyEn:
      'EMERGENCY: Severe chest pain, or chest pain with sweating, breathlessness or arm/jaw pain, can be a heart attack. Call 123 now or go to the nearest ER. Do not drive yourself.',
  },
  {
    id: 'RF-CARDIAC-02',
    level: 'emergency',
    specialtyCode: 'emergency_medicine',
    all: [
      rx(
        `(?:ازمه|ذبحه|سكته)\\s+(?:قلبيه|صدريه)${OLD}`, `${HAS_IT}\\s+(?:جلطه|ازمه)${OLD}`, `جلطه\\s+(?:في\\s+|ف\\s+)?(?:ال)?قلب${OLD}`,
        `(?:having|had|has|have) (?:a |an )?heart attack${OLD}`, '^heart attack$', 'cardiac arrest', 'قلبه\\s+وقف', 'قلبها\\s+وقف',
      ),
    ],
    replyAr: `تنبيه طوارئ: لو فيه شك في جلطة أو أزمة قلبية، كل دقيقة بتفرق. ${EMERGENCY_123_AR} متسوقش بنفسك، وخلّي المريض مرتاح ومعاه حد.`,
    replyEn:
      'EMERGENCY: If this may be a heart attack or a clot, every minute counts. Call 123 now. Do not drive yourself, keep the person resting and do not leave them alone.',
  },
  {
    id: 'RF-STROKE-01',
    level: 'emergency',
    specialtyCode: 'emergency_medicine',
    all: [
      rx(
        `(?:وش|وشي|وشه|وشها|بقي|بقه|بقها|فمه|فمها)\\s+(?:\\S+\\s+)?(?:مايل|مايله|معوج|اتعوج|مال|واقع)`,
        `${CANT_AR}\\s+(?:اتكلم|يتكلم|تتكلم|انطق|ينطق|تنطق|احرك|يحرك|تحرك)${W}`,
        '(?:كلامي|كلامه|كلامها|لساني|لسانه|لسانها)\\s+(?:بقي\\s+)?(?:تقيل|مش مفهوم|ملخبط)',
        '(?:ضعف|تنميل|خدر)\\s+(?:\\S+\\s+)?(?:مفاجي|فجاه)', '(?:نص|نصف)\\s+(?:جسمي|جسمه|جسمها|الجسم|وشي)', 'جلطه\\s+(?:في\\s+)?(?:ال)?(?:مخ|دماغ|دماغيه)', `شلل\\s+(?:\\S+\\s+)?(?:نصفي|مفاجي|فجاه)`,
        'face (?:is )?(?:droop|drooping|drooped)', 'droop(?:y|ing) face', 'facial droop', 'slurr(?:ed|ing)(?: \\S+)? speech', 'speech is slurred',
        '(?:cant|cannot|unable to) (?:speak|talk|move)', 'sudden (?:weakness|numbness)', '(?:one|left|right) side of (?:my|his|her|the) (?:body|face)', 'stroke',
      ),
    ],
    replyAr: `تنبيه طوارئ: العلامات دي ممكن تكون جلطة في المخ، وكل دقيقة بتفرق. ${EMERGENCY_123_AR} افتكر الأعراض بدأت الساعة كام.`,
    replyEn: 'EMERGENCY: These can be signs of a stroke and every minute counts. Call 123 now. Note the time the symptoms started.',
  },
  {
    id: 'RF-BREATH-01',
    level: 'emergency',
    specialtyCode: 'emergency_medicine',
    all: [
      rx(
        `${CANT_AR}\\s+(?:اتنفس|يتنفس|تتنفس|اخد\\s+نفس${W}|ياخد\\s+نفس${W}|تاخد\\s+نفس${W}|اخد\\s+(?:ال)?نفس|يخد\\s+نفس${W})`,
        '(?:مش|بطل|بطلت|وقف|وقفت|مبقاش|مبقتش)\\s+(?:بيتنفس|بتتنفس|بيعرف\\s+يتنفس|يتنفس|تتنفس|تنفس)', 'مبيتنفسش', 'مبتتنفسش', 'مابيتنفسش', 'مفيش\\s+نفس',
        `(?:بنهج|بينهج|بتنهج|نهجان)\\s+(?:\\S+\\s+){0,3}?(?:قاعد|قاعده|نايم|نايمه)`, '(?:بيشرق|بتشرق|شرق|شرقان|زور)\\s+(?:\\S+\\s+){0,2}?(?:مش|ازرق|زرق)',
        'بتخنق', 'بيتخنق', 'بتتخنق', 'اتخنق', '(?:شفايف|شفايفي|شفايفه|شفايفها|وشه|وشها)\\s+(?:\\S+\\s+)?(?:زرقا|ازرق|زرق|بتزرق)', '(?:نفسه|نفسها|نفسي)\\s+(?:\\S+\\s+)?(?:وقف|بيقف|مقطوع|بيقطع)',
        '(?:ضيق|صعوبه)\\s+(?:في\\s+)?(?:ال)?تنفس\\s+(?:شديد|شديده|جامد|رهيب)',
        '(?:cant|cannot|can not|unable to|struggling to|hard to|barely) (?:breathe|breath|catch my breath)', '(?:severe|extreme) (?:shortness of breath|difficulty breathing|trouble breathing)',
        'not breathing', 'stopped breathing', 'choking', 'gasping', '(?:blue|purple) lips', 'lips (?:are |turning |turned )+(?:blue|purple)', 'turning blue',
      ),
    ],
    replyAr: `تنبيه طوارئ: صعوبة التنفس الشديدة خطر على الحياة. ${EMERGENCY_123_AR} خلّي المريض قاعد ومسنود.`,
    replyEn: 'EMERGENCY: Severe trouble breathing is life-threatening. Call 123 now. Keep the person sitting upright.',
  },
  {
    id: 'RF-ANAPH-01',
    level: 'emergency',
    specialtyCode: 'emergency_medicine',
    all: [
      rx(
        `(?:زور|زوري|زوره|زورها|لسان|لساني|لسانه|لسانها|شفايف|شفايفي|شفايفه|وش|وشي|وشه|وشها)\\s+(?:\\S+\\s+)?(?:وارم|وارمه|ورم|ورمت|بيورم|اتنفخ|منفوخ)`,
        `(?:ورم|تورم)\\s+(?:في\\s+)?(?:ال)?(?:زور|لسان|شفايف|وش|حلق)${W}`, 'حساسيه\\s+(?:شديده|جامده|مفرطه)', 'صدمه\\s+(?:حساسيه|تحسسيه)',
        '(?:throat|tongue|lips?|face) (?:is |are )?(?:swelling|swollen|swelled)', '(?:swelling|swollen) (?:of |in )?(?:my |the |his |her )?(?:throat|tongue|lips?|face)', 'anaphyla(?:xis|ctic)', 'severe allerg(?:y|ic reaction)',
        '(?:زوري|زوره|زورها|حلقي|حلقه)\\s+(?:بيقفل|بيقفل\\s+عليا|قفل|اتقفل|بيضيق)', 'throat (?:is |feels like it is )?(?:closing|tightening)',
      ),
      rx('[اتي]?تنفس', 'نفس', 'نفسي', 'نفسه', 'نفسها', 'طفح', 'ارتكاريا', `هرش${W}`, 'صدمه', 'breath', 'breathe', 'breathing', 'rash', 'hives', 'anaphyla(?:xis|ctic)', 'dizzy',
        // What set it off is as telling as the rash.
        'حساسيه', `(?:بعد|من)\\s+(?:\\S+\\s+)?(?:حقنه|دوا|الدوا|اكل|اكله|كلت|كل|اكلت|لدغه|قرصه|بنسلين|مضاد)`, 'after (?:\\S+ ){0,2}(?:eating|injection|shot|sting|nuts?|peanuts?|penicillin|antibiotics?)', 'allerg(?:y|ic)', 'closing'),
    ],
    replyAr: `تنبيه طوارئ: تورم الوش أو اللسان أو الزور مع ضيق نفس أو طفح علامة صدمة تحسسية. ${EMERGENCY_123_AR} لو معاك حقنة أدرينالين موصوفة استخدمها.`,
    replyEn: 'EMERGENCY: Swelling of the face, tongue or throat with breathing trouble or a rash can be anaphylaxis. Call 123 now. Use a prescribed adrenaline pen if you have one.',
  },
  {
    id: 'RF-BLEED-01',
    level: 'emergency',
    specialtyCode: 'emergency_medicine',
    all: [
      rx(
        'نزيف\\s+(?:\\S+\\s+)?(?:شديد|جامد|كتير|رهيب|مش\\s+بيقف|مبيقفش|مش\\s+راضي\\s+يقف)', '(?:دم|الدم)\\s+(?:مش\\s+(?:بيقف|راضي\\s+يقف)|مبيقفش)', '(?:ال)?دم\\s+كتير\\s+(?:من|نازل|بينزل)', '(?:براز|برازي|برازه|برازها)\\s+(?:\\S+\\s+)?(?:اسود|فيه\\s+دم\\s+كتير)', '(?:black|tarry) (?:tarry )?stools?', `(?:بنزف|بينزف|بتنزف|ينزف)`,
        `(?:برجع|بيرجع|بترجع|رجعت|رجع|ترجيع|بكح|بيكح|بتكح|بستفرغ|بيستفرغ)\\s+(?:\\S+\\s+)?دم`,
        '(?:heavy|severe|uncontrolled) bleeding', 'bleeding (?:heavily|a lot)', '(?:wont|doesnt|cant|will not) stop (?:the )?bleeding', 'bleeding (?:wont|doesnt|will not) stop', '(?:vomiting|throwing up|coughing up|coughing) blood', 'blood in (?:my )?vomit',
      ),
    ],
    replyAr: `تنبيه طوارئ: النزيف الشديد أو ترجيع الدم محتاج تدخل فوري. ${EMERGENCY_123_AR} اضغط بقماشة نضيفة على مكان النزيف لو ظاهر.`,
    replyEn: 'EMERGENCY: Heavy bleeding or vomiting blood needs immediate care. Call 123 now. Press a clean cloth firmly on any visible wound.',
  },
  {
    id: 'RF-CONSC-01',
    level: 'emergency',
    specialtyCode: 'emergency_medicine',
    all: [
      rx(
        `(?:اغمي|اغما|مغمي|مغمن|بيغمي)\\s+علي${W}`, '(?:فقد|فقدت|فاقد|فاقده|فقدان)\\s+(?:ال)?وعي', `تشنج${W}`, `(?:بيتشنج|بتتشنج|بتشنج|اتشنج|اتشنجت)`, 'نوبه\\s+صرع', '(?:جاله|جالها|جاتله|جاتلها)\\s+(?:نوبه\\s+)?صرع',
        '(?:مش|مابيفوقش|مبيفوقش)\\s*(?:بيفوق|بتفوق|راضي يفوق|بيرد|بترد|بيصحي|بتصحي|راضي يصحي)', 'مبيردش', 'مابيردش',
        'fainted', 'fainting', 'passed out', 'unconscious', 'unresponsive', 'not responding', '(?:wont|not) wak(?:e|ing) up', 'seizures?', 'convulsions?', 'convulsing', 'collapsed',
      ),
    ],
    replyAr: `تنبيه طوارئ: فقدان الوعي أو التشنجات حالة طارئة. ${EMERGENCY_123_AR} نيّم المريض على جنبه، ومتحطش حاجة في بقه.`,
    replyEn: 'EMERGENCY: Loss of consciousness or a seizure needs immediate care. Call 123 now. Lay the person on their side and put nothing in their mouth.',
  },
  {
    id: 'RF-POISON-01',
    level: 'emergency',
    specialtyCode: 'emergency_medicine',
    all: [
      rx(
        `(?:بلع|بلعت|بلعتها|شرب|شربت|اكل|اكلت|كلت|خد|خدت|خدلها|اخد|اخدت)\\s+(?:\\S+\\s+){0,2}?${TOXIC}`, 'تسمم(?!\\s+غذايي)', 'جرعه\\s+(?:\\S+\\s+)?(?:زايده|زياده|كبيره)', 'اتسمم(?:ت)?',
        'overdos(?:e|ed|ing)', '(?<!food )poison(?:ed|ing)?', 'took too many (?:\\S+ )?(?:pills|tablets|medicines?)', 'took (?:the|a) whole (?:bottle|strip|box|pack)',
        '(?:swallowed|drank|ate|ingested) (?:\\S+ ){0,3}(?:bleach|chlorine|detergent|cleaner|batter(?:y|ies)|pesticide|rat poison|magnets?|petrol|kerosene|acid|pills|tablets)',
      ),
    ],
    replyAr: `تنبيه طوارئ: اشتباه تسمم أو جرعة زيادة. ${EMERGENCY_123_AR} متحاولش ترجّع المريض، وخد العبوة معاك.`,
    replyEn: 'EMERGENCY: Possible poisoning or overdose. Call 123 now or go to the nearest ER. Do not make the person vomit, and take the container with you.',
  },
  {
    id: 'RF-PREG-01',
    level: 'emergency',
    specialtyCode: 'obstetrics_gynecology',
    all: [
      rx('حامل', 'حمل', 'حملي', 'pregnant', 'pregnancy'),
      rx(
        'نزيف', 'بنزف', `(?:نزل|نازل|بينزل|نزول)\\s+(?:\\S+\\s+)?دم`, 'دم\\s+(?:نازل|بينزل)', `${PAIN_AR}\\s+(?:\\S+\\s+){0,3}?(?:شديد|شديده|جامد|رهيب|اوي)`, 'مغص\\s+(?:شديد|جامد)', `(?:مش|مبقاش)\\s+(?:بيتحرك|حاسه\\s+بحركه${W})`, 'صداع\\s+(?:شديد|جامد)', `زغلل${W}`, 'نزلت\\s+(?:ال)?ميه',
        'bleeding', 'severe (?:\\S+ )?(?:pain|cramps|headache)', '(?:baby|it) (?:is )?(?:not|stopped) moving', 'blurred vision', 'waters? broke', '(?:ال)?(?:ميه|مايه)\\s+(?:نزلت|نزلت\\s+عليا|اتفجرت)', `زغلل${W}`,
      ),
    ],
    replyAr: 'تنبيه طوارئ: النزيف أو الألم الشديد أو قلة حركة الجنين أثناء الحمل محتاج كشف فوري. روحي أقرب طوارئ نسا وتوليد أو اتصلي بـ 123.',
    replyEn: 'EMERGENCY: Bleeding, severe pain or reduced baby movement in pregnancy needs immediate care. Go to the nearest maternity ER or call 123.',
  },
  {
    id: 'RF-INFANT-01',
    level: 'emergency',
    specialtyCode: 'pediatrics',
    all: [
      CHILD,
      rx(
        `سخن`, 'سخنه', 'سخونيه', 'سخونه', 'حراره', 'حرارته', 'حرارتها', '(?:مش|مبيرضعش|مش\\s+راضي)\\s*(?:بيرضع|بترضع|يرضع|ترضع)', 'خامل', 'خامله', 'مبيصحاش', 'زرقا', 'ازرق',
        'fever', 'feverish', 'not feeding', 'wont feed', 'lethargic', 'floppy', 'not waking',
      ),
    ],
    replyAr: `تنبيه طوارئ: السخونية أو الخمول أو رفض الرضاعة عند الرضيع محتاجة كشف فوري. ${EMERGENCY_123_AR}`,
    replyEn: 'EMERGENCY: Fever, floppiness or refusing feeds in a young baby needs to be seen right away. Go to the nearest ER or call 123.',
  },
  {
    id: 'RF-TRAUMA-01',
    level: 'emergency',
    specialtyCode: 'emergency_medicine',
    all: [
      rx(
        '(?:اتكهرب|اتكهربت|بيتكهرب|كهربا\\s+مسكت|صعقه\\s+كهربا|صعق\\s+كهرباي)', `(?:عمل|عملت|عملنا|في|ف)\\s+حادث(?:ه|ت)?(?:\\s+(?:عربيه|موتوسيكل|طريق|سير))?${OLD}`,
        `حادثه?\\s+(?:عربيه|موتوسيكل|طريق|سير)${OLD}`, 'عربيه\\s+خبطت', 'خبطته\\s+عربيه', 'خبطتها\\s+عربيه', '(?:العضم|عضم|العظم|عظم)\\s+(?:باين|طالع|بارز)', 'كسر\\s+مفتوح',
        '(?:وقع|وقعت|سقط|سقطت)\\s+من\\s+(?:الدور|دور|البلكونه|بلكونه|السطح|سطح|السلم|ارتفاع)', '(?:اتطعن|اتطعنت|طعنه|طلق\\s+ناري|رصاصه|اتضرب\\s+بالنار)', '(?:صباعه|ايده|رجله|صباعي|ايدي|رجلي)\\s+اتقطع(?:ت)?',
        `(?:حرق|حروق)\\s+(?:\\S+\\s+)?(?:كبير|كبيره|شديد|شديده|جامد|جامده|درجه\\s+(?:تانيه|تالته|ثانيه|ثالثه))`, '(?:حرق|حروق)\\s+(?:\\S+\\s+)?(?:في|ف)\\s+(?:وش|الوش|وشي|وشه|وشها)', '(?:اتحرق|اتحرقت|ولع|ولعت)\\s+(?:\\S+\\s+)?(?:بالنار|بميه\\s+(?:سخنه|مغليه)|بزيت)', 'بيغرق', 'غرق', 'غرقت',
        'electrocuted', 'electric shock', `(?:car|road|motorbike|motorcycle|traffic) (?:accident|crash)${OLD}`, 'hit by a (?:car|bus|truck|motorbike)', '(?:severe|bad|large|deep|third degree|chemical) burns?', 'open fracture', 'bone (?:is )?(?:sticking out|showing|visible)',
        'stabbed', '(?:was|been|got) shot(?! of)', 'gunshot', 'fell from (?:a |the )?(?:\\S+ )?(?:height|balcony|roof|floor|ladder|window)', 'drown(?:ed|ing)', 'severed',
      ),
    ],
    replyAr: `تنبيه طوارئ: الإصابات دي محتاجة إسعاف فوراً. ${EMERGENCY_123_AR} متحركش المصاب إلا لو المكان خطر، وافصل الكهربا قبل ما تلمسه، والحرق عليه ميه جارية ٢٠ دقيقة من غير تلج ولا معجون.`,
    replyEn:
      'EMERGENCY: This kind of injury needs an ambulance. Call 123 now. Do not move the person unless the place is dangerous, cut the power before touching them, and cool a burn under running water for 20 minutes, never with ice.',
  },
  {
    id: 'RF-BITE-01',
    level: 'emergency',
    specialtyCode: 'emergency_medicine',
    all: [
      rx(
        '(?:لدغه|لدغني|لدغته|لدغها|لدغتني|قرصه|قرصني|قرصته|قرصتني|عضه|عضني|عضته|لسعه|لسعني|لسعته)\\s+(?:\\S+\\s+)?(?:تعبان|التعبان|ثعبان|حيه|كوبرا|عقرب|عقربه|العقرب)',
        `(?:تعبان|ثعبان|عقرب|عقربه|كوبرا)\\s+(?:لدغ|قرص|عض|لسع)${W}`,
        '(?:snake|scorpion|cobra|viper) (?:bite|bit|sting|stung)', '(?:bitten|stung|bit) by (?:a |the )?(?:snake|scorpion|cobra|viper)',
      ),
    ],
    replyAr: `تنبيه طوارئ: لدغة التعبان أو العقرب محتاجة مصل بسرعة. ${EMERGENCY_123_AR} خلّي مكان اللدغة ثابت وأوطى من القلب، ومتربطش ومتشقش ومتمصش السم.`,
    replyEn: 'EMERGENCY: A snake or scorpion bite may need antivenom quickly. Call 123 now. Keep the limb still and below the heart. Do not cut, suck or tie it.',
  },
  {
    id: 'RF-DIABETES-01',
    level: 'emergency',
    specialtyCode: 'emergency_medicine',
    all: [
      rx('سكر', 'سكري', 'سكره', 'سكرها', 'انسولين', 'sugar', 'glucose', 'insulin', 'diabet(?:es|ic)'),
      rx(
        'غيبوبه', `مبرجل${W}`, 'ملخبط', 'ملخبطه', `بيخرف${W}`, `بتخرف${W}`, 'مش\\s+مركز', 'مش\\s+مركزه', 'مش\\s+(?:بيرد|بترد|واعي|واعيه)', `عرق\\s+(?:ساقع|بارد)`, `بيرتعش${W}`, `بيترعش${W}`, `بترتعش${W}`, `بترعش${W}`,
        'coma', 'confused', 'confusion', 'cold sweat', 'shaking', 'not making sense',
      ),
    ],
    replyAr: `تنبيه طوارئ: سكر عالي أو واطي مع لخبطة أو رعشة أو عرق ساقع خطر. ${EMERGENCY_123_AR} لو المريض واعي والسكر واطي اديله عصير أو سكر، ولو مش واعي متحطش حاجة في بقه.`,
    replyEn:
      'EMERGENCY: High or low blood sugar with confusion, shaking or a cold sweat is dangerous. Call 123 now. If the sugar is low and the person is awake, give juice or sugar; if not, put nothing in their mouth.',
  },
  {
    id: 'RF-MENING-01',
    level: 'emergency',
    specialtyCode: 'emergency_medicine',
    all: [
      rx('(?:رقبتي|رقبته|رقبتها|الرقبه)\\s+(?:\\S+\\s+)?(?:متخشبه|ناشفه|متيبسه|مش\\s+بتتحرك)', 'تيبس\\s+(?:في\\s+)?(?:ال)?رقبه', 'stiff neck', 'neck (?:is |feels )?stiff'),
      rx('سخن', 'سخنه', 'سخونيه', 'سخونه', 'حراره', 'حرارته', 'حرارتها', 'حرارتي', 'طفح', 'fever', 'feverish', 'rash'),
    ],
    replyAr: `تنبيه طوارئ: سخونية مع رقبة متخشبة أو طفح ممكن تكون التهاب سحائي. ${EMERGENCY_123_AR}`,
    replyEn: 'EMERGENCY: Fever with a stiff neck or a rash can be meningitis. Call 123 now or go to the nearest ER.',
  },
  {
    id: 'RF-HEAD-01',
    level: 'emergency',
    specialtyCode: 'emergency_medicine',
    all: [
      rx(
        `(?:خبطه|ضربه|وقع|وقعت|وقعه|اتخبط|اتخبطت|انخبط)\\s+(?:\\S+\\s+){0,2}?(?:علي|في)\\s+(?:ال)?(?:راس|راسي|راسه|راسها|دماغ|دماغي|دماغه|دماغها)`, 'head injury', '(?:hit|banged|bumped) (?:my|his|her) head',
      ),
      rx(`ترجيع`, `(?:برجع|بيرجع|بترجع|رجع|رجعت)`, 'مش\\s+مركز', 'مش\\s+مركزه', 'دوخه', 'دايخ', 'دايخه', 'نعسان', 'نعسانه', `(?:مش|بيتكلم)\\s+(?:فاكر|فاكره|غريب)`, 'vomit(?:ing|ed)?', 'throwing up', 'confus(?:ed|ion)', 'drowsy', 'dizzy', 'unconscious'),
    ],
    replyAr: `تنبيه طوارئ: خبطة الراس مع ترجيع أو دوخة أو لخبطة ممكن تكون نزيف داخلي. ${EMERGENCY_123_AR}`,
    replyEn: 'EMERGENCY: A head injury with vomiting, dizziness or confusion can mean bleeding inside. Call 123 or go to the nearest ER now.',
  },
  {
    id: 'UR-CHEST-01',
    level: 'urgent',
    specialtyCode: 'cardiology',
    all: [CHEST_PAIN],
    replyAr: 'ألم الصدر لازم يتكشف عليه النهارده حتى لو خفيف. لو زاد، أو جه معاه عرق أو نهجان أو ألم في الدراع، اتصل بالإسعاف 123 فوراً.',
    replyEn: 'Chest pain should be checked today even if it is mild. If it gets worse, or comes with sweating, breathlessness or arm pain, call 123 immediately.',
  },
  {
    id: 'UR-BREATH-01',
    level: 'urgent',
    specialtyCode: 'pulmonology',
    all: [rx('ضيق\\s+(?:في\\s+)?(?:ال)?(?:تنفس|نفس)', 'صعوبه\\s+(?:في\\s+)?(?:ال)?تنفس', 'shortness of breath', '(?:difficulty|trouble) breathing', 'short of breath')],
    replyAr: 'ضيق التنفس محتاج كشف النهارده. لو بقيت مش قادر تتكلم جملة كاملة أو شفايفك ازرقّت، اتصل بالإسعاف 123 فوراً.',
    replyEn: 'Shortness of breath should be checked today. If you cannot finish a sentence or your lips turn blue, call 123 immediately.',
  },
  {
    id: 'UR-HEADACHE-01',
    level: 'urgent',
    specialtyCode: 'neurology',
    all: [
      rx('(?:اسوا|اشد|اقوي)\\s+صداع', 'صداع\\s+(?:\\S+\\s+)?(?:مفاجي|فجاه)', 'worst headache', 'sudden (?:severe )?headache', 'thunderclap headache', 'headache (?:\\S+ ){0,3}(?:stiff neck)'),
    ],
    replyAr: 'الصداع المفاجئ الشديد جداً محتاج كشف عاجل النهارده. لو معاه ترجيع أو لخبطة أو ضعف في ناحية، اتصل بـ 123 فوراً.',
    replyEn: 'A sudden, very severe headache needs an urgent check today. With vomiting, confusion or weakness on one side, call 123 immediately.',
  },
  {
    id: 'UR-FOODPOISON-01',
    level: 'urgent',
    specialtyCode: 'gastroenterology',
    all: [rx('تسمم\\s+غذايي', 'food poisoning')],
    replyAr: 'الاشتباه في تسمم غذائي محتاج كشف قريب، خصوصاً للأطفال وكبار السن. عوّض السوائل، ولو في دم أو جفاف أو سخونية عالية روح الطوارئ.',
    replyEn: 'Suspected food poisoning should be checked soon, especially in children and older people. Replace fluids; go to the ER for blood, dehydration or high fever.',
  },
];

export const NEGATED =
  /(?:^|\s)(?:مفيش|مافيش|مفيهوش|ماعنديش|معنديش|ماعندوش|معندوش|ماعندهاش|بدون|من غير|no|not|without|dont have|doesnt have|havent|never|deny|denies)(?:\s+(?:اي|any|a|the|had|have|and|و|عندي))*\s*$/;

/** "What are the symptoms of a stroke", "how do I protect my son from poisoning": asking, not having. */
export const ASKING =
  /(?:^|\s)(?:what (?:is|are)(?: \S+){0,2} (?:symptoms|signs|causes) of|how (?:can i|do i|to) (?:prevent|avoid|protect)|(?:ازاي|كيف|عايز|عايزه)\s+(?:احمي|امنع|اتجنب|اقي|اوقي|اعرف\s+(?:اعراض|اسباب|علامات)))(?:\s|$)/u;

/** Splits on punctuation and "but", so "مفيش سخونية بس صدري واجعني" only denies the fever. */
function clauses(text: string): string[] {
  return normalize(text)
    .split(/[.,،؛;!?؟\n]+|\s(?:بس|لكن|but|however)\s/u)
    .map((c) => c.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function present(re: RegExp, parts: string[]): boolean {
  return parts.some((part) =>
    [...part.matchAll(re)].some((m) => !NEGATED.test(part.slice(0, m.index)) && !ASKING.test(part.slice(0, m.index))),
  );
}

export function evaluateRedFlags(message: string): RedFlagMatch {
  const parts = clauses(message);
  const hits = RULES.filter((rule) => rule.all.every((re) => present(re, parts)));
  const chosen = hits.find((h) => h.level === 'emergency') ?? hits[0];
  return {
    highestLevel: chosen?.level ?? null,
    ruleIds: hits.map((h) => h.id),
    isCrisis: hits.some((h) => h.crisis),
    specialtyCode: chosen?.specialtyCode ?? 'general_practice',
    replyAr: chosen?.replyAr ?? '',
    replyEn: chosen?.replyEn ?? '',
    emergencyAction: chosen?.level === 'emergency' ? 'call_123' : null,
  };
}

/**
 * Also catches signs spread over several messages ("صدري واجعني", then "وعرقان"). An emergency that
 * the earlier messages already raised does not fire again on every later reply.
 */
export function evaluateConversation(
  history: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>,
  message: string,
): RedFlagMatch {
  const now = evaluateRedFlags(message);
  if (now.highestLevel === 'emergency') return now;
  const earlier = history.filter((h) => h.role === 'user').slice(-3).map((h) => h.text).join('\n');
  if (!earlier) return now;
  const together = evaluateRedFlags(`${earlier}\n${message}`);
  const alreadyRaised = evaluateRedFlags(earlier).highestLevel === 'emergency';
  return together.highestLevel === 'emergency' && !alreadyRaised ? together : now;
}
