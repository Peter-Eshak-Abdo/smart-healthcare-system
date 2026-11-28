'use client';

import type { MeResponse } from '@smarthealth/contracts';
import { Clock, Loader2, LogOut, RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { localePrefix } from '@/lib/auth/portal';
import { completeSignIn } from '@/lib/auth/session-client';
import { getFirebaseBrowserAuth, signOutFirebaseBrowser } from '@/lib/firebase/client';

export default function PendingApprovalPage() {
  const locale = useLocale() as 'ar' | 'en';
  const prefix = localePrefix(locale);
  const router = useRouter();
  const tAuth = useTranslations('auth');

  const [me, setMe] = useState<MeResponse | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const check = useCallback(async () => {
    setChecking(true);
    setError(null);
    try {
      const auth = getFirebaseBrowserAuth();
      await auth?.authStateReady();
      const user = auth?.currentUser;
      if (!user) {
        router.replace(`${prefix}/login` as never);
        return;
      }
      const result = await completeSignIn(user, locale);
      setMe(result.me);
      if (!result.destination.endsWith('/pending-approval')) {
        router.replace(result.destination as never);
      }
    } catch (err) {
      setError(err);
    } finally {
      setChecking(false);
    }
  }, [locale, prefix, router]);

  useEffect(() => {
    void check();
  }, [check]);

  const signOut = async () => {
    await signOutFirebaseBrowser();
    router.replace(`${prefix}/login` as never);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-md">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warning-surface text-warning">
          <Clock className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-foreground">{tAuth('pendingApprovalTitle')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{tAuth('pendingApprovalSubtitle')}</p>

        {me?.practitioner ? (
          <p className="mt-4 rounded-xl bg-muted px-3 py-2 text-sm text-foreground">
            {tAuth('pendingLicenseNumber')}:{' '}
            <bdi className="clinical-num font-mono" data-testid="pending-license">
              {me.practitioner.license_number}
            </bdi>{' '}
            · <bdi data-testid="pending-license-status">{me.practitioner.license_status}</bdi>
          </p>
        ) : null}

        {error !== null ? (
          <div className="mt-4 text-start">
            <ProblemAlert error={error} />
          </div>
        ) : null}

        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => void check()}
            disabled={checking}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {checking ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            )}
            {tAuth('checkAgain')}
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted"
          >
            <LogOut className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            {tAuth('signOut')}
          </button>
        </div>
      </div>
    </main>
  );
}
