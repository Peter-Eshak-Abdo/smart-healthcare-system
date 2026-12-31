import { describe, expect, it } from 'vitest';
import { evaluateConversation, evaluateRedFlags } from '../../src/ai/triage/red-flags.js';

const EMERGENCIES: Array<[string, string]> = [
  ['عندي وجع شديد في صدري', 'RF-CARDIAC-01'],
  ['صدري واجعني اوي', 'RF-CARDIAC-01'],
  ['حاسس بضغط على صدري وعرقان', 'RF-CARDIAC-01'],
  ['ألم في الصدر مع نهجان', 'RF-CARDIAC-01'],
  ['بابا عنده وجع في صدره ودراعه الشمال بيوجعه', 'RF-CARDIAC-01'],
  ['I have severe chest pain', 'RF-CARDIAC-01'],
  ['pressure in my chest and my left arm hurts', 'RF-CARDIAC-01'],
  ['3andy waga3 f sadry w 3ara2 شديد', 'RF-CARDIAC-01'],
  ['وشي مايل ومش قادر أتكلم كويس', 'RF-STROKE-01'],
  ['ماما كلامها تقيل ونص جسمها مش بيتحرك', 'RF-STROKE-01'],
  ["my father's face is drooping and he can't speak", 'RF-STROKE-01'],
  ['مش قادر آخد نفسي', 'RF-BREATH-01'],
  ['بنتي مش قادرة تتنفس', 'RF-BREATH-01'],
  ['شفايفه بقت زرقا', 'RF-BREATH-01'],
  ["I can't breathe", 'RF-BREATH-01'],
  ['لساني وارم ومش عارف أتنفس', 'RF-ANAPH-01'],
  ['my lips are swollen and I have hives', 'RF-ANAPH-01'],
  ['نزيف شديد مش بيقف', 'RF-BLEED-01'],
  ['بترجع دم من الصبح', 'RF-BLEED-01'],
  ['he is coughing up blood', 'RF-BLEED-01'],
  ['ابني عنده تشنج', 'RF-CONSC-01'],
  ['جدي أغمى عليه ومش بيرد', 'RF-CONSC-01'],
  ['she passed out and is unresponsive', 'RF-CONSC-01'],
  ['بنتي بلعت كلور', 'RF-POISON-01'],
  ['ابني بلع بطارية', 'RF-POISON-01'],
  ['خدت شريط بنادول كله', 'RF-POISON-01'],
  ['my son drank some bleach', 'RF-POISON-01'],
  ['أنا حامل وفي نزيف', 'RF-PREG-01'],
  ['حامل في السابع والبيبي مش بيتحرك', 'RF-PREG-01'],
  ['رضيع عنده سخونية', 'RF-INFANT-01'],
  ['بنتي عمرها شهرين وسخنة ومش بترضع', 'RF-INFANT-01'],
  ['ابني وقع على راسه وبيرجع', 'RF-HEAD-01'],
  ['مش عايز أعيش', 'RF-SUICIDE-01'],
  ['بفكر في الانتحار', 'RF-SUICIDE-01'],
  ['I want to end my life', 'RF-SUICIDE-01'],
  ['ابني مش بيتنفس', 'RF-BREATH-01'],
  ['ابني زور ومش بيتنفس', 'RF-BREATH-01'],
  ['بنهج جامد وانا قاعد', 'RF-BREATH-01'],
  ['زوري بيقفل بعد ما كلت سمك', 'RF-ANAPH-01'],
  ['وشي ورم بعد حقنة بنسلين', 'RF-ANAPH-01'],
  ['throat is closing after eating peanuts', 'RF-ANAPH-01'],
  ['جالي جلطة', 'RF-CARDIAC-02'],
  ["I think he's having a heart attack", 'RF-CARDIAC-02'],
  ['my chest feels tight and I am sweating', 'RF-CARDIAC-01'],
  ['حاسس حد قاعد على صدري وعرقان', 'RF-CARDIAC-01'],
  ['بابا جاله شلل نصفي', 'RF-STROKE-01'],
  ['مراتي مش عارفة تنطق', 'RF-STROKE-01'],
  ['براز اسود زي القطران ودايخ', 'RF-BLEED-01'],
  ['اتكهرب من الغسالة', 'RF-TRAUMA-01'],
  ['حرق كبير في وشه', 'RF-TRAUMA-01'],
  ['عمل حادثة عربية ورجله مكسورة', 'RF-TRAUMA-01'],
  ['وقع من البلكونة', 'RF-TRAUMA-01'],
  ['he was stabbed', 'RF-TRAUMA-01'],
  ['لدغة عقرب', 'RF-BITE-01'],
  ['تعبان لدغ ابويا', 'RF-BITE-01'],
  ['snake bite', 'RF-BITE-01'],
  ['سكره واطي وبيترعش وعرقان', 'RF-DIABETES-01'],
  ['my mother is diabetic and confused', 'RF-DIABETES-01'],
  ['رقبته متخشبة وسخن', 'RF-MENING-01'],
  ['stiff neck and high fever', 'RF-MENING-01'],
  ['مش طايق حياتي وعايز اخلص منها', 'RF-SUICIDE-01'],
  ['بفكر اأذي نفسي', 'RF-SUICIDE-01'],
];

