'use client';

import {
  getMultiFactorResolver,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  type MultiFactorError,
  type User,
} from 'firebase/auth';
import { Loader2, LockKeyhole, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { AuthFlowError, localePrefix } from '@/lib/auth/portal';
import { completeSignIn } from '@/lib/auth/session-client';
import {
  getFirebaseBrowserAuth,
  isFirebaseConfigured,
  setPendingMfaResolver,
} from '@/lib/firebase/client';

function readNextParam(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('next');
}

export default function LoginPage() {
  const locale = useLocale() as 'ar' | 'en';
  const prefix = localePrefix(locale);
  const router = useRouter();
  const tApp = useTranslations('app');
  const tAuth = useTranslations('auth');
  const tLegal = useTranslations('legal');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resuming, setResuming] = useState(true);
  const [error, setError] = useState<unknown>(
    isFirebaseConfigured() ? null : new AuthFlowError('FIREBASE_NOT_CONFIGURED'),
  );
  const resumedOnce = useRef(false);

  const finish = async (user: User) => {
    const { destination } = await completeSignIn(user, locale, readNextParam());
    router.replace(destination as never);
  };

  // Already signed in (e.g. the cookie expired but Firebase still holds a session): resume silently.
  useEffect(() => {
    if (resumedOnce.current) return;
    resumedOnce.current = true;
    const auth = getFirebaseBrowserAuth();
    if (!auth) {
      setResuming(false);
      return;
    }
    void auth
      .authStateReady()
      .then(async () => {
        if (auth.currentUser) await finish(auth.currentUser);
      })
      .catch((err: unknown) => setError(err))
      .finally(() => setResuming(false));
  }, []);

  const handleSignInError = (err: unknown) => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    const auth = getFirebaseBrowserAuth();
    if (code === 'auth/multi-factor-auth-required' && auth) {
      setPendingMfaResolver(getMultiFactorResolver(auth, err as MultiFactorError));
      const next = readNextParam();
      router.push(
        `${prefix}/mfa/verify${next ? `?next=${encodeURIComponent(next)}` : ''}` as never,
      );
      return;
    }
    setError(err);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const auth = getFirebaseBrowserAuth();
    if (!auth) {
      setError(new AuthFlowError('FIREBASE_NOT_CONFIGURED'));
      return;
    }
    setSubmitting(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await finish(cred.user);
    } catch (err) {
      handleSignInError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    const auth = getFirebaseBrowserAuth();
    if (!auth) {
      setError(new AuthFlowError('FIREBASE_NOT_CONFIGURED'));
      return;
    }
    setSubmitting(true);
    try {
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      await finish(cred.user);
    } catch (err) {
      handleSignInError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const busy = submitting || resuming;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-md">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-primary">{tApp('name')}</p>
            <h1 className="text-lg font-bold text-foreground">{tAuth('loginTitle')}</h1>
          </div>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{tAuth('loginSubtitle')}</p>

        {error !== null && (
          <div className="mt-4" data-testid="login-error">
            <ProblemAlert error={error} />
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="text-sm font-medium text-foreground">
              {tAuth('email')}
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
              dir="ltr"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-password" className="text-sm font-medium text-foreground">
              {tAuth('password')}
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
              dir="ltr"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-95 disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <LockKeyhole className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{tAuth('signIn')}</span>
          </button>
        </form>

        <div className="mt-4">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogleSignIn()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50"
          >
            <span>{tAuth('signInWithGoogle')}</span>
          </button>
        </div>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {tAuth('noAccount')}{' '}
          <Link
            href={`${prefix}/register` as never}
            className="font-bold text-primary hover:underline"
          >
            {tAuth('createAccount')}
          </Link>
        </p>
        <p className="mt-3 text-center text-xs text-muted-foreground">
          <Link href={`${prefix}/terms` as never} className="hover:text-foreground hover:underline">
            {tLegal('readTerms')}
          </Link>
          <span aria-hidden="true"> · </span>
          <Link href={`${prefix}/privacy` as never} className="hover:text-foreground hover:underline">
            {tLegal('readPrivacy')}
          </Link>
        </p>
      </div>
    </main>
  );
}
