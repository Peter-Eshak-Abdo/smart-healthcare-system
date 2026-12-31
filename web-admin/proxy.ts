import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';

const intlMiddleware = createMiddleware(routing);

/** First path segment (after the optional locale) of every portal that needs a session. */
const PROTECTED_SEGMENTS = new Set(['patient', 'doctor', 'pharmacy', 'er', 'admin', 'print']);

function portalSegment(pathname: string): { locale: 'ar' | 'en'; segment: string | undefined } {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] === 'ar' || parts[0] === 'en') {
    return { locale: parts[0], segment: parts[1] };
  }
  return { locale: 'ar', segment: parts[0] };
}

export default function proxy(request: NextRequest) {
  // Optimistic cookie check only — authoritative checks run in requireRole() and in backend-api.
  const { pathname, search } = request.nextUrl;
  const { locale, segment } = portalSegment(pathname);
  if (segment && PROTECTED_SEGMENTS.has(segment)) {
    const hasSessionCookie = Boolean(request.cookies.get('sh_id_token')?.value);
    if (!hasSessionCookie && process.env.NEXT_PUBLIC_ALLOW_DEMO_SHELL !== 'true') {
      const loginUrl = new URL(locale === 'en' ? '/en/login' : '/login', request.url);
      loginUrl.searchParams.set('next', `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
  }

  return intlMiddleware(request);
}

export const config = {
  // `v1` is the API, forwarded by the rewrite in next.config.ts; it has no locale.
  matcher: ['/((?!api|v1/|_next|_vercel|.*\\..*).*)'],
};
