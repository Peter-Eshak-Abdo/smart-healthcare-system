'use client';

import { Beat } from '@/components/skeletons/HoloSkeleton';
import {
  getMultiFactorResolver,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  type MultiFactorError,
  type User,
} from 'firebase/auth';
import { IdCard, LockKeyhole, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AppRole } from '@smarthealth/contracts';
import { DemoAccounts } from '@/components/auth/DemoAccounts';
import { MedicalScene } from '@/components/auth/MedicalScene';
import { RoleSelector } from '@/components/auth/RoleSelector';
import { LogoMark } from '@/components/brand/Logo';
import { PasswordField } from '@/components/common/PasswordField';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { InstallBanner } from '@/components/pwa/InstallApp';
import { AuthFlowError, localePrefix } from '@/lib/auth/portal';
import { isAppRole, portalPath, roleOfPath } from '@/lib/auth/roles';
import { completeSignIn } from '@/lib/auth/session-client';
import { isRefusedByFirebase, sessionEndedError } from '@/lib/auth/session-ended';
import { WidgetBoundary } from '@/components/common/WidgetBoundary';
import {
  getFirebaseBrowserAuth,
  isFirebaseConfigured,
  setPendingMfaResolver,
} from '@/lib/firebase/client';

const readParam = (name: string): string | null =>
  typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(name);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function LoginPage() {
  const locale = useLocale() as 'ar' | 'en';
  const prefix = localePrefix(locale);
  const router = useRouter();
  const tApp = useTranslations('app');
  const tAuth = useTranslations('auth');
  const tLegal = useTranslations('legal');
  const tCard = useTranslations('card');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resuming, setResuming] = useState(true);
  const [error, setError] = useState<unknown>(
    isFirebaseConfigured() ? null : new AuthFlowError('FIREBASE_NOT_CONFIGURED'),
  );
  const resumedOnce = useRef(false);
  const [role, setRole] = useState<AppRole>('patient');
  const [touched, setTouched] = useState({ email: false, password: false });
  const emailError = touched.email && email !== '' && !EMAIL.test(email.trim()) ? tAuth('emailInvalid') : null;
  const passwordError = touched.password && password !== '' && password.length < 8 ? tAuth('passwordShort') : null;

  // A portal card on the start page says which role; an address that needed sign-in says it through `next`.
  useEffect(() => {
    const wanted = readParam('role');
    const found = isAppRole(wanted) ? wanted : roleOfPath(readParam('next'));
    if (found) setRole(found);
  }, []);

  /** The page somebody came for, when it belongs to the chosen role. Otherwise the front page of that role. */
  const readNext = () => {
    const next = readParam('next');
    return roleOfPath(next) === role || (next && !roleOfPath(next)) ? next : portalPath(role, locale);
  };

  const finish = async (user: User) => {
    const { destination } = await completeSignIn(user, locale, readNext());
    router.replace(destination as never);
    router.refresh(); // pages kept from before sign-in would still send this person away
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
        // Nobody is signed in here any more: the start page must stop sending this browser to sign-in.
        else {
          if (readParam('reason') === 'session') setError(sessionEndedError());
          await fetch('/api/auth/session', { method: 'DELETE' });
        }
      })
      .catch((err: unknown) => setError(isRefusedByFirebase(err) ? sessionEndedError() : err))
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
      const next = readNext();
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

  const inputClass =
    'w-full min-h-12 sh-field sh-field-focus px-4 text-sm text-foreground placeholder:text-muted-foreground';

  // Presentation below follows Stitch screens 02a/02b (split layout: form + holographic showcase).
  return (
    <main className="sh-lattice sh-portal-glow grid min-h-screen grid-cols-1 bg-background pb-20 lg:grid-cols-2 lg:pb-0">
      <div className="mx-auto flex w-full max-w-lg flex-col justify-center gap-6 px-6 py-12 md:px-8">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <LogoMark variant="dark" size={42} />
            <div>
              <p className="font-display text-lg font-semibold text-foreground">{tApp('name')}</p>
              <p className="text-xs font-semibold text-brand-cyan">{tAuth('loginPortalName')}</p>
            </div>
          </div>
          <span
            role="status"
            className="inline-flex items-center gap-1 rounded-full bg-success-surface px-3 py-1 text-xs font-semibold text-success"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {tAuth('loginBadge')}
          </span>
        </header>

        <div className="space-y-2">
          <h1 className="font-display text-3xl font-bold leading-tight text-foreground">
            {tAuth('loginTitle')}
          </h1>
          <p className="text-sm text-muted-foreground">{tAuth('loginSubtitle')}</p>
        </div>

        {error !== null && (
          <div data-testid="login-error">
            <ProblemAlert error={error} />
          </div>
        )}

        <div className="lg:hidden"><WidgetBoundary fallback={null}><MedicalScene role={role} compact /></WidgetBoundary></div>
        <RoleSelector role={role} onPick={setRole} />

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="text-sm font-semibold text-foreground">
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
              onBlur={() => setTouched((v) => ({ ...v, email: true }))}
              aria-invalid={emailError !== null}
              aria-describedby={emailError ? 'login-email-note' : undefined}
              className={`${inputClass} font-mono`}
              dir="ltr"
            />
            {emailError ? <p id="login-email-note" role="alert" className="text-xs font-semibold text-destructive">{emailError}</p> : null}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-password" className="text-sm font-semibold text-foreground">
              {tAuth('password')}
            </label>
            <PasswordField
              id="login-password"
              name="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={() => setTouched((v) => ({ ...v, password: true }))}
              error={passwordError}
            />
            <p className="text-end">
              <Link
                href={`${prefix}/forgot-password${email.includes('@') ? `?email=${encodeURIComponent(email.trim())}` : ''}` as never}
                className="inline-block py-1 text-sm font-semibold text-brand-cyan hover:underline"
              >
                {tAuth('forgotPassword')}
              </Link>
            </p>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="flex min-h-13 w-full items-center justify-center gap-2 rounded-md bg-primary px-6 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy ? (
              <Beat className="h-5 w-5" />
            ) : (
              <LockKeyhole className="h-5 w-5" aria-hidden="true" />
            )}
            <span>{tAuth('signIn')}</span>
          </button>
        </form>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleGoogleSignIn()}
          className="flex min-h-13 w-full items-center justify-center gap-2 rounded-md border border-brand-cyan/60 bg-muted px-6 text-sm font-semibold text-foreground transition-colors hover:bg-secondary disabled:opacity-50"
        >
          <span>{tAuth('signInWithGoogle')}</span>
        </button>

        <DemoAccounts
          onUse={(r, demoEmail, demoPassword) => {
            setRole(r);
            setEmail(demoEmail);
            setPassword(demoPassword);
          }}
        />
        <a href={`${prefix}/emergency-card`} data-testid="login-card" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-destructive/50 bg-danger-surface px-4 py-2 text-sm font-bold text-destructive">
          <IdCard className="h-5 w-5" aria-hidden="true" />
          {tCard('title')}
        </a>
        <InstallBanner />

        <p className="text-center text-sm text-muted-foreground">
          {tAuth('noAccount')}{' '}
          <Link
            href={`${prefix}/register` as never}
            className="font-bold text-brand-cyan hover:underline"
          >
            {tAuth('createAccount')}
          </Link>
        </p>
        <p className="text-center text-xs text-muted-foreground">
          <Link href={`${prefix}/terms` as never} className="hover:text-foreground hover:underline">
            {tLegal('readTerms')}
          </Link>
          <span aria-hidden="true"> · </span>
          <Link href={`${prefix}/privacy` as never} className="hover:text-foreground hover:underline">
            {tLegal('readPrivacy')}
          </Link>
        </p>
      </div>

      <aside className="hidden flex-col items-center justify-center gap-6 border-s border-border bg-card/60 p-12 backdrop-blur lg:flex">
        <WidgetBoundary fallback={null}><MedicalScene role={role} /></WidgetBoundary>
        <div className="sh-holo flex w-full max-w-md flex-col gap-5 rounded-3xl p-8 shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-brand-cyan">{tAuth('loginShowcaseKicker')}</span>
            <span
              dir="ltr"
              className="clinical-num rounded-md bg-danger-surface px-3 py-1 font-mono text-sm font-semibold text-destructive"
            >
              O+
            </span>
          </div>
          <h2 className="font-display text-2xl font-bold text-foreground">{tAuth('loginShowcaseTitle')}</h2>
          <p className="text-sm text-muted-foreground">{tAuth('loginShowcaseBody')}</p>
          <div className="flex items-center gap-3 border-t border-border pt-4 text-success">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <span className="text-xs font-semibold">{tAuth('loginShowcaseTrust')}</span>
          </div>
        </div>
      </aside>
    </main>
  );
}
