'use client';

import { Beat } from '@/components/skeletons/HoloSkeleton';
import type { MultiFactorResolver } from 'firebase/auth';
import { LockKeyhole } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { reauthWithPassword, reauthWithTotp } from '@/lib/auth/reauth';
import { PasswordField } from '@/components/common/PasswordField';

/**
 * Session-timeout lock. After inactivity the console is blurred and a re-auth dialog appears. The page
 * underneath is NOT unmounted, so unsaved drafts (e.g. a prescription being written) survive the lock.
 */
export function IdleLock({
  locked,
  arabic,
  onUnlock,
  onSignOut,
}: {
  locked: boolean;
  arabic: boolean;
  onUnlock: () => void;
  onSignOut: () => void;
}) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [resolver, setResolver] = useState<MultiFactorResolver | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const firstField = useRef<HTMLInputElement>(null);

  // Blur + inert the app behind the dialog so nothing can be read or clicked while locked. Before paint,
  // so there is no frame where the dialog and the state of the app behind it disagree.
  useLayoutEffect(() => {
    const root = document.getElementById('app-shell-content');
    if (!locked) return undefined;
    firstField.current?.focus();
    root?.setAttribute('inert', '');
    document.body.dataset.idleLocked = 'true';
    return () => {
      root?.removeAttribute('inert');
      delete document.body.dataset.idleLocked;
    };
  }, [locked]);

  const unlock = () => {
    setPassword('');
    setCode('');
    setResolver(null);
    setError(false);
    onUnlock();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(false);
    try {
      if (resolver) {
        await reauthWithTotp(resolver, code);
        unlock();
      } else {
        const r = await reauthWithPassword(password);
        if (r.status === 'mfa') setResolver(r.resolver);
        else unlock();
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  if (!locked) return null;
  const field = 'min-h-12 w-full rounded-xl border border-input bg-background px-3 text-base text-foreground outline-none focus:ring-2 focus:ring-ring';
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/60 p-4 backdrop-blur-xl" data-testid="idle-lock">
      <form
        onSubmit={(e) => void submit(e)}
        role="dialog"
        aria-modal="true"
        aria-labelledby="idle-lock-title"
        className="w-full max-w-sm space-y-4 rounded-3xl border border-border bg-card p-6 shadow-2xl"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/15 text-primary">
            <LockKeyhole className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 id="idle-lock-title" className="text-lg font-bold">
            {arabic ? 'الجلسة اتقفلت لعدم النشاط' : 'Session locked for inactivity'}
          </h2>
        </div>
        <p className="text-sm text-muted-foreground">
          {arabic ? 'اللي كنت بتكتبه محفوظ ومش هيضيع. ادخل تاني عشان تكمّل.' : 'Your unsaved work is kept. Sign in again to continue.'}
        </p>

        {resolver ? (
          <label className="block space-y-1 text-sm font-medium">
            <span>{arabic ? 'كود التطبيق (6 أرقام)' : 'Authenticator code (6 digits)'}</span>
            <input
              ref={firstField}
              data-testid="idle-lock-code"
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              className={`${field} text-center tracking-[0.5em]`}
            />
          </label>
        ) : (
          <div className="space-y-1 text-sm font-medium">
            <label htmlFor="idle-lock-password">{arabic ? 'كلمة السر' : 'Password'}</label>
            <PasswordField
              id="idle-lock-password"
              ref={firstField}
              data-testid="idle-lock-password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        )}

        {error ? (
          <p role="alert" className="text-sm font-semibold text-destructive" data-testid="idle-lock-error">
            {arabic ? 'مش مظبوط. جرّب تاني.' : 'That did not work. Try again.'}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy || (resolver ? code.length !== 6 : password.length === 0)}
          data-testid="idle-lock-submit"
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-bold text-primary-foreground disabled:opacity-50"
        >
          {busy ? <Beat className="h-4 w-4" /> : null}
          {arabic ? 'افتح' : 'Unlock'}
        </button>
        <button
          type="button"
          data-testid="idle-lock-signout"
          onClick={onSignOut}
          className="min-h-11 w-full text-sm font-semibold underline"
        >
          {arabic ? 'تسجيل الخروج' : 'Sign out'}
        </button>
      </form>
    </div>
  );
}
