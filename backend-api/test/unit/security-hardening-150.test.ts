import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import {
  AdminFacilityPatchSchema,
  AlertOverrideInputSchema,
  ReportForgedRxRequestSchema,
  isMeaningfulJustification,
} from '@smarthealth/contracts';
import { detectChronicAnomalies, detectPrescriptionFraud } from '../../src/ai/local-first.js';
import { scrubPii } from '../../src/ai/pii.js';
import { assertVisionImage, MAX_VISION_BYTES } from '../../src/ai/vision/vision-engines.js';
import { analyzeFaceBiometric } from '../../src/ai/biometrics/face-engine.js';
import { InMemoryRedis } from '../../src/integrations/redis.js';
import { idempotencyMiddleware } from '../../src/middleware/idempotency.js';
import { escapeCsvCell, toCsvRow } from '../../src/shared/csv.js';

describe('150-point security & edge-case hardening (backend)', () => {
  it('EC-20: rejects lazy or repetitive override justifications', () => {
    expect(isMeaningfulJustification('aaaaaaaaaaaaaaa')).toBe(false);
    expect(isMeaningfulJustification('ok ok ok ok ok ok')).toBe(false);
    expect(isMeaningfulJustification('short text')).toBe(false);
    expect(isMeaningfulJustification('Patient tolerated amoxicillin safely in prior supervised course')).toBe(true);
    expect(isMeaningfulJustification('المريض سبق وتحمل الدواء بأمان تحت إشراف طبي')).toBe(true);

    expect(
      AlertOverrideInputSchema.safeParse({
        alert_key: 'drug_allergy:PEN',
        reason_code: 'allergy_disputed',
        justification: 'aaaaaaaaaaaaaaaaaaaa',
      }).success,
    ).toBe(false);
  });

  it('SEC-35: rejects unknown mass-assignment properties on hardened schemas', () => {
    expect(
      AdminFacilityPatchSchema.safeParse({ name: 'Cairo Clinic', role: 'admin' }).success,
    ).toBe(false);
    expect(
      ReportForgedRxRequestSchema.safeParse({
        rx_number: 'RX-2026-000101',
        reason: 'Signature failed verification',
        failure_type: 'signature_invalid',
        isAdmin: true,
      }).success,
    ).toBe(false);
  });

  it('SEC-20: neutralizes CSV formula injection payloads', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(escapeCsvCell('-2+3')).toBe("'-2+3");
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(toCsvRow([1, 'RX_ISSUED', '=HYPERLINK("https://evil.example")'])).toBe(
      '1,RX_ISSUED,"\'=HYPERLINK(""https://evil.example"")"',
    );
  });

  it('SEC-39: idempotency middleware rejects concurrent duplicate NX race', async () => {
    const redis = new InMemoryRedis();
    const mw = idempotencyMiddleware(redis, { required: true });
    const key = '11111111-1111-4111-8111-111111111111';

    const makeReq = () =>
      ({
        header: (name: string) => (name.toLowerCase() === 'idempotency-key' ? key : undefined),
        method: 'POST',
        baseUrl: '/v1',
        path: '/prescriptions',
        route: { path: '/prescriptions' },
        body: { a: 1 },
      }) as unknown as Request;

    const makeRes = () =>
      ({
        locals: { auth: { userId: 'u1' } },
        statusCode: 201,
        setHeader: vi.fn(),
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis(),
      }) as unknown as Response;

    const next1 = vi.fn();
    const next2 = vi.fn();

    await mw(makeReq(), makeRes(), next1);
    await mw(makeReq(), makeRes(), next2);

    expect(next1).toHaveBeenCalledWith();
    const errArg = next2.mock.calls[0]?.[0] as { code?: string; status?: number } | undefined;
    expect(errArg?.code).toBe('IDEMPOTENCY_KEY_CONFLICT');
    expect(errArg?.status).toBe(409);
  });

  it('SEC-46: scrubs national IDs, phones, emails, and known names before external LLM', () => {
    const out = scrubPii(
      'اسمي أحمد علي رقمي القومي 29001011200018 وتليفوني 01001234567 وإيميلي a@b.com',
      ['أحمد علي'],
    );
    expect(out).not.toContain('29001011200018');
    expect(out).not.toContain('01001234567');
    expect(out).not.toContain('a@b.com');
    expect(out).not.toContain('أحمد علي');
  });

  it('SEC-47: rejects oversized and non-image polyglot buffers via magic bytes', () => {
    const fakeSvg = Buffer.from('<svg onload="alert(1)"></svg>', 'utf8');
    expect(() => assertVisionImage('image/svg+xml', fakeSvg)).toThrow();
    expect(() => assertVisionImage('image/jpeg', fakeSvg)).toThrow();

    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    expect(assertVisionImage('image/png', validPng)).toBe('image/png');

    const tooBig = Buffer.alloc(MAX_VISION_BYTES + 1, 0xff);
    expect(() => assertVisionImage('image/jpeg', tooBig)).toThrow();
  });

  it('SEC-37: refuses missing BIOMETRIC_TRANSFORM_SECRET in production', async () => {
    const prev = process.env.APP_ENV;
    process.env.APP_ENV = 'production';
    try {
      await expect(
        analyzeFaceBiometric(
          { BIOMETRIC_TRANSFORM_SECRET: undefined, BIOMETRIC_TRANSFORM_KEY_VERSION: 1 },
          { mode: 'enroll', livenessMode: 'active', frames: [] },
        ),
      ).rejects.toThrow(/BIOMETRIC_TRANSFORM_SECRET/);
    } finally {
      process.env.APP_ENV = prev;
    }
  });

  it('EC-48 & EC-49: detects duplicate controlled Rx fraud & dangerous vitals with 0 tokens', () => {
    const now = new Date('2026-12-01T10:00:00Z').toISOString();
    const later = new Date('2026-12-03T10:00:00Z').toISOString();
    const fraud = detectPrescriptionFraud([
      { id: 'rx1', patient_id: 'p1', doctor_id: 'd1', created_at: now, drug_ids: ['TRAMADOL-50'], signature_valid: true },
      { id: 'rx2', patient_id: 'p1', doctor_id: 'd2', created_at: later, drug_ids: ['TRAMADOL-50'], signature_valid: false },
    ]);
    expect(fraud.some((a) => a.rule === 'tampered_signature')).toBe(true);
    expect(fraud.some((a) => a.rule === 'duplicate_controlled_rx')).toBe(true);
    expect(fraud.every((a) => a.tokens_used === 0)).toBe(true);

    const vitals = detectChronicAnomalies([
      { type: 'blood_pressure', systolic: 190, diastolic: 120, recorded_at: now },
    ]);
    expect(vitals.length).toBeGreaterThan(0);
    expect(vitals.every((v) => v.tokens_used === 0)).toBe(true);
  });
});
