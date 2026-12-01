import type { AppRole } from '@smarthealth/contracts';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { createAppDeps, type AppDeps } from '../../src/app-deps.js';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import type { InternalFaceAnalyzeResponse } from '../../src/integrations/ai-client.js';
import { InMemoryRedis } from '../../src/integrations/redis.js';
import { decideFaceVerification } from '../../src/modules/pharmacy/face-verification.js';
import { consumePickupToken } from '../../src/modules/pharmacy/pickup-token-guard.js';
import type { AuthContextRecord } from '../../src/security/auth-context.js';
import { requireFacilityMembership } from '../../src/security/facility-membership.js';
import { AppError } from '../../src/shared/errors.js';
import { FakeDb } from '../helpers/fake-db.js';
import { createTestEnv } from '../helpers/keys.js';

const PHARMACY = 'fac-cairo-pharm-01';
const CLINIC = 'fac-cairo-clinic-01';

function appFor(role: Extract<AppRole, 'pharmacist' | 'doctor'>, facilityIds: string[], extra: Partial<AppDeps> = {}) {
  const env = createTestEnv();
  const uid = randomUUID();
  const ctx: AuthContextRecord = {
    userId: uid,
    role,
    status: 'active',
    sessionEpoch: 0,
    fullName: 'Test Practitioner',
    preferredLocale: 'ar',
    practitionerType: role,
    licenseNumber: 'EG-1',
    licenseStatus: 'verified',
    licenseExpiresAt: '2099-01-01T00:00:00Z',
    licenceValid: true,
    specialtyCode: null,
    facilityIds,
  };
  const deps = createAppDeps(env, {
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
    ...extra,
  });
  return { app: buildApp(env, { deps }), deps, uid };
}

