// @vitest-environment node
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, UnsecuredJWT } from 'jose';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkIdToken } from '@/lib/firebase/verify-id-token';
import pkg from '../../package.json';

const project = 'demo-project';
const issuer = `https://securetoken.google.com/${project}`;
let keys: ReturnType<typeof createLocalJWKSet>;
let sign: (over?: { iss?: string; aud?: string; exp?: string }) => Promise<string>;
let forge: () => Promise<string>;

beforeAll(async () => {
  const google = await generateKeyPair('RS256');
  const attacker = await generateKeyPair('RS256');
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(google.publicKey)), kid: 'k1', alg: 'RS256' }] });
  const make = (key: typeof google.privateKey, over: { iss?: string; aud?: string; exp?: string } = {}) =>
    new SignJWT({}).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject('user-1').setIssuedAt()
      .setIssuer(over.iss ?? issuer).setAudience(over.aud ?? project).setExpirationTime(over.exp ?? '1h').sign(key);
  sign = (over) => make(google.privateKey, over);
  forge = () => make(attacker.privateKey);
});

beforeEach(() => {
  vi.stubEnv('FIREBASE_PROJECT_ID', project);
  vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', '');
});
afterEach(() => vi.unstubAllEnvs());

const unsigned = () =>
  new UnsecuredJWT({}).setSubject('user-1').setIssuer(issuer).setAudience(project).setIssuedAt().setExpirationTime('1h').encode();

describe('Firebase ID token check in the web server', () => {
  it('accepts a token Google signed for this project', async () => {
    expect(await checkIdToken(await sign(), keys as never)).toBe('valid');
  });

  it('refuses forged, expired, foreign and malformed tokens', async () => {
    expect(await checkIdToken(await forge(), keys as never)).toBe('invalid');
    expect(await checkIdToken(await sign({ exp: '-1h' }), keys as never)).toBe('invalid');
    expect(await checkIdToken(await sign({ aud: 'other-project' }), keys as never)).toBe('invalid');
    expect(await checkIdToken(await sign({ iss: 'https://evil.test' }), keys as never)).toBe('invalid');
    expect(await checkIdToken('not-a-token', keys as never)).toBe('invalid');
  });

  it('takes unsigned tokens only from a local emulator', async () => {
    expect(await checkIdToken(unsigned(), keys as never)).toBe('invalid');
    vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:9099');
    expect(await checkIdToken(unsigned(), keys as never)).toBe('valid');
    vi.stubEnv('VERCEL', '1');
    expect(await checkIdToken(unsigned(), keys as never)).toBe('invalid');
  });

  it('says so when Google cannot be reached or no project is set', async () => {
    const offline = () => Promise.reject(new TypeError('fetch failed'));
    expect(await checkIdToken(await sign(), offline as never)).toBe('unavailable');
    vi.stubEnv('FIREBASE_PROJECT_ID', '');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', '');
    expect(await checkIdToken(await sign(), keys as never)).toBe('unavailable');
  });

  it('keeps the Admin SDK out of the web server (it crashed on Vercel)', () => {
    expect(Object.keys(pkg.dependencies)).not.toContain('firebase-admin');
  });
});
