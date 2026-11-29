'use client';

import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { Loader2, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { createContext, useCallback, useContext, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { obtainStepUpToken } from '@/lib/auth/step-up';
import { getFirebaseBrowserAuth } from '@/lib/firebase/client';

type StepUpFn = () => Promise<string>;
const StepUpContext = createContext<StepUpFn | null>(null);

/** `const stepUp = useStepUp(); const token = await stepUp();` — asks for the password, then signs. */
export function useStepUp(): StepUpFn {
  const fn = useContext(StepUpContext);
  if (!fn) throw new Error('useStepUp must be used inside <StepUpProvider>');
  return fn;
}

export function StepUpProvider({ children }: { children: ReactNode }) {
  const t = useTranslations('patientPortal.stepUp');
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const confirmPassword = useCallback(
    () =>
      new Promise<boolean>((resolve) => {
        resolver.current = resolve;
        setPassword('');
        setError(null);
        setOpen(true);
      }),
    [],
  );

  const close = (ok: boolean) => {
    setOpen(false);
    resolver.current?.(ok);
    resolver.current = null;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const user = getFirebaseBrowserAuth()?.currentUser;
    if (!user?.email || !password) return;
    setBusy(true);
    setError(null);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
      await user.getIdToken(true); // fresh auth_time for "recent sign-in" checks
      close(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const stepUp = useCallback<StepUpFn>(async () => {
    const uid = getFirebaseBrowserAuth()?.currentUser?.uid;
    if (!uid) throw Object.assign(new Error('signed_out'), { code: 'auth/user-token-expired' });
    return obtainStepUpToken(uid, confirmPassword);
  }, [confirmPassword]);

  return (
    <StepUpContext.Provider value={stepUp}>
      {children}
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" role="presentation">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="stepup-title"
            data-testid="step-up-dialog"
            onSubmit={(e) => void submit(e)}
            className="sh-pop-in w-full max-w-sm rounded-3xl border border-border bg-card p-6 shadow-2xl"
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/12 text-primary">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 id="stepup-title" className="text-center text-lg font-bold text-foreground">
              {t('title')}
            </h2>
            <p className="mt-1 text-center text-sm text-muted-foreground">{t('body')}</p>
            {error ? <ProblemAlert error={error} className="mt-4" /> : null}
            <label className="mt-4 block text-sm font-medium text-foreground" htmlFor="stepup-password">
              {t('password')}
            </label>
            <input
              id="stepup-password"
              type="password"
              autoFocus
              autoComplete="current-password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => close(false)}
                disabled={busy}
                className="flex-1 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={busy || !password}
                data-testid="step-up-confirm"
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                {t('confirm')}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </StepUpContext.Provider>
  );
}
