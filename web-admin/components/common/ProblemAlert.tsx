'use client';

import {
  Check,
  ChevronDown,
  Clock3,
  Copy,
  FileWarning,
  Home,
  KeyRound,
  LogIn,
  RefreshCw,
  SearchX,
  ServerCrash,
  ShieldAlert,
  UserPlus,
  Users,
  Wrench,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { describeProblem, type ErrorAction, type ErrorCategory } from '@/lib/errors/describe';

const CATEGORY_STYLE: Record<
  ErrorCategory,
  { icon: LucideIcon; tone: 'danger' | 'warning' | 'info' }
> = {
  network: { icon: WifiOff, tone: 'warning' },
  maintenance: { icon: Wrench, tone: 'warning' },
  rateLimit: { icon: Clock3, tone: 'warning' },
  auth: { icon: KeyRound, tone: 'info' },
  validation: { icon: FileWarning, tone: 'info' },
  conflict: { icon: Users, tone: 'info' },
  notFound: { icon: SearchX, tone: 'info' },
  forbidden: { icon: ShieldAlert, tone: 'danger' },
  server: { icon: ServerCrash, tone: 'danger' },
};

const TONE = {
  danger: {
    card: 'border-destructive/35 bg-danger-surface',
    accent: 'bg-destructive',
    badge: 'bg-destructive/15 text-destructive',
    title: 'text-destructive',
  },
  warning: {
    card: 'border-warning/40 bg-warning-surface',
    accent: 'bg-warning',
    badge: 'bg-warning/15 text-warning',
    title: 'text-foreground',
  },
  info: {
    card: 'border-primary/30 bg-primary/5',
    accent: 'bg-primary',
    badge: 'bg-primary/12 text-primary',
    title: 'text-foreground',
  },
} as const;

/** Request field -> label key in the `auth` namespace (sign-up / profile forms). */
const FIELD_LABEL_KEY: Record<string, string> = {
  email: 'email',
  phone: 'phone',
  password: 'password',
  confirm_password: 'confirmPassword',
  full_name: 'fullName',
  national_id: 'nationalId',
  date_of_birth: 'dateOfBirth',
  sex: 'sex',
  blood_type: 'bloodType',
  license_number: 'licenseNumber',
  specialty_code: 'specialty',
  accept_terms: 'acceptTerms',
};

/**
 * Friendly, actionable error card used across every portal: what happened, what to do now,
 * which fields to fix, one-click next step, and a copyable reference for support.
 */
export function ProblemAlert({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: (() => void) | undefined;
  className?: string | undefined;
}) {
  const tErr = useTranslations('errors');
  const tHelp = useTranslations('errorHelp');
  const tUi = useTranslations('errorUi');
  const tAuth = useTranslations('auth');
  const locale = useLocale();
  const prefix = locale === 'en' ? '/en' : '';
  const [copied, setCopied] = useState(false);

  // next-intl returns the key path for missing messages instead of throwing: check existence.
  const d = describeProblem(error, (k) => tErr.has(k as never));
  const titleKey = d.titleKeys[0] ?? 'GENERIC';
  const title = tErr(titleKey as never);
  const help = tHelp.has(titleKey as never)
    ? tHelp(titleKey as never)
    : tHelp(`category.${d.category}` as never);
  const style = CATEGORY_STYLE[d.category];
  const tone = TONE[style.tone];
  const Icon = style.icon;

  const actions = d.actions.filter((a) => a !== 'retry' || Boolean(onRetry));

  const copyRef = async () => {
    if (!d.requestId) return;
    try {
      await navigator.clipboard.writeText(d.requestId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard may be blocked; the id is still visible to copy manually
    }
  };

  return (
    <div
      role="alert"
      aria-live="assertive"
      data-testid="problem-alert"
      data-error-key={titleKey}
      data-error-category={d.category}
      className={cn(
        'relative overflow-hidden rounded-2xl border p-4 ps-5 text-sm text-foreground shadow-sm',
        'sh-pop-in',
        tone.card,
        className,
      )}
    >
      <span aria-hidden="true" className={cn('absolute inset-y-0 start-0 w-1.5', tone.accent)} />
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', tone.badge)}
        >
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className={cn('text-[0.95rem] font-semibold leading-6', tone.title)}>{title}</p>
          <p className="mt-0.5 leading-6 text-muted-foreground">
            <span className="font-medium text-foreground">{tUi('whatNow')} </span>
            {help}
          </p>

          {d.fieldIssues.length > 0 ? (
            <ul className="mt-2 space-y-1" data-testid="problem-fields">
              {d.fieldIssues.map((f) => {
                const labelKey = FIELD_LABEL_KEY[f.field];
                const label = labelKey && tAuth.has(labelKey as never) ? tAuth(labelKey as never) : f.field;
                const msg =
                  f.namespace === 'errors'
                    ? tErr(f.messageKey as never)
                    : tUi(`fieldIssue.${f.messageKey}` as never);
                return (
                  <li key={f.field} className="flex items-start gap-2">
                    <span aria-hidden="true" className={cn('mt-2 h-1.5 w-1.5 shrink-0 rounded-full', tone.accent)} />
                    <span>
                      <span className="font-medium">{label}:</span> {msg}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {actions.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {actions.map((a: ErrorAction, i) => {
                const primary = i === 0;
                const btn = cn(
                  'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  primary
                    ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                    : 'border border-border bg-card text-foreground hover:bg-muted',
                );
                switch (a) {
                  case 'retry':
                    return (
                      <button key={a} type="button" onClick={onRetry} className={btn}>
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        {tUi('action.retry')}
                      </button>
                    );
                  case 'login':
                    return (
                      <Link key={a} href={`${prefix}/login` as never} className={btn}>
                        <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                        {tUi('action.login')}
                      </Link>
                    );
                  case 'register':
                    return (
                      <Link key={a} href={`${prefix}/register` as never} className={btn}>
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        {tUi('action.register')}
                      </Link>
                    );
                  case 'home':
                    return (
                      <Link key={a} href={(prefix || '/') as never} className={btn}>
                        <Home className="h-3.5 w-3.5" aria-hidden="true" />
                        {tUi('action.home')}
                      </Link>
                    );
                  case 'wait':
                    return (
                      <span key={a} className="inline-flex items-center gap-1.5 rounded-xl bg-muted px-3 py-2 text-xs font-medium text-muted-foreground">
                        <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                        {tUi('action.wait')}
                      </span>
                    );
                  default:
                    return null;
                }
              })}
            </div>
          ) : null}

          {d.requestId ? (
            <details className="group mt-3 text-xs text-muted-foreground">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 select-none hover:text-foreground">
                <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
                {tUi('supportDetails')}
              </summary>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span>{tUi('reference')}</span>
                <bdi className="rounded-md bg-card px-1.5 py-0.5 font-mono text-[11px] text-foreground" dir="ltr">
                  {d.requestId}
                </bdi>
                <button
                  type="button"
                  onClick={copyRef}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-muted hover:text-foreground"
                >
                  {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                  {copied ? tUi('copied') : tUi('copy')}
                </button>
              </div>
            </details>
          ) : null}
        </div>
      </div>
    </div>
  );
}
