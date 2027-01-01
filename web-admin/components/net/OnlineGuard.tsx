'use client';

import { CloudUpload, WifiOff } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/common/controls';
import { Overlay } from '@/components/common/Overlay';
import { Beat } from '@/components/skeletons/HoloSkeleton';
import { useOnlineGuard } from '@/lib/net/guard';

/** Shown when somebody saves something without a connection. Waiting continues the very same action, once. */
export function OnlineGuard() {
  const t = useTranslations('guard');
  const prefix = useLocale() === 'en' ? '/en' : '';
  const guard = useOnlineGuard();
  const box = useRef<HTMLDivElement>(null);
  const open = guard !== null;
  const cancel = guard?.cancel;
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector('button')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cancel?.();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, cancel]);
  if (!guard) return null;
  return (
    <Overlay>
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
        <div ref={box} role="dialog" aria-modal="true" aria-labelledby="guard-title" aria-describedby="guard-body" data-testid="online-guard" className="sh-modal-in w-full max-w-md rounded-3xl border border-border bg-card p-6 text-center shadow-2xl">
          <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-warning-surface text-warning">
            <WifiOff className="h-8 w-8" aria-hidden="true" />
          </span>
          <h2 id="guard-title" className="text-lg font-bold text-foreground">{t('title')}</h2>
          <p id="guard-body" className="mt-2 text-sm leading-7 text-muted-foreground">{t('body')}</p>
          <div className="mt-5 flex flex-col gap-2">
            <button type="button" data-testid="guard-retry" className={BTN_PRIMARY} disabled={guard.waiting} onClick={guard.retry}>
              {guard.waiting ? <Beat /> : <CloudUpload className="h-4 w-4" aria-hidden="true" />}
              {guard.waiting ? t('waiting') : t('retry')}
            </button>
            <div className="flex flex-wrap justify-center gap-2">
              <a href={`${prefix}/offline`} className={BTN_SECONDARY}>{t('open')}</a>
              <button type="button" data-testid="guard-cancel" className={BTN_SECONDARY} onClick={guard.cancel}>{t('cancel')}</button>
            </div>
          </div>
        </div>
      </div>
    </Overlay>
  );
}
