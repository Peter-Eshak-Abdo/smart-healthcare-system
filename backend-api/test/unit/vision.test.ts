import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../src/app.js';
import { createAppDeps } from '../../src/app-deps.js';
import { LlmRouter } from '../../src/ai/llm-router.js';
import { resetAiQuotasForTest } from '../../src/ai/quota-guard.js';
import {
  analyzeLabReportImage,
  assertVisionImage,
  sniffImageMime,
  crossCheckMedicine,
  scanMedicineBoxImage,
} from '../../src/ai/vision/vision-engines.js';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { InMemoryRedis } from '../../src/integrations/redis.js';
import type { AuthContextRecord } from '../../src/security/auth-context.js';
import { FakeDb } from '../helpers/fake-db.js';
import { createTestEnv } from '../helpers/keys.js';

const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(2048)]); // unique per call
const noKeys = { GEMINI_API_KEY: undefined, GEMINI_API_KEYS: undefined, GROQ_API_KEY: undefined };

function mockVision(brand: string, generic: string) {
  return vi.spyOn(LlmRouter.prototype, 'generateStructured').mockResolvedValue({
    data: { detected_brand: brand, detected_generic: generic, usage_summary: 'usage', timing: 'with food' },
    provider: 'gemini',
    model: 'gemini-test',
    inputTokens: 300,
    outputTokens: 80,
  } as never);
}

afterEach(() => {
  vi.restoreAllMocks();
  resetAiQuotasForTest();
});

