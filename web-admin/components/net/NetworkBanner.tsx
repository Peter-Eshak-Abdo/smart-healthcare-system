'use client';

import { CloudOff, IdCard, WifiOff } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useNetworkStatus } from '@/lib/net/status';
import { useSnapshotTime } from '@/lib/offline/snapshots';
import { cn } from '@/lib/utils';

/** One line at the top of every page, only while something is wrong. It pushes the page down and covers nothing. */
export function NetworkBanner() {
  const t = useTranslations('net');
  const locale = useLocale();
  const state = useNetworkStatus();
  const savedAt = useSnapshotTime();
  if (state === 'online' && savedAt === null) return null;
  const time = savedAt === null ? null : new Date(savedAt).toLocaleString(locale === 'en' ? 'en-GB' : 'ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <div role="status" data-testid="network-banner" data-state={state} className="no-print flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-warning/40 bg-warning-surface px-4 py-2 text-xs font-semibold text-warning">
      {state === 'offline' ? <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" /> : <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />}
      <span>{savedAt === null && state === 'offline' ? t('offline') : t('snapshot')}</span>
      {time ? <span className="opacity-90">{t('snapshotAt', { time })}</span> : null}
      <a href={`${locale === 'en' ? '/en' : ''}/offline`} className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 underline underline-offset-4">
        <IdCard className="h-4 w-4" aria-hidden="true" />
        {t('hub')}
      </a>
    </div>
  );
}

const DOT = { online: 'bg-success', degraded: 'bg-warning', offline: 'bg-destructive' } as const;

export function NetworkPill() {
  const t = useTranslations('net');
  const state = useNetworkStatus();
  return (
    <span role="status" data-testid="network-pill" data-state={state} title={t(state)} className="hidden items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-semibold text-muted-foreground sm:inline-flex">
      <span className={cn('h-2 w-2 rounded-full', DOT[state])} aria-hidden="true" />
      {t(state)}
    </span>
  );
}
