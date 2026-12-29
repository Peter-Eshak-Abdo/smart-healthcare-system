import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getFirebaseServerAuth } from '@/lib/firebase/admin';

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

  const auth = getFirebaseServerAuth();
  if (!auth) {
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: 'Server auth verification unavailable' }, { status: 503 });
    }
  } else {
    try {
      await auth.verifyIdToken(body.data.idToken, true);
    } catch {
      return NextResponse.json({ error: 'Invalid Firebase ID token' }, { status: 401 });
    }
  }

  const store = await cookies();
  store.set('sh_id_token', body.data.idToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 3600,
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  if (isCrossSite(request)) return crossSiteResponse();
  const store = await cookies();
  store.delete('sh_id_token');
  return NextResponse.json({ ok: true });
}
