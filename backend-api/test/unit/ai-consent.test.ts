import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LlmRouter } from '../../src/ai/llm-router.js';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { World } from '../helpers/world.js';

const RX = randomUUID();

/** What a doctor or the patient opens may be sent to an AI provider only while the patient agrees to it. */
describe('patient data and outside AI providers', () => {
  let w: World;
  let patient: string;
  let doctor: string;
  /** For each generation: could it reach a provider, or was it local? */
  let reachable: boolean[];

  beforeEach(() => {
    reachable = [];
    w = new World({ env: { GEMINI_API_KEY: 'test-key-not-real' } });
    patient = w.patient({ date_of_birth: '1990-01-01' });
    doctor = w.user('doctor');
    w.grant(patient, doctor);
    w.db
      .seed(COLLECTIONS.prescriptions, RX, { patient_id: patient, status: 'issued' })
      .seed(COLLECTIONS.prescriptionItems, 'i1', { prescription_id: RX, drug_id: 'd1', dose: '1 tablet', frequency: 'once_daily', duration_days: 5 });
    vi.spyOn(LlmRouter.prototype, 'generateStructured').mockImplementation(async function (this: LlmRouter, opts) {
      reachable.push((this as unknown as { geminiKeys: string[] }).geminiKeys.length > 0);
      return { data: opts.fallback(), provider: 'deterministic_fallback', model: 'local', inputTokens: 0, outputTokens: 0 };
    });
  });
  afterEach(() => vi.restoreAllMocks());

  const agree = (granted: boolean) =>
    w.call('post', '/patients/me/consents', patient, { type: 'ai_assistant', version: '1.0', granted });

  it.each([
    ['the doctor’s summary', () => w.call('get', `/patients/${patient}/ai-summary?locale=en`, doctor)],
    ['a prescription explained', () => w.call('get', `/patients/me/prescriptions/${RX}/explain?locale=en`, patient)],
    ['a dictated visit', () => w.call('post', '/ai/scribe/soap', doctor, { patient_id: patient, transcript: 'Cough for two days', locale: 'en' })],
  ])('%s stays on this server unless the patient agreed, and again after they withdraw', async (_name, open) => {
    expect((await open()).status).toBe(200);
    expect(reachable).toEqual([false]);

    await agree(true);
    expect((await open()).status).toBe(200);
    expect(reachable).toEqual([false, true]);

    await agree(false);
    w.db.data.delete(COLLECTIONS.aiCache);
    expect((await open()).status).toBe(200);
    expect(reachable.filter(Boolean)).toHaveLength(1);
  });

  it('dictation needs a grant from that patient', async () => {
    const res = await w.call('post', '/ai/scribe/soap', w.user('doctor'), { patient_id: patient, transcript: 'Cough for two days', locale: 'en' });
    expect(res.status).toBe(403);
  });
});
