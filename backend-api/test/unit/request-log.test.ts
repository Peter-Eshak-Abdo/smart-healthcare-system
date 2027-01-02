import express from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { addressForLog, httpLoggerMiddleware } from '../../src/middleware/security-headers.js';
import { REDACT_PATHS } from '../../src/shared/logger.js';

describe('the log of requests', () => {
  it('names the filters of an address and never what was typed', () => {
    expect(addressForLog('/v1/doctor/patients?query=%D9%85%D9%86%D9%89&limit=20')).toBe('/v1/doctor/patients?query&limit');
    expect(addressForLog('/v1/me')).toBe('/v1/me');
    expect(addressForLog('/v1/public/prescriptions/abc_0011223344')).toBe('/v1/public/prescriptions/:code');
  });

  it('keeps no header, key, name or number of a person', async () => {
    const lines: string[] = [];
    const app = express();
    app.use(httpLoggerMiddleware(pino({ redact: { paths: REDACT_PATHS, censor: '[REDACTED]' } }, { write: (l: string) => void lines.push(l) })));
    app.get('/x', (_req, res) => void res.json({ ok: true }));
    await request(app).get('/x?query=Mona%20Ali&national_id=29605121234567')
      .set('Authorization', 'Bearer secret-token').set('X-Api-Key', 'till-key-1').set('Cookie', 'sh=abc').set('X-Client', 'web/1.5.0');
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toMatch(/Mona|29605121234567|secret-token|till-key-1|sh=abc/);
    expect(JSON.parse(lines[0]!)).toMatchObject({ req: { method: 'GET', url: '/x?query&national_id', client: 'web/1.5.0' }, res: { statusCode: 200 } });
  });
});
