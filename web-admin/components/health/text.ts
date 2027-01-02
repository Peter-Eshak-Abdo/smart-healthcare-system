import type { LabReportDto, VitalDto, VitalKind } from '@smarthealth/contracts';
import { defineText } from '@/lib/i18n/text';

export const HEALTH = defineText(
  {
    kind: { bp: 'الضغط', sugar: 'السكر', heart_rate: 'النبض', spo2: 'الأكسجين', weight: 'الوزن' } as Record<VitalKind, string>,
    unit: { bp: 'مم زئبق', sugar: 'مجم/دل', heart_rate: 'في الدقيقة', spo2: '%', weight: 'كجم' } as Record<VitalKind, string>,
    upper: 'الرقم الكبير', lower: 'الرقم الصغير', value: 'الرقم',
    sugarTime: { fasting: 'صايم', after_meal: 'بعد الأكل', random: 'أي وقت' } as Record<NonNullable<VitalDto['sugar_time']>, string>,
    sugarWhen: 'قستها إمتى؟',
    level: { low: 'أقل من المعتاد', ok: 'في المعتاد', high: 'أعلى من المعتاد', urgent: 'محتاج تتصرف دلوقتي' } as Record<NonNullable<VitalDto['level']>, string>,
    add: 'سجّل قياس', what: 'قست إيه؟', when: 'الوقت', note: 'ملاحظة (اختياري)', save: 'احفظ القياس', saved: 'اتسجّل',
    bad: 'راجع الرقم. في الضغط، الرقم الأول لازم يكون أكبر من التاني.',
    urgent: 'الرقم ده خطر. لو حاسس بألم في الصدر أو دوخة أو صعوبة في النفس، اتصل بالإسعاف دلوقتي. ولو كويس، ارتاح خمس دقايق وقيس تاني وكلّم دكتورك.', call: 'اتصل 123',
    trends: 'قياساتي', period: 'الفترة', days: { '30': 'شهر', '90': '3 شهور', '365': 'سنة' } as Record<string, string>,
    none: 'لسه مفيش قياسات في الفترة دي.', noneHint: 'سجّل أول قياس من فوق وهتشوف الخط هنا.', table: 'كل القراءات في جدول', date: 'التاريخ', state: 'الحالة', remove: 'امسح', removeAsk: 'تمسح القياس ده؟',
    limit: 'الحد', chartHelp: 'حرّك بالأسهم عشان تقرا كل قياس',
    general: 'الحدود دي عامة للكبار ومش تشخيص. دكتورك ممكن يحدد لك أرقام تانية.',
    labs: 'التحاليل', addLab: 'ضيف تحليل', labName: 'اسم التحليل', labNameHint: 'مثال: صورة دم كاملة', labDate: 'تاريخ التحليل', file: 'اختار ملف PDF أو صورة', fileHint: 'لحد 3 ميجا. بيتحفظ مشفّر ومحدش يشوفه غيرك والدكتور اللي تديله إذن.',
    saveLab: 'احفظ التحليل', tooBig: 'الملف أكبر من 3 ميجا.', badFile: 'الملف ده مش PDF ولا صورة.', noLabs: 'لسه مفيش تحاليل محفوظة.',
    open: 'افتح الملف', explain: 'اشرحه بكلام بسيط', again: 'اشرح تاني', explaining: 'بنقرا التحليل…', removeLab: 'تمسح التحليل ده وملفه؟',
    consent: 'الملف هيتبعت لخدمة ذكاء اصطناعي عشان تقراه. غطّي اسمك ورقمك القومي لو مش عايزهم يتبعتوا.', agree: 'موافق، اقراه', cancel: 'لأ، شكراً',
    noAi: 'خدمة القراية مش متاحة دلوقتي. ده كلام عام، جرّب تاني بعد شوية.', notDoctor: 'الشرح من ذكاء اصطناعي وممكن يغلط، ومش تشخيص. ورّي التحليل لدكتور.',
    next: 'تعمل إيه', status: { high: 'عالي', low: 'واطي', critical: 'حرج', normal: 'طبيعي' } as Record<string, string>,
    fromPatient: 'قياسات وتحاليل المريض', fromPatientHint: 'كتبها المريض بنفسه، فراجعها قبل ما تعتمد عليها. المريض بيشوف إنك فتحتها.', show: 'اعرض القياسات والتحاليل',
  },
  {
    kind: { bp: 'Blood pressure', sugar: 'Blood sugar', heart_rate: 'Heart rate', spo2: 'Oxygen', weight: 'Weight' } as Record<VitalKind, string>,
    unit: { bp: 'mmHg', sugar: 'mg/dL', heart_rate: 'per minute', spo2: '%', weight: 'kg' } as Record<VitalKind, string>,
    upper: 'Upper number', lower: 'Lower number', value: 'Number',
    sugarTime: { fasting: 'Fasting', after_meal: 'After a meal', random: 'Any time' } as Record<NonNullable<VitalDto['sugar_time']>, string>,
    sugarWhen: 'When did you measure?',
    level: { low: 'Below usual', ok: 'Usual', high: 'Above usual', urgent: 'Act now' } as Record<NonNullable<VitalDto['level']>, string>,
    add: 'Write down a measurement', what: 'What did you measure?', when: 'Time', note: 'Note (optional)', save: 'Save measurement', saved: 'Saved',
    bad: 'Check the number. For blood pressure the first number is the larger one.',
    urgent: 'This number is dangerous. With chest pain, dizziness or trouble breathing, call the ambulance now. If you feel well, rest five minutes, measure again and call your doctor.', call: 'Call 123',
    trends: 'My measurements', period: 'Period', days: { '30': 'Month', '90': '3 months', '365': 'Year' } as Record<string, string>,
    none: 'No measurements in this period yet.', noneHint: 'Write down the first one above and the line appears here.', table: 'All readings in a table', date: 'Date', state: 'State', remove: 'Remove', removeAsk: 'Remove this measurement?',
    limit: 'Limit', chartHelp: 'Use the arrow keys to read each measurement',
    general: 'These limits are general ones for adults and no diagnosis. Your doctor may set others for you.',
    labs: 'Lab reports', addLab: 'Add a lab report', labName: 'Name of the test', labNameHint: 'Example: complete blood count', labDate: 'Date of the test', file: 'Choose a PDF or a picture', fileHint: 'Up to 3 MB. Stored encrypted; only you and a doctor you allow can see it.',
    saveLab: 'Save report', tooBig: 'The file is larger than 3 MB.', badFile: 'This file is neither a PDF nor a picture.', noLabs: 'No lab reports saved yet.',
    open: 'Open the file', explain: 'Explain in plain words', again: 'Explain again', explaining: 'Reading the report…', removeLab: 'Remove this report and its file?',
    consent: 'The file will be sent to an AI service to read it. Cover your name and National ID if you do not want to send them.', agree: 'Agree and read it', cancel: 'No, thanks',
    noAi: 'The reading service is not available right now. This is general advice; try again later.', notDoctor: 'This explanation is from AI, can be wrong and is no diagnosis. Show the report to a doctor.',
    next: 'What to do', status: { high: 'High', low: 'Low', critical: 'Critical', normal: 'Normal' } as Record<string, string>,
    fromPatient: 'Measurements and lab reports of the patient', fromPatientHint: 'Written down by the patient, so check before relying on them. The patient sees that you opened them.', show: 'Show measurements and lab reports',
  },
);
export const KINDS: VitalKind[] = ['bp', 'sugar', 'heart_rate', 'spo2', 'weight'];
/** The line a reading should stay under (or above, for oxygen). For adults, as in the levels of the server. */
export const LIMIT: Partial<Record<VitalKind, number>> = { bp: 140, sugar: 200, heart_rate: 100, spo2: 94 };
export const reading = (v: VitalDto): string => (v.value2 === null ? String(v.value) : `${v.value}/${v.value2}`);
export type { LabReportDto, VitalDto, VitalKind };

/** The dashed line. Sugar has one limit before eating and another after it, so a mixture of both has no line. */
export function limitFor(kind: VitalKind, rows: readonly VitalDto[]): number | undefined {
  if (!rows.some((r) => r.level !== null)) return undefined;
  if (kind !== 'sugar') return LIMIT[kind];
  const fasting = rows.filter((r) => r.sugar_time === 'fasting').length;
  return fasting === rows.length ? 126 : fasting === 0 ? LIMIT.sugar : undefined;
}
