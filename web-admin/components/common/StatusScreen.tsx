import { HeartPulse, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type StatusTone = 'info' | 'warning' | 'danger';

const TONE: Record<StatusTone, { ring: string; badge: string; code: string }> = {
  info: { ring: 'bg-primary/10', badge: 'bg-primary/15 text-primary', code: 'bg-primary/10 text-primary' },
  warning: { ring: 'bg-warning/10', badge: 'bg-warning/20 text-warning', code: 'bg-warning/15 text-warning' },
  danger: {
    ring: 'bg-destructive/10',
    badge: 'bg-destructive/15 text-destructive',
    code: 'bg-destructive/10 text-destructive',
  },
};

/**
 * Full-page state used for 404, offline, unexpected errors and access denied — one consistent,
 * friendly layout: what happened, what you can do now, and one-click ways forward.
 * Server-renderable (no hooks); pass translated strings.
 */
export function StatusScreen({
  icon: Icon,
  tone = 'info',
  code,
  title,
  body,
  tipsTitle,
  tips = [],
  actions,
  footer,
  brand = 'SmartHealth',
  testId,
}: {
  icon: LucideIcon;
  tone?: StatusTone;
  code?: string;
  title: string;
  body: string;
  tipsTitle?: string;
  tips?: string[];
  actions?: ReactNode;
  footer?: ReactNode;
  brand?: string;
  testId?: string;
}) {
  const t = TONE[tone];
  return (
    <main
      data-testid={testId}
      className="relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden bg-background px-5 py-10"
    >
      {/* soft background shapes */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className={cn('absolute -top-24 start-1/2 h-72 w-72 -translate-x-1/2 rounded-full blur-3xl', t.ring)} />
        <div className="absolute -bottom-28 end-0 h-64 w-64 rounded-full bg-primary/5 blur-3xl" />
      </div>

      <div className="sh-pop-in relative w-full max-w-lg">
        <div className="mb-6 flex items-center justify-center gap-2 text-sm font-semibold text-muted-foreground">
          <HeartPulse className="h-4 w-4 text-primary" aria-hidden="true" />
          <span dir="ltr">{brand}</span>
        </div>

        <div className="rounded-3xl border border-border bg-card/90 p-7 text-center shadow-xl shadow-black/5 backdrop-blur sm:p-9">
          <div className="relative mx-auto mb-5 h-24 w-24">
            <span aria-hidden="true" className={cn('absolute inset-0 rounded-full', t.ring)} />
            <span
              aria-hidden="true"
              className={cn('sh-float absolute inset-3 flex items-center justify-center rounded-full', t.badge)}
            >
              <Icon className="h-9 w-9" />
            </span>
          </div>

          {code ? (
            <span
              dir="ltr"
              className={cn('mb-3 inline-block rounded-full px-3 py-1 font-mono text-xs font-bold tracking-widest', t.code)}
            >
              {code}
            </span>
          ) : null}
          <h1 className="text-2xl font-bold leading-tight text-foreground sm:text-[1.7rem]">{title}</h1>
          <p className="mx-auto mt-2 max-w-md leading-7 text-muted-foreground">{body}</p>

          {tips.length > 0 ? (
            <div className="mx-auto mt-6 max-w-sm rounded-2xl bg-muted/60 p-4 text-start">
              {tipsTitle ? <p className="mb-2 text-sm font-semibold text-foreground">{tipsTitle}</p> : null}
              <ol className="space-y-2 text-sm text-muted-foreground">
                {tips.map((tip, i) => (
                  <li key={tip} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-card text-[11px] font-bold text-foreground">
                      {i + 1}
                    </span>
                    <span className="leading-6">{tip}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}

          {actions ? <div className="mt-7 flex flex-wrap items-center justify-center gap-3">{actions}</div> : null}
        </div>

        {footer ? <div className="mt-5 text-center text-xs text-muted-foreground">{footer}</div> : null}
      </div>
    </main>
  );
}

/** Shared button styles for StatusScreen actions (links or buttons). */
export const statusPrimaryBtn =
  'inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
export const statusSecondaryBtn =
  'inline-flex items-center gap-2 rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
