'use client';

import { CircleHelp, Settings } from 'lucide-react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { openPanel, usePanel } from '@/components/common/panels';
import { WidgetBoundary } from '@/components/common/WidgetBoundary';
import { cn } from '@/lib/utils';

// Opened now and then, so they are not part of any page's first download.
const SettingsHub = dynamic(() => import('@/components/settings/SettingsHub').then((m) => m.SettingsHub), { ssr: false });
const GuidePanel = dynamic(() => import('@/components/guide/GuidePanel').then((m) => m.GuidePanel), { ssr: false });
const GuideTour = dynamic(() => import('@/components/guide/GuideTour').then((m) => m.GuideTour), { ssr: false });

const PORTAL = /^(\/(ar|en))?\/(patient|doctor|pharmacy|er|admin)(\/|$)/;

/** "Guide" and "Settings". Portals show them in their header; every other page shows them in a corner. */
export function PageTools({ placement }: { placement: 'header' | 'corner' }) {
  const tGuide = useTranslations('guide');
  const tSettings = useTranslations('settings');
  const pathname = usePathname();
  const path = pathname ?? '/';
  if (placement === 'corner' && (PORTAL.test(path) || path.includes('/print/'))) return null;
  const button = 'inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted';
  return (
    <div className={cn('no-print flex items-center gap-2', placement === 'corner' && 'justify-end px-4 pt-3 sm:fixed sm:bottom-4 sm:end-4 sm:z-40 sm:p-0')}>
      <button type="button" data-testid="open-guide" aria-label={tGuide('open')} onClick={() => openPanel('guide')} className={cn(button, 'border-primary/50 text-primary', placement === 'corner' && 'min-h-11 px-4 sm:min-h-12 sm:shadow-xl')}>
        <CircleHelp className="h-5 w-5" aria-hidden="true" />
        <span className={placement === 'header' ? 'hidden lg:inline' : ''}>{tGuide('open')}</span>
      </button>
      <button type="button" data-testid="open-settings" aria-label={tSettings('open')} onClick={() => openPanel('settings')} className={cn(button, placement === 'corner' && 'min-h-11 px-3 sm:min-h-12 sm:shadow-xl')}>
        <Settings className="h-5 w-5" aria-hidden="true" />
        <span className={placement === 'header' ? 'hidden xl:inline' : 'sr-only'}>{tSettings('open')}</span>
      </button>
    </div>
  );
}

/** The windows themselves, once for the whole site. */
export function Panels() {
  const panel = usePanel();
  const close = () => openPanel(null);
  if (!panel) return null;
  return (
    <WidgetBoundary key={panel} fallback={null}>
      {panel === 'settings' ? <SettingsHub onClose={close} /> : panel === 'guide' ? <GuidePanel onClose={close} /> : <GuideTour onClose={close} />}
    </WidgetBoundary>
  );
}
