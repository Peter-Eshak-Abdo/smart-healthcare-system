import { describe, expect, it, vi, afterEach } from 'vitest';
import { explainPrescription } from '../../src/ai/clinical/prescription-explainer.js';
import { runDynamicClinicalSafety } from '../../src/ai/clinical/safety-engine.js';
import { summarizePatientHistory } from '../../src/ai/clinical/summarizer.js';
import { LlmRouter } from '../../src/ai/llm-router.js';
import { scrubPii } from '../../src/ai/pii.js';
import { getKnowledgeBase } from '../../src/ai/rag/retriever.js';
import { runAssistantTriage } from '../../src/ai/triage/assistant-engine.js';
import { findReplyViolations } from '../../src/ai/triage/reply-validator.js';

afterEach(() => vi.restoreAllMocks());

const llmSays = (data: unknown) =>
  vi.spyOn(LlmRouter.prototype, 'generateStructured').mockResolvedValue({
    data,
    provider: 'gemini',
    model: 'test',
    inputTokens: 1,
    outputTokens: 1,
  } as never);

describe('PII never reaches the LLM', () => {
  it.each([
    ['رقمي ٠١٠١٢٣٤٥٦٧٨', '[PHONE]'],
    ['call 010 1234 5678 please', '[PHONE]'],
    ['+20 101-234-5678', '[PHONE]'],
    ['الرقم القومي ٢٩٦٠٥١٢١٢٣٤٥٦٧', '[NATIONAL_ID]'],
    ['ID 2 960512 12 34567', '[NATIONAL_ID]'],
    ['ملفي SH-EG000102', '[RECORD_ID]'],
    ['mona@test.com', '[EMAIL]'],
  ])('%s', (text, tag) => {
    const out = scrubPii(text);
    expect(out).toContain(tag);
    expect(out.replace(/\[[A-Z_]+\]/g, '')).not.toMatch(/\d{3}/);
  });

  it('removes names however they are spelled, and keeps medical numbers', () => {
    expect(scrubPii('انا احمد الشافعي وعندي صداع', ['أحمد محمود الشافعي'])).toBe('انا [PATIENT] [PATIENT] وعندي صداع');
    expect(scrubPii('ضغطي 150/95 والسكر 180 210 195 والحرارة 38.5')).toBe('ضغطي 150/95 والسكر 180 210 195 والحرارة 38.5');
  });
});

describe('LLM replies are checked before a patient sees them', () => {
  it.each([
    ['خد 500 مجم كل 8 ساعات', 'dose_instruction'],
    ['خد قرصين بعد الأكل', 'dose_instruction'],
    ['Take 2 tablets daily', 'dose_instruction'],
    ['عندك التهاب في الزايدة', 'diagnosis_claim'],
    ['You have a kidney infection', 'diagnosis_claim'],
    ['وقف الدواء فوراً', 'stop_medicine'],
    ['Stop taking your medication', 'stop_medicine'],
    ['ممكن تاخد أزيثروميسين', 'prescription_medicine'],
    ['Ask for azithromycin', 'prescription_medicine'],
    ['كلمني على 01012345678', 'unknown_contact'],
    ['see https://example.com', 'unknown_contact'],
  ])('rejects "%s"', (text, violation) => {
    expect(findReplyViolations([text])).toContain(violation);
  });

  it.each([
    'اشرب سوايل كتير وارتاح، ولو السخونية كملت ٣ أيام روح لدكتور باطنة.',
    'لو عندك التهاب في الزور معاه سخونية احجز عند أنف وأذن.',
    'ماتوقفش الدواء من غير ما تسأل الدكتور.',
    'If you have a fever for more than 3 days, see a doctor. Call 123 in an emergency.',
  ])('accepts "%s"', (text) => expect(findReplyViolations([text])).toEqual([]));

  it('replaces a rejected reply with the local one and says so', async () => {
    llmSays({
      triage_level: 'soon',
      reply_text: 'عندك التهاب، خد 500 مجم',
      self_care: [], warning_signs: [], recommended_specialty_code: 'ent', specialty_reason: 'الزور', follow_up_questions: [],
    });
    const res = await runAssistantTriage({}, {
      locale: 'ar', message: 'زوري واجعني من يومين', history: [], patientContext: { age_band: '18-34', sex: 'male' },
    });
    expect(res.validator).toEqual({ violations: ['dose_instruction', 'diagnosis_claim'], regenerated: false, fallback_used: true });
    expect(res.reply.text).not.toContain('500');
  });

  it('keeps an urgent red flag urgent when the model plays it down', async () => {
    llmSays({
      triage_level: 'self_care', reply_text: 'ارتاح شوية', self_care: [], warning_signs: [],
      recommended_specialty_code: 'cardiology', specialty_reason: 'القلب', follow_up_questions: [],
    });
    const res = await runAssistantTriage({}, {
      locale: 'ar', message: 'عندي نغزة في صدري', history: [], patientContext: { age_band: '18-34', sex: 'male' },
    });
    expect(res.triage.level).toBe('urgent');
  });
});

