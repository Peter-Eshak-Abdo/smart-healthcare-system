import { createPageResponseSchema } from '@smarthealth/contracts';
import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { buildApp } from '../../src/app.js';
import { createAppDeps } from '../../src/app-deps.js';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { InMemoryRedis } from '../../src/integrations/redis.js';
import type { AuthContextRecord } from '../../src/security/auth-context.js';
import { MAX_PAGE_WINDOW, pageMeta, readPageParams, toPage, windowSize } from '../../src/shared/page-window.js';
import { encodeCursor } from '../../src/shared/pagination.js';
import { createTestEnv } from '../helpers/keys.js';

const key = randomBytes(32);

describe('#23 contract-shaped pagination ({data, page})', () => {
  const rows = Array.from({ length: 45 }, (_, i) => i);

  it('first page: limit rows, has_more and a next cursor', () => {
    const p = readPageParams({ limit: '20' }, key);
    expect(windowSize(p)).toBe(21);
    const page = toPage(rows, p);
    expect(page.data).toEqual(rows.slice(0, 20));
    expect(page.page.has_more).toBe(true);
    expect(page.page.next_cursor).toEqual(expect.any(String));
  });

  it('follows the cursor to the end, then has_more=false and next_cursor=null', () => {
    const seen: number[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 5; i += 1) {
      const p = readPageParams({ limit: '20', cursor }, key);
      const page = toPage(rows, p);
      seen.push(...page.data);
      if (!page.page.has_more) {
        expect(page.page.next_cursor).toBeNull();
        break;
      }
      cursor = page.page.next_cursor!;
    }
    expect(seen).toEqual(rows);
  });

  it('exact multiple of limit does not report a phantom extra page', () => {
    const p = readPageParams({ limit: '5' }, key);
    expect(pageMeta(5, p)).toEqual({ next_cursor: null, has_more: false });
    expect(pageMeta(6, p).has_more).toBe(true);
  });

  it('keeps the legacy default page size for endpoints that never took a limit', () => {
    expect(readPageParams({}, key, 50).limit).toBe(50);
    expect(readPageParams({}, key).limit).toBe(20);
  });

  it('rejects forged, foreign and out-of-range cursors and bad limits', () => {
    const forged = encodeCursor({ t: '5', id: 'offset' }, randomBytes(32)); // signed with another key
    expect(() => readPageParams({ cursor: forged }, key)).toThrow(/invalid_cursor/);
    expect(() => readPageParams({ cursor: 'garbage' }, key)).toThrow(/invalid_cursor/);
    expect(() => readPageParams({ cursor: encodeCursor({ t: '5', id: 'other' }, key) }, key)).toThrow(/invalid_cursor/);
    expect(() => readPageParams({ cursor: encodeCursor({ t: '-3', id: 'offset' }, key) }, key)).toThrow(/invalid_cursor/);
    expect(() => readPageParams({ cursor: encodeCursor({ t: String(MAX_PAGE_WINDOW), id: 'offset' }, key) }, key)).toThrow(
      /cursor_out_of_range/,
    );
    expect(() => readPageParams({ limit: '0' }, key)).toThrow(/invalid_limit/);
    expect(() => readPageParams({ limit: '101' }, key)).toThrow(/invalid_limit/);
  });

  it('GET /v1/pharmacy/dispensations returns the contract shape and pages correctly', async () => {
    const env = createTestEnv();
    const uid = randomUUID();
    const { FakeDb } = await import('../helpers/fake-db.js');
    const db = new FakeDb();
    for (let i = 0; i < 25; i += 1) {
      db.seed(COLLECTIONS.dispensations, `d${i}`, {
        pharmacist_id: uid,
        prescription_id: `rx${i}`,
        rx_number: `RX-2026-${String(i).padStart(6, '0')}`,
        dispensed_at: `2026-11-${String(i + 1).padStart(2, '0')}T10:00:00Z`,
        pharmacy_id: 'fac-1',
        items: [],
      });
    }
    const ctx: AuthContextRecord = {
      userId: uid,
      role: 'pharmacist',
      status: 'active',
      sessionEpoch: 0,
      fullName: 'P',
      preferredLocale: 'ar',
      practitionerType: 'pharmacist',
      licenseNumber: 'EG-1',
      licenseStatus: 'verified',
      licenseExpiresAt: '2099-01-01T00:00:00Z',
      licenceValid: true,
      specialtyCode: null,
      facilityIds: ['fac-1'],
    };
    const deps = createAppDeps(env, {
      db: db.asFirestore(),
      redis: new InMemoryRedis(),
      verifyJwt: async () => ({
        sub: uid,
        exp: Math.floor(Date.now() / 1000) + 600,
        iat: Math.floor(Date.now() / 1000),
        aal: 'aal1',
        app_role: 'pharmacist',
        account_status: 'active',
        session_epoch: 0,
      }),
      authContext: { load: async () => ctx, invalidate: async () => undefined },
    });
    const app = buildApp(env, { deps });
    const schema = createPageResponseSchema(z.object({ dispensation_id: z.string() }).passthrough());

    const first = await request(app).get('/v1/pharmacy/dispensations?limit=10').set('Authorization', 'Bearer t');
    expect(first.status).toBe(200);
    expect(schema.parse(first.body).data).toHaveLength(10);
    expect(first.body.next_cursor).toBeUndefined();
    expect(first.body.page.has_more).toBe(true);

    const second = await request(app)
      .get(`/v1/pharmacy/dispensations?limit=10&cursor=${encodeURIComponent(first.body.page.next_cursor)}`)
      .set('Authorization', 'Bearer t');
    expect(second.body.data).toHaveLength(10);
    expect(second.body.data[0].dispensation_id).not.toBe(first.body.data[0].dispensation_id);

    const last = await request(app)
      .get(`/v1/pharmacy/dispensations?limit=10&cursor=${encodeURIComponent(second.body.page.next_cursor)}`)
      .set('Authorization', 'Bearer t');
    expect(last.body.data).toHaveLength(5);
    expect(last.body.page).toEqual({ next_cursor: null, has_more: false });

    const bad = await request(app).get('/v1/pharmacy/dispensations?cursor=tampered.value').set('Authorization', 'Bearer t');
    expect(bad.status).toBe(422);
    expect(bad.body.detail).toBe('invalid_cursor');
  });
});
