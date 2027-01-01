'use client';

import { Download, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { LogoMark } from '@/components/brand/Logo';
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/common/controls';

/** Chrome's event; not in the TypeScript library. */
interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
const LATER_KEY = 'sh-install-later';
const TWO_WEEKS = 14 * 86_400_000;

let offer: InstallEvent | null = null;
if (typeof window !== 'undefined') {
  // Chrome fires this once, often before the component is there.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    offer = e as InstallEvent;
    window.dispatchEvent(new Event('sh:installable'));
  });
}

const installed = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export function useInstall() {
  const [kind, setKind] = useState<'none' | 'prompt' | 'ios'>('none');
  useEffect(() => {
    const look = () => setKind(installed() ? 'none' : offer ? 'prompt' : isApple() ? 'ios' : 'none');
    const done = () => {
      offer = null;
      setKind('none');
    };
    look();
    window.addEventListener('sh:installable', look);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('sh:installable', look);
      window.removeEventListener('appinstalled', done);
    };
  }, []);
  const install = async () => {
    if (!offer) return;
    await offer.prompt();
    if ((await offer.userChoice).outcome === 'accepted') setKind('none');
    offer = null;
  };
  return { kind, install };
}

/** A small strip on the public pages. "Later" hides it for two weeks. The settings keep the button for good. */
export function InstallBanner() {
  const t = useTranslations('pwa');
  const { kind, install } = useInstall();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try {
      setHidden(Date.now() - Number(window.localStorage.getItem(LATER_KEY) ?? 0) < TWO_WEEKS);
    } catch {
      setHidden(false);
    }
  }, []);
  if (kind === 'none' || hidden) return null;
  const later = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(LATER_KEY, String(Date.now()));
    } catch {
      // Private browsing: it comes back on the next visit.
    }
  };
  return (
    <aside data-testid="install-banner" aria-label={t('title')} className="sh-glass sh-pop-in no-print mx-auto flex max-w-3xl flex-wrap items-center gap-3 rounded-2xl p-3">
      <LogoMark size={36} className="shrink-0" />
      <div className="min-w-0 flex-1 basis-48">
        <p className="text-sm font-bold text-foreground">{t('title')}</p>
        <p className="text-xs text-muted-foreground">{kind === 'ios' ? t('ios') : t('body')}</p>
      </div>
      {kind === 'prompt' ? (
        <button type="button" className={BTN_PRIMARY} onClick={() => void install()}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {t('install')}
        </button>
      ) : null}
      <button type="button" className={BTN_SECONDARY} onClick={later}>
        <X className="h-4 w-4" aria-hidden="true" />
        {t('later')}
      </button>
    </aside>
  );
}
