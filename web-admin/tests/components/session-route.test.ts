import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DELETE, POST } from '@/app/api/auth/session/route';

const store = { set: vi.fn(), delete: vi.fn() };
vi.mock('next/headers', () => ({ cookies: async () => store }));
vi.mock('@/lib/firebase/verify-id-token', () => ({
  checkIdToken: async (token: string) =>
    token.startsWith('good') ? 'valid' : token.startsWith('offline') ? 'unavailable' : 'invalid',
}));

const call = (headers: Record<string, string>, idToken = 'good-token-0123456789-0123456789') =>
  POST(
    new Request('http://app.test/api/auth/session', {
      method: 'POST',
      headers: { host: 'app.test', ...headers },
      body: JSON.stringify({ idToken }),
    }),
  );

beforeEach(() => {
  store.set.mockReset();
  store.delete.mockReset();
});

describe('web session cookie', () => {
  it('is set for a verified token from the same site, and scripts cannot read it', async () => {
    expect((await call({ 'sec-fetch-site': 'same-origin' })).status).toBe(200);
    expect(store.set).toHaveBeenCalledWith('sh_id_token', expect.any(String), expect.objectContaining({ httpOnly: true, sameSite: 'lax' }));
  });

  it.each([
    [{ 'sec-fetch-site': 'cross-site' }],
    [{ 'sec-fetch-site': 'same-site' }],
    [{ origin: 'https://evil.test' }],
    [{ origin: 'null' }],
  ])('refuses another site %j', async (headers: Record<string, string>) => {
    expect((await call(headers)).status).toBe(403);
    expect(store.set).not.toHaveBeenCalled();
  });

  it('refuses a token Firebase does not accept', async () => {
    expect((await call({ origin: 'http://app.test' }, 'forged-token-0123456789-0123456789')).status).toBe(401);
    expect(store.set).not.toHaveBeenCalled();
  });

  it('does not blame the user when Google cannot be reached', async () => {
    expect((await call({ origin: 'http://app.test' }, 'offline-token-0123456789-0123456789')).status).toBe(503);
    expect(store.set).not.toHaveBeenCalled();
  });

  it('does not let another site sign the user out', async () => {
    const res = await DELETE(new Request('http://app.test/api/auth/session', { method: 'DELETE', headers: { origin: 'https://evil.test' } }));
    expect(res.status).toBe(403);
    expect(store.delete).not.toHaveBeenCalled();
  });
});