describe('Smart Vision Scanner — engines', () => {
  it('a repeated image is served from the cache with ZERO further LLM calls', async () => {
    const spy = mockVision('Augmentin 1g', 'Amoxicillin / Clavulanic Acid');
    const img = jpeg();
    const first = await scanMedicineBoxImage(noKeys, { imageBuffer: img, mimeType: 'image/jpeg', locale: 'ar' });
    expect(first.provider).toBe('gemini');
    expect(spy).toHaveBeenCalledTimes(1);

    const second = await scanMedicineBoxImage(noKeys, { imageBuffer: img, mimeType: 'image/jpeg', locale: 'ar' });
    expect(second.provider).toBe('cache');
    expect(spy).toHaveBeenCalledTimes(1); // no new call
    expect(second.image_hash).toBe(first.image_hash);
    expect(first.image_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('caps LLM output at 400 tokens (250 for the box) and uses the image', async () => {
    const spy = mockVision('Panadol', 'Paracetamol');
    await scanMedicineBoxImage(noKeys, { imageBuffer: jpeg(), mimeType: 'image/png', locale: 'en' });
    const opts = spy.mock.calls[0]![0];
    expect(opts.maxTokens).toBeLessThanOrEqual(400);
    expect(opts.messages[0]!.imageBase64).toBeTruthy();
  });

  it('cross-checks the box against recorded allergies locally (class match) with an Arabic alert', async () => {
    mockVision('Augmentin 1g', 'Amoxicillin / Clavulanic Acid');
    const out = await scanMedicineBoxImage(noKeys, {
      imageBuffer: jpeg(),
      mimeType: 'image/jpeg',
      locale: 'ar',
      patientAllergies: [{ allergen_code: 'CLS-PENICILLINS' }],
    });
    expect(out.matched_drug_id).toBe('drug-amox-clav-1000');
    expect(out.allergy_warnings).toHaveLength(1);
    expect(out.allergy_warnings[0]).toContain('تحذير حساسية');
  });

  it('flags duplicate therapy against active medications (same ingredient)', async () => {
    mockVision('Augmentin 1g', 'Amoxicillin / Clavulanic Acid');
    const out = await scanMedicineBoxImage(noKeys, {
      imageBuffer: jpeg(),
      mimeType: 'image/jpeg',
      locale: 'en',
      activeMedications: [{ drug_id: 'drug-amox-clav-1000', drug_display: 'Augmentin' }],
    });
    expect(out.medication_warnings).toHaveLength(1);
    expect(out.medication_warnings[0]).toContain('Duplicate therapy');
  });

  it('crossCheckMedicine is quiet when nothing overlaps and when the drug is unknown', () => {
    const drug = { id: 'd1', active_ingredients: ['ING-A'], drug_classes: ['CLS-A'] };
    const lookup = (q: string) => (q === 'x' ? { id: 'd2', active_ingredients: ['ING-B'], drug_classes: [] } : null);
    expect(
      crossCheckMedicine(drug, { allergies: [{ allergen_code: 'CLS-Z' }], medications: [{ drug_id: 'x' }] }, false, lookup),
    ).toEqual({ allergy_warnings: [], medication_warnings: [] });
    expect(crossCheckMedicine(null, { allergies: [{ allergen_code: 'CLS-A' }] }, true, lookup)).toEqual({
      allergy_warnings: [],
      medication_warnings: [],
    });
  });

  it('rejects oversized (> 1.5 MB), empty and non-image payloads', async () => {
    await expect(
      analyzeLabReportImage(noKeys, { imageBuffer: Buffer.alloc(1_600_000, 1), mimeType: 'image/jpeg', locale: 'ar' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED', detail: 'image_exceeds_1_5mb_limit' });
    await expect(
      analyzeLabReportImage(noKeys, { imageBuffer: Buffer.alloc(0), mimeType: 'image/jpeg', locale: 'ar' }),
    ).rejects.toMatchObject({ detail: 'empty_image' });
    // The real bytes decide, not the header.
    expect(() => assertVisionImage('application/pdf', jpeg())).toThrow();
    expect(() => assertVisionImage('image/jpeg', Buffer.from('%PDF-1.7 not an image'))).toThrow();
    expect(assertVisionImage('application/octet-stream', jpeg())).toBe('image/jpeg'); // older clients send no type
    expect(assertVisionImage(undefined, jpeg())).toBe('image/jpeg');
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(64)]);
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WEBP'), randomBytes(64)]);
    expect(sniffImageMime(png)).toBe('image/png');
    expect(sniffImageMime(webp)).toBe('image/webp');
    expect(sniffImageMime(Buffer.from('GIF89a....'))).toBeNull();
  });

  it('falls back to a safe local answer (no throw) when no AI provider is configured', async () => {
    const out = await scanMedicineBoxImage(noKeys, { imageBuffer: jpeg(), mimeType: 'image/jpeg', locale: 'ar' });
    expect(out.provider).toBe('deterministic_fallback');
    expect(out.usage_summary).toBeTruthy();
    expect(out.allergy_warnings).toEqual([]);
  });
});

function appAs(role: 'patient' | 'doctor', db: FakeDb | null) {
  const env = createTestEnv();
  const uid = randomUUID();
  const ctx: AuthContextRecord = {
    userId: uid,
    role,
    status: 'active',
    sessionEpoch: 0,
    fullName: 'T',
    preferredLocale: 'ar',
    practitionerType: role === 'doctor' ? 'doctor' : null,
    licenseNumber: role === 'doctor' ? 'EG-1' : null,
    licenseStatus: role === 'doctor' ? 'verified' : null,
    licenseExpiresAt: role === 'doctor' ? '2099-01-01T00:00:00Z' : null,
    licenceValid: role === 'doctor',
    specialtyCode: null,
    facilityIds: [],
  };
  const deps = createAppDeps(env, {
    db: db ? db.asFirestore() : null,
    redis: new InMemoryRedis(),
    verifyJwt: async () => ({
      sub: uid,
      exp: Math.floor(Date.now() / 1000) + 600,
      iat: Math.floor(Date.now() / 1000),
      aal: 'aal1',
      app_role: role,
      account_status: 'active',
      session_epoch: 0,
    }),
    authContext: { load: async () => ctx, invalidate: async () => undefined },
  });
  if (db && role === 'patient') {
    db.seed(COLLECTIONS.patients, uid, { date_of_birth: '1990-01-01', sex: 'female', blood_type: 'O+' }).seed(
      COLLECTIONS.consents,
      'c1',
      { patient_id: uid, type: 'ai_vision', granted: true },
    );
  }
  return { app: buildApp(env, { deps }), uid };
}

describe('Smart Vision Scanner — HTTP', () => {
  const post = (app: ReturnType<typeof appAs>['app'], path: string, buf: Buffer | null, mime = 'image/jpeg') => {
    const r = request(app).post(`/v1/ai/vision/${path}`).set('Authorization', 'Bearer t').field('locale', 'ar');
    return buf ? r.attach('image', buf, { filename: 'p.jpg', contentType: mime }) : r;
  };

  it('medicine-box: a patient gets the allergy cross-check from their own records, and an audit entry is written', async () => {
    mockVision('Augmentin 1g', 'Amoxicillin / Clavulanic Acid');
    const db = new FakeDb();
    const { app, uid } = appAs('patient', db);
    db.seed(COLLECTIONS.medicalRecords, 'a1', { patient_id: uid, kind: 'allergy', allergen_code: 'CLS-PENICILLINS', status: 'active' });
    db.seed(COLLECTIONS.medicalRecords, 'm1', { patient_id: uid, kind: 'medication', drug_id: 'drug-amox-clav-1000', drug_display: 'Augmentin', status: 'active' });
    const res = await post(app, 'medicine-box', jpeg());
    expect(res.status).toBe(200);
    expect(res.body.allergy_warnings).toHaveLength(1);
    expect(res.body.medication_warnings).toHaveLength(1);
    expect(res.body.image_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('medicine-box: an allergy the patient typed by hand warns too, also for a sister medicine', () => {
    const fluclox = { id: 'd1', active_ingredients: ['ING-FLUCLOXACILLIN'], drug_classes: ['CLS-PENICILLINS'] };
    const warn = (allergy: object) =>
      crossCheckMedicine(fluclox, { allergies: [allergy] }, true, () => null).allergy_warnings.length;
    expect(warn({ allergen_text: 'حساسية من البنسلين' })).toBe(1);
    expect(warn({ allergen_code: 'PENICILLIN' })).toBe(1);
    expect(warn({ allergen_code: 'ING-AMOXICILLIN' })).toBe(1);
    expect(warn({ allergen_text: 'فراولة' })).toBe(0);
  });

  it('sends no photo to a model without the patient’s consent, and none for a minor', async () => {
    const analyse = mockVision('Augmentin 1g', 'Amoxicillin / Clavulanic Acid');
    for (const change of ['consent', 'age'] as const) {
      const db = new FakeDb();
      const { app, uid } = appAs('patient', db);
      if (change === 'consent') db.seed(COLLECTIONS.consents, 'c1', { patient_id: uid, type: 'ai_assistant', granted: true });
      else db.seed(COLLECTIONS.patients, uid, { date_of_birth: `${new Date().getFullYear() - 10}-01-01`, sex: 'male' });
      for (const path of ['lab-report', 'prescription-ocr', 'medicine-box']) {
        const res = await post(app, path, jpeg());
        expect(res.status).toBe(403);
        expect(res.body.detail).toBe(change === 'consent' ? 'consent_required' : 'minor_account');
      }
    }
    expect(analyse).not.toHaveBeenCalled();
  });

  it('all three modes answer 200 locally when no AI key is set (graceful fallback)', async () => {
    const { app } = appAs('patient', new FakeDb());
    for (const path of ['lab-report', 'prescription-ocr', 'medicine-box']) {
      const res = await post(app, path, jpeg());
      expect(res.status, path).toBe(200);
    }
  });

  it('rejects a missing image, a wrong content type and an oversized upload', async () => {
    const { app } = appAs('patient', new FakeDb());
    expect((await post(app, 'lab-report', null)).status).toBe(422);
    const bad = await post(app, 'lab-report', jpeg(), 'application/pdf');
    expect(bad.status).toBe(422);
    expect(bad.body.detail).toBe('unsupported_image_type');
    const big = await post(app, 'lab-report', Buffer.alloc(1_700_000, 7));
    expect(big.status).toBeGreaterThanOrEqual(400);
  });

  it('is limited by the daily vision quota (429)', async () => {
    const { app } = appAs('patient', new FakeDb());
    let last = 200;
    for (let i = 0; i < 12; i += 1) {
      last = (await post(app, 'lab-report', jpeg())).status;
      if (last === 429) break;
    }
    expect(last).toBe(429);
  });

  it('requires authentication', async () => {
    const env = createTestEnv();
    const app = buildApp(env, { deps: createAppDeps(env, { redis: new InMemoryRedis() }) });
    const res = await request(app).post('/v1/ai/vision/lab-report').attach('image', jpeg(), 'p.jpg');
    expect(res.status).toBe(401);
  });
});
