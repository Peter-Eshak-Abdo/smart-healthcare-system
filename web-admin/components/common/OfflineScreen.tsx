'use client';

import { PhoneCall, RefreshCw, WifiOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Beat } from '@/components/skeletons/HoloSkeleton';
import { StatusScreen, statusPrimaryBtn } from '@/components/common/StatusScreen';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/**
 * Full-page "you're offline" state. Recovers by itself as soon as the browser reports it is
 * online again (onBackOnline, default: reload), and offers a manual retry.
 */
export function OfflineScreen({ onBackOnline }: { onBackOnline?: () => void }) {
  const t = useTranslations('statusPages');
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!online) return;
    const id = setTimeout(() => (onBackOnline ? onBackOnline() : window.location.reload()), 700);
    return () => clearTimeout(id);
  }, [online, onBackOnline]);

  const retry = () => {
    setChecking(true);
    setTimeout(() => {
      setChecking(false);
      if (!navigator.onLine) return;
      if (onBackOnline) onBackOnline();
      else window.location.reload();
    }, 900);
  };

  return (
    <StatusScreen
      testId="offline-page"
      icon={WifiOff}
      tone="warning"
      title={online ? t('offline.backOnline') : t('offline.title')}
      body={t('offline.body')}
      tipsTitle={t('tipsTitle')}
      tips={t.raw('offline.tips') as string[]}
      actions={
        <button type="button" onClick={retry} disabled={checking || online} className={statusPrimaryBtn}>
          {checking ? <Beat /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
          {checking ? t('offline.checking') : t('offline.retry')}
        </button>
      }
      footer={
        <span className="inline-flex items-center gap-1.5 font-medium text-destructive">
          <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
          {t('emergency')}
        </span>
      }
    />
  );
}
