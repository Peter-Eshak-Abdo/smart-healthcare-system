import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ROLE_COOKIE, roleInToken, SESSION_COOKIE } from '@/lib/auth/roles';
import { checkIdToken } from '@/lib/firebase/verify-id-token';

const SessionBodySchema = z.object({
  idToken: z.string().min(20),
});

/** Another site must not be able to sign this browser into an account of its choice, or out of one. */
function isCrossSite(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site) return site !== 'same-origin';
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host !== request.headers.get('host');
  } catch {
    return true;
  }
}

const crossSiteResponse = () => NextResponse.json({ error: 'Cross-site request refused' }, { status: 403 });

export async function POST(request: Request) {
  if (isCrossSite(request)) return crossSiteResponse();
  const body = SessionBodySchema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) {
    return NextResponse.json({ error: 'Invalid token payload' }, { status: 400 });
  }

  const verdict = await checkIdToken(body.data.idToken);
  if (verdict === 'unavailable') {
    return NextResponse.json({ error: 'Server auth verification unavailable' }, { status: 503 });
  }
  if (verdict === 'invalid') {
    return NextResponse.json({ error: 'Invalid Firebase ID token' }, { status: 401 });
  }

  const store = await cookies();
  const options = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  } as const;
  store.set(SESSION_COOKIE, body.data.idToken, { ...options, maxAge: 3600 });
  const role = roleInToken(body.data.idToken);
  if (role) store.set(ROLE_COOKIE, role, { ...options, maxAge: 30 * 24 * 3600 });

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  if (isCrossSite(request)) return crossSiteResponse();
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(ROLE_COOKIE);
  return NextResponse.json({ ok: true });
}
