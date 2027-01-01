import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { isAppRole, portalPath, ROLE_COOKIE, roleInToken, roleOfPath, SESSION_COOKIE } from './lib/auth/roles';

const intlMiddleware = createMiddleware(routing);

/** First path segment (after the optional locale) of every portal that needs a session. */
const PROTECTED_SEGMENTS = new Set(['patient', 'doctor', 'desk', 'pharmacy', 'er', 'admin', 'print']);

function portalSegment(pathname: string): { locale: 'ar' | 'en'; segment: string | undefined } {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] === 'ar' || parts[0] === 'en') {
    return { locale: parts[0], segment: parts[1] };
  }
  return { locale: 'ar', segment: parts[0] };
}

const loginPath = (locale: 'ar' | 'en') => (locale === 'en' ? '/en/login' : '/login');

function redirectTo(request: NextRequest, path: string, query: Record<string, string> = {}): NextResponse {
  const url = new URL(path, request.url);
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  return NextResponse.redirect(url);
}

export default function proxy(request: NextRequest) {
  // Optimistic cookie check only — authoritative checks run in requireRole() and in backend-api.
  const { pathname, search } = request.nextUrl;
  const { locale, segment } = portalSegment(pathname);
  // A signed-in person has no use for the start page: send them to their own portal. When only the role is
  // remembered (the hourly token has run out), the sign-in page picks the session up again by itself.
  if (!segment) {
    const role = roleInToken(request.cookies.get(SESSION_COOKIE)?.value);
    if (role) return redirectTo(request, portalPath(role, locale));
    const remembered = request.cookies.get(ROLE_COOKIE)?.value;
    if (isAppRole(remembered)) return redirectTo(request, loginPath(locale), { role: remembered, next: portalPath(remembered, locale) });
  }

  if (segment && PROTECTED_SEGMENTS.has(segment)) {
    const hasSessionCookie = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
    if (!hasSessionCookie && process.env.NEXT_PUBLIC_ALLOW_DEMO_SHELL !== 'true') {
      const role = roleOfPath(pathname);
      return redirectTo(request, loginPath(locale), { ...(role ? { role } : {}), next: `${pathname}${search}` });
    }
  }

  return intlMiddleware(request);
}

export const config = {
  // `v1` is the API, forwarded by the rewrite in next.config.ts; it has no locale.
  // The code on a receipt contains a dot, which the first line takes for a file.
  matcher: ['/((?!api|v1/|_next|_vercel|.*\\..*).*)', '/receipt/:path*', '/en/receipt/:path*'],
};
