'use client';

import { Footprints, PhoneCall, Volume2, VolumeX, ZoomIn } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/common/controls';
import { Drawer } from '@/components/common/Drawer';
import { openPanel } from '@/components/common/panels';
import { guideFor, spoken, type Guide } from '@/lib/guides/find';
import { useNetworkStatus } from '@/lib/net/status';
import { usePreferences } from '@/lib/prefs/preferences';
import { cn } from '@/lib/utils';
import { useSpeech } from '@/lib/voice/speak';

type Locale = 'ar' | 'en';

/** The guide of the page that is open: words, a picture with numbers, a film, a voice, and a walk on the page itself. */
export function GuidePanel({ onClose }: { onClose: () => void }) {
  const t = useTranslations('guide');
  const locale: Locale = useLocale() === 'en' ? 'en' : 'ar';
  const guide = guideFor(usePathname());
  const title = guide.title[locale];
  const voice = useSpeech(locale);
  const { autoRead } = usePreferences().voice;
  const started = useRef(false);

  useEffect(() => {
    if (!autoRead || started.current) return;
    started.current = true;
    voice.toggle(spoken(guide, locale));
  }, [autoRead, guide, locale, voice]);

  return (
    <Drawer title={t('title', { page: title })} closeLabel={t('close')} onClose={onClose} testId="guide-panel">
      <div className="space-y-5" data-guide-id={guide.id}>
        <p className="text-lg leading-8">{guide.intro[locale]}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-testid="guide-tour" className={BTN_PRIMARY} onClick={() => openPanel('tour')}>
            <Footprints className="h-5 w-5" aria-hidden="true" />
            {t('tour')}
          </button>
          {voice.supported ? (
            <button type="button" data-testid="guide-listen" aria-pressed={voice.speaking} className={BTN_SECONDARY} onClick={() => voice.toggle(spoken(guide, locale))}>
              {voice.speaking ? <VolumeX className="h-5 w-5" aria-hidden="true" /> : <Volume2 className="h-5 w-5" aria-hidden="true" />}
              {voice.speaking ? t('stop') : t('listen')}
            </button>
          ) : null}
        </div>

        <section>
          <h3 className="mb-3 font-bold">{t('steps')}</h3>
          <ol className="space-y-3">
            {guide.steps.map((s, i) => (
              <li key={s.en} className="flex items-start gap-3 rounded-2xl border border-border bg-background p-3">
                <Number n={i + 1} />
                <span className="pt-1 text-base leading-7">{s[locale]}</span>
              </li>
            ))}
          </ol>
        </section>

        <Picture guide={guide} locale={locale} />
        <Film key={guide.id} guide={guide} locale={locale} />
        <p className="flex items-center gap-2 rounded-xl bg-danger-surface p-3 text-sm font-semibold text-destructive">
          <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
          {t('help')}
        </p>
      </div>
    </Drawer>
  );
}

export function Number({ n }: { n: number }) {
  return <span className="clinical-num flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-base font-extrabold text-primary-foreground">{n}</span>;
}

const picture = (guide: Guide, locale: Locale) => `/guides/images/${guide.id}.${locale}.webp`;

function Picture({ guide, locale }: { guide: Guide; locale: Locale }) {
  const t = useTranslations('guide');
  const [gone, setGone] = useState(false);
  if (gone) return null;
  const src = picture(guide, locale);
  return (
    <figure>
      <figcaption className="mb-2 flex items-center justify-between gap-2 font-bold">
        {t('picture')}
        <a href={src} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary underline underline-offset-4">
          <ZoomIn className="h-4 w-4" aria-hidden="true" />
          {t('zoom')}
        </a>
      </figcaption>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size; the service worker keeps it */}
      <img src={src} alt={t('pictureAlt', { page: guide.title[locale] })} loading="lazy" onError={() => setGone(true)} className="w-full rounded-2xl border border-border" data-testid="guide-picture" />
    </figure>
  );
}

/** Slow or no internet: the same steps as a moving storyboard, drawn here instead of downloaded. */
function Film({ guide, locale }: { guide: Guide; locale: Locale }) {
  const t = useTranslations('guide');
  const offline = useNetworkStatus() === 'offline';
  const [failed, setFailed] = useState(false);
  const link = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  const slow = link?.saveData === true || /(^|-)2g$/.test(link?.effectiveType ?? '');
  const storyboard = offline || slow || failed;
  return (
    <figure>
      <figcaption className="mb-2 font-bold">{storyboard ? t('playing') : t('video')}</figcaption>
      {storyboard ? (
        <Storyboard guide={guide} locale={locale} />
      ) : (
        <video data-testid="guide-video" controls muted playsInline preload="none" poster={picture(guide, locale)} onError={() => setFailed(true)} className="w-full rounded-2xl border border-border">
          <source src={`/guides/videos/${guide.id}.${locale}.webm`} type="video/webm" onError={() => setFailed(true)} />
        </video>
      )}
    </figure>
  );
}

function Storyboard({ guide, locale }: { guide: Guide; locale: Locale }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setAt((n) => (n + 1) % guide.steps.length), 4_000);
    return () => clearInterval(timer);
  }, [guide]);
  return (
    <div data-testid="guide-storyboard" className="relative h-44 overflow-hidden rounded-2xl border border-border bg-background">
      {guide.steps.map((s, i) => (
        <div key={s.en} aria-hidden={i !== at} className={cn('absolute inset-0 flex items-center gap-4 p-6 transition-all duration-700', i === at ? 'opacity-100' : 'translate-y-6 opacity-0')}>
          <Number n={i + 1} />
          <p className="text-base font-semibold leading-7">{s[locale]}</p>
        </div>
      ))}
    </div>
  );
}
