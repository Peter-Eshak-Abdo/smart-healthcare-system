import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { createAppDeps } from '../../src/app-deps.js';
import {
  generateMrn,
  normalizePhone,
  shouldAutoVerifyStaff,
} from '../../src/modules/auth/register.js';
import { createTestEnv } from '../helpers/keys.js';

describe('self-registration helpers', () => {
  it('generates canonical SH- + 8 Crockford base32 MRNs', () => {
    for (let i = 0; i < 50; i += 1) {
      expect(generateMrn()).toMatch(/^SH-[0-9A-HJKMNP-TV-Z]{8}$/);
    }
  });

  it('normalises Egyptian mobile numbers to E.164 and rejects junk', () => {
    expect(normalizePhone('01001234567')).toBe('+201001234567');
    expect(normalizePhone('+20 100 123 4567')).toBe('+201001234567');
    expect(() => normalizePhone('12345')).toThrow();
  });

  it('auto-verifies staff only when the flag is set AND the env is local/test', () => {
    expect(shouldAutoVerifyStaff(createTestEnv({ DEV_AUTO_VERIFY_STAFF: 'true' }))).toBe(true);
    expect(shouldAutoVerifyStaff(createTestEnv({ DEV_AUTO_VERIFY_STAFF: 'false' }))).toBe(false);
    expect(
      shouldAutoVerifyStaff(createTestEnv({ DEV_AUTO_VERIFY_STAFF: 'true', APP_ENV: 'production' })),
    ).toBe(false);
    expect(
      shouldAutoVerifyStaff(createTestEnv({ DEV_AUTO_VERIFY_STAFF: 'true', APP_ENV: 'staging' })),
    ).toBe(false);
  });
});

describe('POST /v1/auth/register validation (no Firebase needed)', () => {
  const env = createTestEnv();
  const app = buildApp(env, { deps: createAppDeps(env) });
  const base = {
    role: 'patient',
    email: 'someone@example.com',
    phone: '01001234567',
    password: 'Patient#2026x',
    confirm_password: 'Patient#2026x',
    full_name: 'مريض',
    national_id: '29901011234567',
    date_of_birth: '1999-01-01',
    sex: 'male',
    accept_terms: true,
  };

  it('rejects admin self-registration (422)', async () => {
    const res = await request(app).post('/v1/auth/register').send({ ...base, role: 'admin' });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('requires a national ID for patients and a licence for staff', async () => {
    const noNid: Record<string, unknown> = { ...base };
    delete noNid.national_id;
    expect((await request(app).post('/v1/auth/register').send(noNid)).status).toBe(422);
    const doctor = await request(app)
      .post('/v1/auth/register')
      .send({ ...noNid, role: 'doctor' });
    expect(doctor.status).toBe(422);
  });

  it('rejects mismatched passwords and missing terms acceptance', async () => {
    expect(
      (await request(app).post('/v1/auth/register').send({ ...base, confirm_password: 'nope12345' }))
        .status,
    ).toBe(422);
    const noTerms: Record<string, unknown> = { ...base };
    delete noTerms.accept_terms;
    expect((await request(app).post('/v1/auth/register').send(noTerms)).status).toBe(422);
  });
});