describe('#19 facility membership is enforced', () => {
  it('requireFacilityMembership allows member facilities and denies others', () => {
    expect(() => requireFacilityMembership({ facilityIds: [PHARMACY] }, PHARMACY)).not.toThrow();
    expect(() => requireFacilityMembership({ facilityIds: [PHARMACY] }, CLINIC)).toThrow(AppError);
    expect(() => requireFacilityMembership({ facilityIds: [] }, PHARMACY)).toThrow(AppError);
  });

  it('pharmacy verify returns 403 facility_membership_required for a non-member pharmacy_id', async () => {
    const { app } = appFor('pharmacist', [PHARMACY]);
    const res = await request(app)
      .post('/v1/pharmacy/prescriptions/verify')
      .set('Authorization', 'Bearer t')
      .send({ mode: 'pickup_token', pickup_token: 'SH1.abc.def', pharmacy_id: CLINIC });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('RBAC_FORBIDDEN');
    expect(res.body.detail).toBe('facility_membership_required');
  });

  it('pharmacy verify passes the membership check for a member pharmacy (fails later on the token)', async () => {
    const { app } = appFor('pharmacist', [PHARMACY], { db: new FakeDb().asFirestore() });
    const res = await request(app)
      .post('/v1/pharmacy/prescriptions/verify')
      .set('Authorization', 'Bearer t')
      .send({ mode: 'pickup_token', pickup_token: 'SH1.abc.def', pharmacy_id: PHARMACY });
    expect(res.body.detail).not.toBe('facility_membership_required');
    expect(res.body.code).toBe('PICKUP_TOKEN_INVALID');
  });

  it('doctor cannot open an encounter at a facility they do not belong to', async () => {
    const { app } = appFor('doctor', ['fac-cairo-clinic-01']);
    const res = await request(app)
      .post(`/v1/doctor/patients/${randomUUID()}/encounters`)
      .set('Authorization', 'Bearer t')
      .send({ encounter_type: 'outpatient', facility_id: 'fac-alex-hospital-09' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('RBAC_FORBIDDEN');
    expect(res.body.detail).toBe('facility_membership_required');
  });
});

describe('#21 pickup token is single-use', () => {
  it('first use succeeds, any reuse is rejected with pickup_token_reused', async () => {
    const redis = new InMemoryRedis();
    const jti = randomUUID();
    const exp = Math.floor(Date.now() / 1000) + 300;
    await expect(consumePickupToken(redis, jti, exp)).resolves.toBeUndefined();
    await expect(consumePickupToken(redis, jti, exp)).rejects.toMatchObject({
      code: 'PICKUP_TOKEN_INVALID',
      detail: 'pickup_token_reused',
    });
  });

  it('different tokens are independent and the marker expires with the token', async () => {
    const redis = new InMemoryRedis();
    const exp = Math.floor(Date.now() / 1000) + 1;
    await consumePickupToken(redis, 'jti-a', exp);
    await expect(consumePickupToken(redis, 'jti-b', exp)).resolves.toBeUndefined();
    expect(await redis.get('rx:pickup:used:jti-a')).toBe('1');
    // A token that is already past exp still gets a 1 s marker (never a zero/negative TTL).
    await expect(consumePickupToken(redis, 'jti-old', exp - 100)).resolves.toBeUndefined();
  });
});

function faceAnalysis(vector: number[], over: Partial<InternalFaceAnalyzeResponse> = {}): InternalFaceAnalyzeResponse {
  return {
    face_detected: true,
    face_count: 1,
    selected_face: { bbox: [0, 0, 1, 1], det_score: 0.99 },
    quality: { score: 0.9, blur: 0, brightness: 128, yaw: 0, pitch: 0, passed: true, hints: [] },
    liveness: {
      mode: 'passive',
      score: 0.9,
      passed: true,
      checks: { pad_model: 0.9, challenge_completed: null, frame_consistency: true },
    },
    template: { vector, dim: vector.length },
    model_version: 'test',
    transform_key_version: 1,
    timings_ms: { decode: 1, detect: 1, liveness: 1, embed: 1, total: 4 },
    ...over,
  };
}

describe('#20 POST /v1/pharmacy/face-verifications', () => {
  it('decideFaceVerification matches against any of the patient templates', () => {
    const env = { FACE_MATCH_ACCEPT: 0.5 };
    expect(decideFaceVerification([1, 0], [{ transformed_vector: [1, 0] }], env).result).toBe('match');
    expect(decideFaceVerification([1, 0], [{ transformed_vector: [0, 1] }], env).result).toBe('no_match');
    expect(
      decideFaceVerification([1, 0], [{ transformed_vector: [0, 1] }, { transformed_vector: [1, 0] }], env).result,
    ).toBe('match');
    expect(decideFaceVerification([1, 0], [], env).result).toBe('no_match');
  });

  function setup(probe: number[], enrolled: number[] | null) {
    const rxId = randomUUID();
    const patientId = randomUUID();
    const db = new FakeDb().seed(COLLECTIONS.prescriptions, rxId, {
      rx_number: 'RX-2026-000123',
      patient_id: patientId,
    });
    if (enrolled) {
      db.seed(COLLECTIONS.biometricTemplates, randomUUID(), {
        patient_id: patientId,
        status: 'active',
        key_version: 1,
        transformed_vector: enrolled,
      });
    }
    const redis = new InMemoryRedis();
    const ctx = appFor('pharmacist', [PHARMACY], {
      db: db.asFirestore(),
      redis,
      aiClient: {
        analyzeFace: async () => faceAnalysis(probe),
        checkClinicalInteractions: async () => {
          throw new Error('unused');
        },
        triageAssistant: async () => {
          throw new Error('unused');
        },
      },
    });
    return { ...ctx, redis, rxId, patientId };
  }

  const post = (app: ReturnType<typeof appFor>['app'], over: Record<string, string> = {}) =>
    request(app)
      .post('/v1/pharmacy/face-verifications')
      .set('Authorization', 'Bearer t')
      .field('rx_number', over.rx_number ?? 'RX-2026-000123')
      .field('pharmacy_id', over.pharmacy_id ?? PHARMACY)
      .attach('frames', Buffer.from([0xff, 0xd8, 0xff, 0x00, 1, 2, 3, 4]), 'f1.jpg');

  it('issues a redeemable rx:face record when the face matches', async () => {
    const { app, redis, rxId, patientId, uid } = setup([1, 0, 0], [1, 0, 0]);
    const res = await post(app);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ result: 'match', valid_for_seconds: 300 });
    expect(res.body.score).toBeUndefined();
    const stored = JSON.parse((await redis.get(`rx:face:${res.body.face_verification_id}`)) ?? 'null');
    expect(stored).toMatchObject({ result: 'match', rxId, patientId, pharmacistId: uid });
  });

  it('returns no_match and stores nothing when the face differs', async () => {
    const { app, redis } = setup([1, 0, 0], [0, 1, 0]);
    const res = await post(app);
    expect(res.status).toBe(200);
    expect(res.body.result).toBe('no_match');
    expect(await redis.get(`rx:face:${res.body.face_verification_id}`)).toBeNull();
  });

  it('409 BIO_CONSENT_REQUIRED when the patient has no template (use SMS)', async () => {
    const { app } = setup([1, 0, 0], null);
    const res = await post(app);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('BIO_CONSENT_REQUIRED');
  });

  it('404 RX_NOT_FOUND for an unknown prescription number', async () => {
    const { app } = setup([1, 0, 0], [1, 0, 0]);
    const res = await post(app, { rx_number: 'RX-2026-999999' });
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('RX_NOT_FOUND');
  });

  it('403 when the pharmacist is not a member of pharmacy_id', async () => {
    const { app } = setup([1, 0, 0], [1, 0, 0]);
    const res = await post(app, { pharmacy_id: CLINIC });
    expect(res.status).toBe(403);
    expect(res.body.detail).toBe('facility_membership_required');
  });

  it('422 when no frames are uploaded', async () => {
    const { app } = setup([1, 0, 0], [1, 0, 0]);
    const res = await request(app)
      .post('/v1/pharmacy/face-verifications')
      .set('Authorization', 'Bearer t')
      .field('rx_number', 'RX-2026-000123')
      .field('pharmacy_id', PHARMACY);
    expect(res.status).toBe(422);
  });
});
