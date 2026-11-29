import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { createTestEnv } from './helpers/keys.js';

const PREFLIGHT = {
  'Access-Control-Request-Method': 'GET',
  'Access-Control-Request-Headers': 'authorization,x-client',
};

describe('CORS', () => {
  const app = buildApp(
    createTestEnv({
      APP_ENV: 'production',
      WEB_ORIGIN: 'https://portal.example.com',
      FIREBASE_PROJECT_ID: 'demo-proj',
    }),
  );

  it('allows the configured web origin', async () => {
    const res = await request(app)
      .options('/v1/me')
      .set('Origin', 'https://portal.example.com')
      .set(PREFLIGHT);
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('https://portal.example.com');
  });

  it.each(['https://demo-proj.web.app', 'https://demo-proj.firebaseapp.com'])(
    'always allows the project Firebase Hosting origin %s (Flutter Web)',
    async (origin) => {
      const res = await request(app).options('/v1/me').set('Origin', origin).set(PREFLIGHT);
      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe(origin);
    },
  );

  it('ends a foreign preflight with 204 and no CORS headers (never 401 from auth)', async () => {
    const res = await request(app)
      .options('/v1/me')
      .set('Origin', 'https://evil.example.net')
      .set(PREFLIGHT);
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('does not allow localhost outside local/test', async () => {
    const res = await request(app)
      .options('/v1/me')
      .set('Origin', 'http://localhost:3000')
      .set(PREFLIGHT);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
