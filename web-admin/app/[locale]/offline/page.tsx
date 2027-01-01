'use client';

import { Bot, IdCard, Pill, Wifi, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { LogoMark } from '@/components/brand/Logo';
import { WidgetBoundary } from '@/components/common/WidgetBoundary';
import { OfflineChat } from '@/components/offline/OfflineChat';
import { SavedCard, SavedMedicines } from '@/components/offline/SavedCard';
import { pathInThisSite } from '@/lib/auth/portal';
import { useNetworkStatus } from '@/lib/net/status';
import { cn } from '@/lib/utils';

const TABS = [
  { id: 'assistant', icon: Bot, body: OfflineChat },
  { id: 'card', icon: IdCard, body: SavedCard },
  { id: 'medicines', icon: Pill, body: SavedMedicines },
] as const;
type Tab = (typeof TABS)[number]['id'];

/**
 * What the service worker shows for every address when there is no connection. It asks the network for nothing:
 * keep dynamic imports and API calls out of here.
 */
export default function OfflinePage() {
  const t = useTranslations('hub');
  const locale = useLocale() === 'en' ? 'en' : 'ar';
  const home = locale === 'en' ? '/en' : '/';
  const network = useNetworkStatus();
  const [tab, setTab] = useState<Tab>('assistant');
  const [from, setFrom] = useState(home);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const wanted = TABS.find((x) => x.id === query.get('tab'));
    if (wanted) setTab(wanted.id);
    const back = pathInThisSite(query.get('from'));
    if (back) setFrom(back);
  }, []);

  const Body = TABS.find((x) => x.id === tab)!.body;
  const online = network === 'online';
  return (
    <main data-testid="offline-hub" className="sh-lattice mx-auto min-h-screen max-w-3xl space-y-4 px-4 py-6">
      <header className="flex items-center gap-3">
        <LogoMark size={44} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-xl font-bold text-foreground">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
      </header>
      <div role="status" className={cn('flex flex-wrap items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold', online ? 'bg-success-surface text-success' : 'bg-warning-surface text-warning')}>
        {online ? <Wifi className="h-4 w-4" aria-hidden="true" /> : <WifiOff className="h-4 w-4" aria-hidden="true" />}
        <span className="flex-1">{online ? t('back') : t('subtitle')}</span>
        {online ? <Link href={from as never} prefetch={false} className="rounded-xl bg-primary px-4 py-2 text-primary-foreground">{t('continue')}</Link> : null}
      </div>
      <div role="tablist" aria-label={t('title')} className="sh-glass flex gap-1 rounded-2xl p-1">
        {TABS.map(({ id, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls="hub-panel"
            onClick={() => setTab(id)}
            className={cn('flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl px-2 text-sm font-bold transition-colors', tab === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t(`tabs.${id}`)}
          </button>
        ))}
      </div>
      <section id="hub-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="sh-glass rounded-3xl p-4">
        <WidgetBoundary key={tab}>
          <Body />
        </WidgetBoundary>
      </section>
    </main>
  );
}