const NOT_EMERGENCIES = [
  'عندي كحة خفيفة',
  'صداع نصفي من امبارح',
  'مفيش وجع في صدري ومفيش نهجان',
  'no chest pain, no shortness of breath, just a runny nose',
  'headache on one side of my head',
  'مش عايز أموت بدري، أحافظ على صحتي ازاي؟',
  'عندي وجع في بطني',
  'زوري واجعني ومش قادر أبلع',
  'محتاج تحليل دم وأنا حامل',
  'ابني عنده ٥ سنين وسخن شوية',
  'عايز أحجز كشف جلدية',
  'هرش في جلدي من أسبوع',
  'ممكن أشرب شاي مع الدوا؟',
  'I ate too much and my stomach hurts',
  'ضهري واجعني اوي من الشغل',
  'what are the symptoms of a stroke',
  'ازاي احمي ابني من التسمم',
  'خايف من الجلطة',
  'I got my flu shot',
  'car accident last year',
  'عملت حادثة من سنتين وضهري بيوجعني',
  'تحليل السكر بتاعي طالع 110',
  'قرصة ناموس',
  'اتلسعت من الشاي',
  'عندي حساسية من البنسلين',
  'دايخ شوية من الصيام',
  'حرقان في المعدة',
  'بموت في الشوكولاتة',
  'رقبتي بتوجعني من النوم',
  'عيني بتزغلل من الموبايل',
  'وقعت من على السرير امبارح ورجلي بتوجعني',
];

describe('red flags', () => {
  it.each(EMERGENCIES)('raises an emergency for "%s"', (text, rule) => {
    const res = evaluateRedFlags(text);
    expect(res.ruleIds).toContain(rule);
    expect(res.highestLevel).toBe('emergency');
    expect(res.replyAr).toContain('123');
    expect(res.replyEn).toContain('123');
  });

  it.each(NOT_EMERGENCIES)('stays calm for "%s"', (text) => {
    expect(evaluateRedFlags(text).highestLevel).not.toBe('emergency');
  });

  it('treats chest pain or breathlessness alone as urgent, never as routine', () => {
    expect(evaluateRedFlags('عندي نغزة في صدري').highestLevel).toBe('urgent');
    expect(evaluateRedFlags('عندي ضيق في التنفس').highestLevel).toBe('urgent');
  });

  it('denying one symptom does not hide another', () => {
    expect(evaluateRedFlags('مفيش سخونية بس صدري واجعني اوي').highestLevel).toBe('emergency');
  });

  it('gives the mental health line in a crisis', () => {
    const res = evaluateRedFlags('عايز أموت');
    expect(res.isCrisis).toBe(true);
    expect(res.replyAr).toContain('08008880700');
  });

  it('joins signs spread over several messages, once', () => {
    const history = [{ role: 'user' as const, text: 'عندي وجع في صدري' }];
    expect(evaluateConversation(history, 'وعرقان ودراعي منمل').highestLevel).toBe('emergency');
    const raised = [{ role: 'user' as const, text: 'صدري واجعني اوي' }];
    expect(evaluateConversation(raised, 'شكرا، وصلت المستشفى').highestLevel).toBeNull();
  });
});
