'use client';

import { useLocale } from 'next-intl';
import { OfflineScreen } from '@/components/common/OfflineScreen';

/** Dedicated offline page: once the connection is back, continue to the home page (not a reload loop). */
export default function OfflinePage() {
  const locale = useLocale();
  const home = locale === 'en' ? '/en' : '/';
  return <OfflineScreen onBackOnline={() => window.location.replace(home)} />;
}
