import type { ReactNode } from 'react';

/** Nothing here yet: a calm drawing (a clipboard with a resting heartbeat), one sentence, and the next step. */
export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div data-testid="empty-state" data-guide="list" className="sh-bento-enter flex flex-col items-center justify-center rounded-3xl border border-dashed border-border bg-card/60 px-6 py-12 text-center">
      <div className="mb-4 text-primary">
        {icon ?? (
          <svg viewBox="0 0 120 100" className="sh-float h-24 w-28" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <ellipse cx="60" cy="92" rx="34" ry="4" fill="currentColor" stroke="none" opacity="0.12" />
            <rect x="30" y="14" width="60" height="72" rx="9" fill="currentColor" fillOpacity="0.07" />
            <rect x="47" y="8" width="26" height="12" rx="5" fill="currentColor" fillOpacity="0.2" />
            <path className="sh-ecg-line" pathLength={100} d="M38 48h10l4-9 7 18 5-12 3 3h15" />
            <path d="M40 66h40M40 75h24" opacity="0.35" />
          </svg>
        )}
      </div>
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      {description ? <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
