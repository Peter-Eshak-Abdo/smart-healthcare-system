'use client';

import { Beat } from '@/components/skeletons/HoloSkeleton';
import { FirebaseError } from 'firebase/app';
import { sendPasswordResetEmail } from 'firebase/auth';
import { MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type FormEvent } from 'react';
import { MedicalScene } from '@/components/auth/MedicalScene';
import { LogoMark } from '@/components/brand/Logo';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { AuthFlowError, localePrefix } from '@/lib/auth/portal';
import { getFirebaseBrowserAuth } from '@/lib/firebase/client';
import { WidgetBoundary } from '@/components/common/WidgetBoundary';

/** Sends the password-reset link. The answer is the same whether or not the address has an account. */
export default function ForgotPasswordPage() {
  const locale = useLocale() as 'ar' | 'en';
  const prefix = localePrefix(locale);
  const tApp = useTranslations('app');
  const tAuth = useTranslations('auth');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    setEmail(new URLSearchParams(window.location.search).get('email') ?? '');
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const auth = getFirebaseBrowserAuth();
    if (!auth) {
      setError(new AuthFlowError('FIREBASE_NOT_CONFIGURED'));
      return;
    }
    setSending(true);
    try {
      auth.languageCode = locale;
      await sendPasswordResetEmail(auth, email.trim());
      setSent(true);
    } catch (err) {
      if (err instanceof FirebaseError && err.code === 'auth/user-not-found') setSent(true);
      else setError(err);
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="sh-lattice flex min-h-screen flex-col items-center justify-center bg-background p-4 sm:p-6">
      <WidgetBoundary fallback={null}><MedicalScene role="patient" compact /></WidgetBoundary>
      <div className="w-full max-w-md space-y-5 sh-glass rounded-2xl p-6 shadow-md sm:p-8">
        <div className="flex items-center gap-3">
          <LogoMark variant="dark" size={42} />
          <p className="font-display text-lg font-semibold text-foreground">{tApp('name')}</p>
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-foreground">{tAuth('resetTitle')}</h1>
          <p className="text-sm text-muted-foreground">{tAuth('resetBody')}</p>
        </div>
        {error !== null ? <ProblemAlert error={error} /> : null}
        {sent ? (
          <p role="status" data-testid="reset-sent" className="flex items-start gap-2 rounded-xl bg-success-surface p-3 text-sm font-semibold text-success">
            <MailCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            {tAuth('resetSent')}
          </p>
        ) : null}
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="reset-email" className="text-sm font-semibold text-foreground">
              {tAuth('email')}
            </label>
            <input
              id="reset-email"
              name="email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-12 sh-field sh-field-focus px-4 font-mono text-sm text-foreground"
              dir="ltr"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="flex min-h-13 w-full items-center justify-center gap-2 rounded-md bg-primary px-6 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            {sending ? <Beat className="h-5 w-5" /> : null}
            <span>{sending ? tAuth('resetSending') : sent ? tAuth('resetAgain') : tAuth('resetSend')}</span>
          </button>
        </form>
        <p className="text-center text-sm">
          <Link href={`${prefix}/login` as never} className="font-bold text-brand-cyan hover:underline">
            {tAuth('backToLogin')}
          </Link>
        </p>
      </div>
    </main>
  );
}
