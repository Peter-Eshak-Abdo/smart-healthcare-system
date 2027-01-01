'use client';

import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/common/controls';
import { findTarget, guideFor } from '@/lib/guides/find';
import { getPreferences } from '@/lib/prefs/preferences';
import { readAlert, stopSpeaking } from '@/lib/voice/speak';
import { Number } from './GuidePanel';

interface Spot {
  top: number;
  start: number;
  width: number;
  height: number;
}
const MARGIN = 8;

/** Darkens the page except for the thing that is being explained, one step at a time. */
export function GuideTour({ onClose }: { onClose: () => void }) {
  const t = useTranslations('guide');
  const locale = useLocale() === 'en' ? 'en' : 'ar';
  const guide = guideFor(usePathname());
  const [at, setAt] = useState(0);
  const [spot, setSpot] = useState<Spot | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const step = guide.steps[at]!;
  const last = at === guide.steps.length - 1;
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const target = findTarget(step);
    const still = getPreferences().motion !== 'full' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    target?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
    const place = () => {
      const box = target?.getBoundingClientRect();
      setSpot(box ? { top: box.top - MARGIN, start: box.left - MARGIN, width: box.width + 2 * MARGIN, height: box.height + 2 * MARGIN } : null);
    };
    place();
    // Smooth scrolling has no reliable end event on phones: follow the element for as long as the step is open.
    const timer = setInterval(place, 100);
    card.current?.focus();
    readAlert(step[locale], locale);
    return () => clearInterval(timer);
  }, [locale, step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key === 'Enter' && e.target === card.current) setAt((n) => Math.min(n + 1, guide.steps.length - 1));
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stopSpeaking();
    };
  }, [guide]);

  // The words go to the half of the screen where the spot is not.
  const below = !spot || spot.top + spot.height / 2 < window.innerHeight / 2;
  return createPortal(
    <div className="no-print fixed inset-0 z-[80]" data-testid="guide-tour-layer" data-step={at + 1}>
      {spot ? (
        <div aria-hidden="true" data-testid="guide-spot" className="sh-spot absolute rounded-2xl border-4 border-brand-cyan transition-all duration-300" style={{ top: spot.top, insetInlineStart: 'auto', left: spot.start, width: spot.width, height: spot.height }}>
          <span className="absolute -top-5 -start-5"><Number n={at + 1} /></span>
        </div>
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-background/80" />
      )}
      <div
        ref={card}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={guide.title[locale]}
        className="absolute inset-x-3 mx-auto max-w-md rounded-3xl border border-border bg-card p-5 text-foreground shadow-2xl outline-none"
        style={below ? { bottom: '1rem' } : { top: '1rem' }}
      >
        <p className="text-xs font-bold text-primary">{t('of', { now: at + 1, all: guide.steps.length })}</p>
        <p aria-live="polite" className="mt-1 text-lg font-semibold leading-8">{step[locale]}</p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" className={BTN_SECONDARY} onClick={onClose}>{t('close')}</button>
          {at > 0 ? <button type="button" className={BTN_SECONDARY} onClick={() => setAt(at - 1)}>{t('back')}</button> : null}
          <button type="button" data-testid="tour-next" className={BTN_PRIMARY} onClick={() => (last ? onClose() : setAt(at + 1))}>{last ? t('done') : t('next')}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
