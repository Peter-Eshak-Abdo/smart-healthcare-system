import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { PORTALS, portalLoginHref, portalPath, roleInToken, roleOfPath } from '@/lib/auth/roles';

vi.mock('next-intl/middleware', () => ({ default: () => () => new Response('page') }));
const { default: proxy } = await import('@/proxy');

const token = (claims: object) => `h.${Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + 600, ...claims })).toString('base64url')}.s`;
const open = (path: string, cookies: Record<string, string> = {}) =>
  proxy(new NextRequest(`http://app.test${path}`, { headers: { cookie: Object.entries(cookies).map((c) => c.join('=')).join('; ') } }));
const target = (res: Response) => {
  const at = res.headers.get('location');
  return at ? at.replace('http://app.test', '') : null;
};

describe('the five portal cards', () => {
  for (const locale of ['ar', 'en'] as const) {
    for (const { role } of PORTALS) {
      it(`${role} (${locale}) leads to sign-in with the role chosen and the way back`, () => {
        const url = new URL(portalLoginHref(role, locale), 'http://app.test');
        expect(url.pathname).toBe(locale === 'en' ? '/en/login' : '/login');
        expect(url.searchParams.get('role')).toBe(role);
        expect(url.searchParams.get('next')).toBe(portalPath(role, locale));
      });
      it(`${role} (${locale}): a guest who types the portal address also gets sign-in, never "not authorized"`, () => {
        const at = new URL(target(open(portalPath(role, locale)))!, 'http://app.test');
        expect(at.pathname).toBe(locale === 'en' ? '/en/login' : '/login');
        expect(at.searchParams.get('role')).toBe(role);
      });
      it(`${role} (${locale}): the start page sends a signed-in person home`, () => {
        // The backend writes the claim `role`; `app_role` is the older name.
        expect(target(open(locale === 'en' ? '/en' : '/', { sh_id_token: token({ role }) }))).toBe(portalPath(role, locale));
      });
    }
  }
  it('sends a returning person, whose hourly token ran out, through sign-in', () => {
    expect(target(open('/', { sh_role: 'doctor' }))).toBe('/login?role=doctor&next=%2Fdoctor');
  });
  it('shows the start page to everybody else', () => {
    expect(target(open('/'))).toBeNull();
    expect(target(open('/', { sh_role: 'king' }))).toBeNull();
    expect(target(open('/', { sh_id_token: token({ role: 'doctor', exp: 1 }) }))).toBeNull();
  });
});

it('reads roles from tokens and paths, and nothing else', () => {
  expect(roleInToken(token({ app_role: 'admin' }))).toBe('admin');
  expect(roleInToken(token({ role: 'root' }))).toBeNull();
  expect(roleInToken('rubbish')).toBeNull();
  expect(roleOfPath('/en/pharmacy/history?x=1')).toBe('pharmacist');
  expect(roleOfPath('/login')).toBeNull();
});
