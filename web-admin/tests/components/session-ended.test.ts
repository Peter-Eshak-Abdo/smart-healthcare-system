import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api/client';
import { ApiRequestError } from '@/lib/api/errors';
import { leaveForSignIn, setLeaving } from '@/lib/auth/session-ended';

const token = vi.hoisted(() => ({ get: async (): Promise<string | undefined> => 'token' }));
vi.mock('@/lib/firebase/client', () => ({ getFirebaseIdToken: () => token.get() }));

const at = (path: string) => window.history.replaceState(null, '', path);

describe('a sign-in that ended somewhere else', () => {
  const fetchMock = vi.fn(async () => Response.json({ ok: true }));
  beforeEach(() => {
    sessionStorage.clear();
    setLeaving(false);
    fetchMock.mockClear();
    fetchMock.mockImplementation(async () => Response.json({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    token.get = async () => 'token';
  });

  it('sends nothing without a token inside a portal', async () => {
    at('/patient/profile');
    setLeaving(true); // jsdom cannot navigate
    token.get = async () => undefined;
    await expect(apiFetch('/v1/list')).rejects.toMatchObject({ status: 401, code: 'AUTH_SESSION_REVOKED' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('treats a refusal of Firebase the same way, and does not repeat it', async () => {
    at('/doctor');
    setLeaving(true);
    const ask = vi.fn(async () => Promise.reject(Object.assign(new Error('x'), { code: 'auth/user-token-expired' })));
    token.get = ask;
    await expect(apiFetch('/v1/list')).rejects.toBeInstanceOf(ApiRequestError);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lets guests use public pages', async () => {
    at('/verify-rx/abc');
    token.get = async () => undefined;
    await expect(apiFetch('/v1/public/prescriptions/abc')).resolves.toEqual({ ok: true });
  });

  it('leads to sign-in once, with the way back', () => {
    at('/en/doctor/patients?query=a');
    const go = vi.fn();
    leaveForSignIn(go);
    leaveForSignIn(go);
    expect(go).toHaveBeenCalledTimes(1);
    const to = new URL(go.mock.calls[0]![0] as string, 'https://x.test');
    expect(to.pathname).toBe('/en/login');
    expect(to.searchParams.get('next')).toBe('/en/doctor/patients?query=a');
    expect(to.searchParams.get('reason')).toBe('session');
  });

  it('never goes back and forth, and stays out of the way of signing out', () => {
    at('/patient');
    const go = vi.fn();
    leaveForSignIn(go);
    setLeaving(false); // signed in again, and refused again at once
    leaveForSignIn(go);
    expect(go).toHaveBeenCalledTimes(1);
    sessionStorage.clear();
    setLeaving(true);
    leaveForSignIn(go);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('keeps other 401 answers on the page', async () => {
    at('/pharmacy');
    fetchMock.mockImplementation(async () => Response.json({ code: 'PICKUP_TOKEN_INVALID' }, { status: 401 }));
    await expect(apiFetch('/v1/list')).rejects.toMatchObject({ code: 'PICKUP_TOKEN_INVALID' });
    expect(sessionStorage.getItem('sh-session-ended')).toBeNull();
  });
});
