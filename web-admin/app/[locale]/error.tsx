'use client';

import { Bug, Home, RefreshCw, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useSyncExternalStore } from 'react';
import { OfflineScreen } from '@/components/common/OfflineScreen';
import { StatusScreen, statusPrimaryBtn, statusSecondaryBtn } from '@/components/common/StatusScreen';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

export default function LocaleError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const locale = useLocale();
  const prefix = locale === 'en' ? '/en' : '';
  const t = useTranslations('statusPages');
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

  useEffect(() => {
    // Log only non-PHI error metadata
    console.error('[LocaleError]', { name: error.name, digest: error.digest });
  }, [error]);

  // Most "unexpected" failures while offline are just the network: show the offline page instead,
  // and re-render the failed segment by itself once the connection is back.
  if (!online) return <OfflineScreen onBackOnline={retry} />;

  return (
    <StatusScreen
      testId="error-page"
      icon={Bug}
      tone="danger"
      title={t('error.title')}
      body={t('error.body')}
      tipsTitle={t('tipsTitle')}
      tips={t.raw('error.tips') as string[]}
      actions={
        <>
          <button type="button" onClick={() => retry()} className={statusPrimaryBtn}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {t('error.retry')}
          </button>
          <Link href={(prefix || '/') as never} className={statusSecondaryBtn}>
            <Home className="h-4 w-4" aria-hidden="true" />
            {t('error.home')}
          </Link>
          <a href={`${prefix}/offline`} className={statusSecondaryBtn} data-testid="use-offline">
            <WifiOff className="h-4 w-4" aria-hidden="true" />
            {t('error.offline')}
          </a>
        </>
      }
      footer={
        error.digest ? (
          <span>
            {t('error.reference')}: <bdi dir="ltr" className="font-mono">{error.digest}</bdi>
          </span>
        ) : (
          t('help')
        )
      }
    />
  );
}
