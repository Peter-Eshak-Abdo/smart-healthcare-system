'use client';

import { Beat } from '@/components/skeletons/HoloSkeleton';
import type { StepUpPurpose } from '@smarthealth/contracts';
import { Fingerprint, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { listPasskeys, passkeysAvailable, stepUpWithPasskey } from '@/lib/auth/passkeys';
import { reauthenticateWithPassword } from '@/lib/auth/reauthenticate';
import { obtainStepUpToken, StepUpCancelledError, type Presence } from '@/lib/auth/step-up';
import { getFirebaseBrowserAuth } from '@/lib/firebase/client';

type StepUpFn = (purpose?: StepUpPurpose) => Promise<string>;
interface StepUpContextValue {
  stepUp: StepUpFn;
  confirmPassword: () => Promise<void>;
}
const StepUpContext = createContext<StepUpContextValue | null>(null);

/** `const stepUp = useStepUp(); const token = await stepUp();` — asks for a passkey or the password. */
export function useStepUp(): StepUpFn {
  return useStepUpContext().stepUp;
}

/** Asks for the password only, for actions that need a recent sign-in (adding a passkey). */
export function useConfirmPassword(): () => Promise<void> {
  return useStepUpContext().confirmPassword;
}

function useStepUpContext(): StepUpContextValue {
  const value = useContext(StepUpContext);
  if (!value) throw new Error('useStepUp must be used inside <StepUpProvider>');
  return value;
}

export function StepUpProvider({ children }: { children: ReactNode }) {
  const t = useTranslations('patientPortal.stepUp');
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [passkeyFor, setPasskeyFor] = useState<StepUpPurpose | null>(null);
  const [passkeyFailed, setPasskeyFailed] = useState(false);
  const resolver = useRef<((presence: Presence | null) => void) | null>(null);

  const confirmPresence = useCallback(async (purpose: StepUpPurpose | null) => {
    // Only offer the fingerprint button when it can work; the password form is always there.
    const usable =
      purpose !== null &&
      (await passkeysAvailable()) &&
      (await listPasskeys().catch(() => [])).length > 0;
    return new Promise<Presence | null>((resolve) => {
      resolver.current = resolve;
      setPassword('');
      setError(null);
      setPasskeyFailed(false);
      setPasskeyFor(usable ? purpose : null);
      setOpen(true);
    });
  }, []);

  const close = (presence: Presence | null) => {
    setOpen(false);
    resolver.current?.(presence);
    resolver.current = null;
  };

  const approveWithPasskey = async (purpose: StepUpPurpose) => {
    setBusy(true);
    setPasskeyFailed(false);
    try {
      close({ method: 'passkey', token: await stepUpWithPasskey(purpose) });
    } catch {
      // Cancelled, wrong finger or timed out: all look the same to the browser.
      setPasskeyFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    setError(null);
    try {
      await reauthenticateWithPassword(password);
      close({ method: 'password' });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const stepUp = useCallback<StepUpFn>(async (purpose = 'pickup_token') => {
    const uid = getFirebaseBrowserAuth()?.currentUser?.uid;
    if (!uid) throw Object.assign(new Error('signed_out'), { code: 'auth/user-token-expired' });
    return obtainStepUpToken(uid, () => confirmPresence(purpose), purpose);
  }, [confirmPresence]);

  const confirmPassword = useCallback(async () => {
    if (!(await confirmPresence(null))) throw new StepUpCancelledError();
  }, [confirmPresence]);
  const value = useMemo(() => ({ stepUp, confirmPassword }), [stepUp, confirmPassword]);

  return (
    <StepUpContext.Provider value={value}>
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
            {passkeyFor ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  data-testid="step-up-passkey"
                  onClick={() => void approveWithPasskey(passkeyFor)}
                  className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-primary px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary/10 disabled:opacity-50"
                >
                  <Fingerprint className="h-5 w-5" aria-hidden="true" />
                  {t('usePasskey')}
                </button>
                {passkeyFailed ? (
                  <p role="alert" className="mt-2 text-center text-xs text-destructive">
                    {t('passkeyFailed')}
                  </p>
                ) : null}
              </>
            ) : null}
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
                onClick={() => close(null)}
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
                {busy ? <Beat className="h-4 w-4" /> : null}
                {t('confirm')}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </StepUpContext.Provider>
  );
}
