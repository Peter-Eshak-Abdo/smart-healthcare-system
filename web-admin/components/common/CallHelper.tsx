'use client';

import { Check, Copy, PhoneCall, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { savedCard } from '@/lib/offline/card';
import { AMBULANCE_NUMBER } from '@/lib/safety/crisis';
import { BTN_DANGER, BTN_SECONDARY } from './controls';

/** A phone or tablet opens its own dialler for `tel:`. A computer often does nothing, without saying so. */
export function hasDialler(n: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator): boolean {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && n.maxTouchPoints > 1);
}

/**
 * Works for every phone link of the site. The link itself stays an ordinary `tel:` link and is never stopped; on a
 * computer this bar also shows the number, with a button to copy it.
 */
export function CallHelper() {
  const t = useTranslations('call');
  const [number, setNumber] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [family, setFamily] = useState<Array<{ name: string; phone: string }>>([]);

  useEffect(() => {
    const clicked = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href^="tel:"]') : null;
      if (!link || hasDialler()) return;
      const wanted = decodeURIComponent(link.getAttribute('href')!.slice(4));
      setCopied(false);
      setNumber(wanted);
      setFamily([]);
      if (wanted === AMBULANCE_NUMBER) void savedCard().then((c) => setFamily(c?.value.snapshot.contacts ?? []));
    };
    document.addEventListener('click', clicked);
    return () => document.removeEventListener('click', clicked);
  }, []);

  useEffect(() => {
    if (number === null) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setNumber(null);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [number]);

  if (number === null) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(number);
    } catch {
      // Without permission for the clipboard: select the number, so that Ctrl+C works.
      const shown = document.getElementById('call-number');
      if (shown) window.getSelection()?.selectAllChildren(shown);
      return;
    }
    setCopied(true);
  };
  return (
    <div role="alertdialog" aria-labelledby="call-title" aria-describedby="call-body" data-testid="call-helper" className="no-print sh-glass fixed inset-x-3 bottom-24 z-[70] mx-auto max-w-xl rounded-2xl border-2 border-destructive p-4 shadow-2xl md:bottom-6">
      <div className="flex items-start gap-3">
        <PhoneCall className="mt-1 h-6 w-6 shrink-0 text-destructive" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p id="call-title" className="text-sm font-bold text-foreground">{t('title', { number: '' })}</p>
          <p><bdi id="call-number" dir="ltr" className="clinical-num text-4xl font-extrabold text-destructive">{number}</bdi></p>
          {number === AMBULANCE_NUMBER ? <p className="text-sm font-semibold text-foreground">{t('ambulance')}</p> : null}
          <p id="call-body" className="mt-1 text-sm text-muted-foreground">{t('body')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" autoFocus data-testid="call-copy" className={BTN_DANGER} onClick={() => void copy()}>
              {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
              <span aria-live="polite">{copied ? t('copied') : t('copy', { number })}</span>
            </button>
            {family.map((f) => (
              <a key={f.phone} href={`tel:${f.phone}`} className={BTN_SECONDARY}>{f.name} <bdi dir="ltr" className="clinical-num">{f.phone}</bdi></a>
            ))}
          </div>
        </div>
        <button type="button" aria-label={t('close')} data-testid="call-close" data-icon-only className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-muted" onClick={() => setNumber(null)}>
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