describe('The model cannot change clinical facts', () => {
  it('keeps the signed schedule in a prescription explanation', async () => {
    llmSays({
      overall_summary: 'x', general_tips: [],
      items: [{ drug_name: 'Other', purpose: 'p', timing_and_food: 't', simple_schedule: '4 times a day', warnings: [] }],
    });
    const out = await explainPrescription({}, {
      locale: 'en', prescriptionId: 'rx-facts-1',
      items: [{ drug_id: 'drug-metformin-1000', drug_name: 'Glucophage', dose: '1000 mg', frequency: 'twice_daily', duration_days: 30 }],
    });
    expect(out.items[0]).toMatchObject({ drug_name: 'Glucophage', simple_schedule: '1000 mg · twice a day · for 30 days' });
  });

  it('copies allergies and medicines into a summary from the record only', async () => {
    llmSays({
      headline: 'h', critical_alerts: [], active_conditions: ['Cancer'], active_medications: [], allergies_summary: 'none',
      recent_visits_summary: 'r', clinical_takeaway: 'c',
    });
    const out = await summarizePatientHistory({}, {
      patientId: 'p-facts-1', locale: 'en', ageBand: '18-34', sex: 'female', conditions: [], recentEncounters: [],
      allergies: [{ name: 'Penicillin', severity: 'severe' }], medications: [{ name: 'Concor', status: 'active' }],
    });
    expect(out.critical_alerts[0]).toContain('Penicillin');
    expect(out.active_conditions).toEqual([]);
    expect(out.active_medications).toEqual(['Concor']);
  });
});

describe('Drug safety rules', () => {
  const kb = getKnowledgeBase();
  const byIngredients = (...ings: string[]) =>
    kb.drugs.find((d) => d.active_ingredients.length === ings.length && ings.every((i) => d.active_ingredients.includes(i)))!.id;
  const check = (over: Partial<Parameters<typeof runDynamicClinicalSafety>[1]>) =>
    runDynamicClinicalSafety({}, { proposed: [], current: [], allergies: [], conditions: [], locale: 'en', ...over });
  const p = (...ids: string[]) => ids.map((drug_id, i) => ({ key: `p${i}`, drug_id }));
  const cur = (...ids: string[]) => ids.map((drug_id, i) => ({ key: `c${i}`, drug_id, from_restricted_record: false }));

  it('checks every ingredient of a combination and every spelling of a salt', async () => {
    const statinCombo = byIngredients('ING-AMLODIPINE', 'ING-ATORVASTATIN');
    expect(kb.findDrugByQuery(statinCombo)!.drug_classes).toEqual(expect.arrayContaining(['CLS-CCB', 'CLS-STATINS']));
    const res = await check({ proposed: p(byIngredients('ING-CLARITHROMYCIN')), current: cur(statinCombo) });
    expect(res.alerts.map((a) => a.severity)).toContain('major');
    const beta = await check({ proposed: p(byIngredients('ING-VERAPAMIL')), current: cur(byIngredients('ING-BISOPROLOL')) });
    expect(beta.alerts.some((a) => a.type === 'drug_drug' && a.severity === 'major')).toBe(true);
  });

  it('nystatin is not a statin', () => {
    const nystatin = kb.drugs.find((d) => d.active_ingredients.includes('ING-NYSTATIN'))!;
    expect(nystatin.drug_classes).not.toContain('CLS-STATINS');
  });

  it('catches flucloxacillin for an amoxicillin allergy, a legacy code and free text', async () => {
    const fluclox = kb.drugs.find((d) => d.active_ingredients.includes('ING-FLUCLOXACILLIN'))!.id;
    for (const allergy of [
      { allergen_type: 'ingredient' as const, allergen_code: 'ING-AMOXICILLIN' },
      { allergen_type: 'other' as const, allergen_code: 'PENICILLIN' },
      { allergen_type: 'other' as const, allergen_code: null, allergen_text: 'بنسلين' },
      { allergen_type: 'other' as const, allergen_code: null, allergen_text: 'Augmentin' },
    ]) {
      const res = await check({ proposed: p(fluclox), allergies: [{ ...allergy, severity: 'severe' }] });
      expect(res.alerts.some((a) => a.type === 'drug_allergy' && a.severity === 'contraindicated')).toBe(true);
    }
  });

  it('reports what it could not check', async () => {
    const drug = byIngredients('ING-OMEPRAZOLE');
    const text = await check({ proposed: p(drug), allergies: [{ allergen_type: 'other', allergen_text: 'حاجة خدتها زمان', severity: 'severe' }] });
    expect(text.checks_status).toBe('partial');
    expect(text.alerts.map((a) => a.alert_key)).toContain('DA:UNMATCHED');
    const unknown = await check({ proposed: p(drug), current: cur('not-a-real-drug') });
    expect(unknown.checks_status).toBe('partial');
    expect(unknown.unmapped_drug_ids).toEqual(['not-a-real-drug']);
  });

  it('separates a renewal from taking the same ingredient twice', async () => {
    const para = kb.drugs.filter((d) => d.active_ingredients.includes('ING-PARACETAMOL') && d.drug_classes.includes('CLS-ANALGESICS-ANTIPYRETICS'));
    const renewal = await check({ proposed: p(para[0]!.id), current: cur(para[0]!.id) });
    expect(renewal.alerts.find((a) => a.alert_key === 'DUP:ING-PARACETAMOL')?.severity).toBe('moderate');
    const doubled = await check({ proposed: p(para[0]!.id), current: cur(para[1]!.id) });
    expect(doubled.alerts.find((a) => a.alert_key === 'DUP:ING-PARACETAMOL')?.severity).toBe('major');
  });

  it('an unclear name stays unknown instead of becoming some other medicine', () => {
    for (const q of ['غير محدد', 'Unidentified', 'tab', 'cream 30 gm', 'zz']) expect(kb.findDrugByQuery(q)).toBeUndefined();
    expect(kb.findDrugByQuery('Concor 5mg Tab')?.active_ingredients).toEqual(['ING-BISOPROLOL']);
  });
});

