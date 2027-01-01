'use client';

import type { LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { HoloLoader, type HoloShape } from '@/components/skeletons/HoloSkeleton';
import { cn } from '@/lib/utils';

export function Section({
  icon: Icon,
  title,
  action,
  children,
  className,
  testId,
}: {
  icon: LucideIcon;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <section data-testid={testId} className={cn('rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6', className)}>
      <div className="mb-4 flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/12 text-primary">
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <h2 className="flex-1 text-base font-bold text-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const STATUS_TONE: Record<string, string> = {
  pending: 'bg-primary/12 text-primary',
  partially_dispensed: 'bg-warning/15 text-warning',
  dispensed: 'bg-success/15 text-success',
  cancelled: 'bg-destructive/12 text-destructive',
  expired: 'bg-muted text-muted-foreground',
};

export function RxStatusChip({ status }: { status: string }) {
  const t = useTranslations('patientPortal.rx.status');
  const label = t.has(status as never) ? t(status as never) : status;
  return (
    <span
      data-testid="rx-status"
      data-status={status}
      className={cn('inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-bold', STATUS_TONE[status] ?? 'bg-muted text-muted-foreground')}
    >
      {label}
    </span>
  );
}

export function Muted({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/** Loading rows in the shape of what is coming. */
export function SkeletonRows({ rows = 3, shape = 'list' }: { rows?: number; shape?: HoloShape }) {
  return <HoloLoader rows={rows} shape={shape} />;
}