/** Retrieval quality on how patients really write. The floor stops silent regressions. */
const LABELLED: Array<[string, string]> = [
  ['قلبي بيدق بسرعة وخفقان', 'cardiology'], ['ضغطي عالي بقالي فترة', 'cardiology'],
  ['كحة وبلغم من أسبوعين', 'pulmonology'], ['بنهج لما بطلع السلم وتزييق', 'pulmonology'],
  ['حموضة وحرقان في المعدة', 'gastroenterology'], ['بطني منفوخة وانتفاخ بعد الأكل', 'gastroenterology'],
  ['صداع نصفي بيجيلي كل أسبوع', 'neurology'], ['تنميل في ايدي ودوخة', 'neurology'],
  ['زوري واجعني ولوزي وارمة', 'ent'], ['جيوب أنفية ورشح', 'ent'],
  ['طفح جلدي وهرش', 'dermatology'], ['اكزيما في ايدي', 'dermatology'],
  ['ركبتي واجعاني', 'orthopedics'], ['وجع في الضهر والمفاصل', 'orthopedics'],
  ['حرقان في البول', 'urology'], ['حصوة في الكلى ووجع في الجنب', 'urology'],
  ['عطش شديد والسكر عالي', 'endocrinology'], ['مشكلة في الغدة الدرقية', 'endocrinology'],
  ['عيني حمرا وبتدمع', 'ophthalmology'], ['احمرار وحرقان في العين', 'ophthalmology'],
  ['تطعيم ابني الرضيع', 'pediatrics'], ['مغص رضيع', 'pediatrics'],
  ['الدورة متأخرة', 'obstetrics_gynecology'], ['متابعة حمل', 'obstetrics_gynecology'],
  ['ضرسي بيوجعني', 'dentistry'], ['لثتي وارمة وبتنزف', 'dentistry'],
  ['مش عارف انام وقلق', 'psychiatry'], ['توتر وأرق', 'psychiatry'],
  ['سخونية وتكسير في الجسم', 'general_practice'], ['برد وإنفلونزا', 'general_practice'],
  ['heartburn and stomach acid', 'gastroenterology'], ['itchy skin rash', 'dermatology'],
  ['knee pain when walking', 'orthopedics'], ['burning when urinating', 'urology'],
  ['toothache', 'dentistry'], ['anxiety and insomnia', 'psychiatry'],
];

describe('RAG retrieval', () => {
  it('routes everyday complaints to the right specialty', async () => {
    const misses: string[] = [];
    for (const [query, want] of LABELLED) {
      const [top] = await getKnowledgeBase().retrieve(query, { kind: 'triage', topK: 1 });
      const got = (top?.doc.raw as { specialty_code?: string } | undefined)?.specialty_code ?? 'none';
      if (got !== want) misses.push(`${query} -> ${got}`);
    }
    expect(misses, misses.join('\n')).toEqual([]);
  });

  it('returns nothing for text it has no knowledge about', async () => {
    for (const q of ['ممكن اعرف الساعة كام', 'football match results', 'عندي']) {
      const hits = await getKnowledgeBase().retrieve(q, { kind: 'triage', topK: 3 });
      expect(hits.map((h) => h.doc.id), q).toEqual([]);
    }
  });
});
