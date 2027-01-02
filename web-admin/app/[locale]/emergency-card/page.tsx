'use client';

import { AlertTriangle, CloudOff, HeartPulse, Phone, PhoneCall, Pill, Printer, RefreshCw } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import QRCode from 'qrcode';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { LogoMark } from '@/components/brand/Logo';
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/common/controls';
import { useFormat } from '@/components/patient/patient-api';
import { HoloLoader } from '@/components/skeletons/HoloSkeleton';
import { getFirebaseIdToken } from '@/lib/firebase/client';
import { useNetworkStatus } from '@/lib/net/status';
import { type EmergencyCard, keepsCard, onCardSaved, refreshCard, savedCard, setKeepsCard } from '@/lib/offline/card';
import type { Saved } from '@/lib/offline/vault';

function Part({ icon: Icon, title, children }: { icon: typeof Pill; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-background p-4">
      <h2 className="mb-2 flex items-center gap-2 text-base font-bold text-foreground"><Icon className="h-5 w-5 text-primary" aria-hidden="true" />{title}</h2>
      {children}
    </section>
  );
}

function Code({ text, label, testId }: { text: string; label: string; testId: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => void QRCode.toDataURL(text, { errorCorrectionLevel: 'L', margin: 3, width: 560 }).then(setSrc).catch(() => setSrc('')), [text]);
  return (
    <figure className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-background p-3 text-center">
      {src ? <img src={src} alt={label} data-testid={testId} className="w-full max-w-72 rounded-xl" /> : <HoloLoader shape="card" />}
      <figcaption className="text-sm font-semibold text-foreground">{label}</figcaption>
    </figure>
  );
}

/**
 * The patient's emergency card. It shows what is saved on this device at once and asks the network afterwards, so it
 * opens the same way with and without a connection. The service worker keeps this page (public/sw.js): everything it
 * needs must be imported above, never with import().
 */
export default function EmergencyCardPage() {
  const t = useTranslations('card');
  const f = useFormat();
  const locale = useLocale() === 'en' ? 'en' : 'ar';
  const prefix = locale === 'en' ? '/en' : '';
  const network = useNetworkStatus();
  const [card, setCard] = useState<Saved<EmergencyCard> | null>();
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [keep, setKeep] = useState(false);

  const read = useCallback(async () => {
    const saved = await savedCard();
    setCard((was) => saved ?? was ?? null);
  }, []);
  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      // Without a session there is nothing to ask for; the saved card stays on the screen.
      if (!(await getFirebaseIdToken())) return setSignedIn(false);
      setSignedIn(true);
      const fresh = await refreshCard();
      // Also when this browser cannot save anything (private window): show what just came.
      setCard({ value: fresh, at: Date.now() });
      setLive(true);
    } catch {
      setLive(false);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void read();
    void keepsCard().then(setKeep);
    return onCardSaved(() => void read());
  }, [read]);
  useEffect(() => {
    if (network !== 'offline') void refresh();
    else setLive(false);
  }, [network, refresh]);

  const c = card?.value.snapshot;
  const none = <p className="text-sm text-muted-foreground">{t('none')}</p>;
  const offline = network === 'offline';
  const state = offline ? t('offline') : busy ? t('refreshing') : live ? t('live') : t('signedOut');
  return (
    <main data-testid="emergency-card" className="sh-lattice mx-auto min-h-screen max-w-3xl space-y-4 px-4 pb-28 pt-6">
      <header className="flex items-center gap-3">
        <LogoMark size={44} className="shrink-0" variant="emergency" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-xl font-bold text-foreground">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('lead')}</p>
        </div>
      </header>

      <a href="tel:123" data-testid="call-123" className="flex min-h-14 items-center justify-center gap-3 rounded-2xl bg-destructive px-4 py-3 text-lg font-extrabold text-destructive-foreground">
        <PhoneCall className="h-6 w-6" aria-hidden="true" />{t('call')}
      </a>

      {card === undefined || (!card && busy) ? <HoloLoader shape="card" /> : null}

      {card === null && !busy ? (
        <section data-testid="card-empty" className="space-y-3 rounded-2xl border border-dashed border-border p-6 text-center">
          <p className="text-lg font-bold text-foreground">{t('empty')}</p>
          <p className="text-sm text-muted-foreground">{offline ? t('emptyOffline') : t('emptyOnline')}</p>
          {signedIn || offline ? (
            <button type="button" className={BTN_SECONDARY} onClick={() => void refresh()}><RefreshCw className="h-4 w-4" aria-hidden="true" />{t('retry')}</button>
          ) : (
            <a className={BTN_PRIMARY} href={`${prefix}/login?role=patient&next=${encodeURIComponent(`${prefix}/emergency-card`)}`}>{t('signIn')}</a>
          )}
        </section>
      ) : null}

      {c ? (
        <div data-testid="card-body" className="space-y-3">
          <p role="status" data-testid="card-state" className={`flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-semibold ${offline ? 'bg-warning-surface text-warning' : 'bg-success-surface text-success'}`}>
            {offline ? <CloudOff className="h-4 w-4" aria-hidden="true" /> : null}
            <span className="flex-1">{state}</span>
            <span className="text-xs">{t('saved', { time: f.dateTime(new Date(card!.at).toISOString()) })}</span>
          </p>
          <div className="sh-holo flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
            <div className="min-w-0">
              <p className="font-display text-2xl font-extrabold text-foreground">{c.full_name}</p>
              {c.national_id ? <p className="text-sm text-muted-foreground">{t('nid')}: <bdi dir="ltr" className="clinical-num font-semibold text-foreground">{c.national_id}</bdi></p> : null}
              <p className="text-sm text-muted-foreground">{t('mrn')}: <bdi className="clinical-num">{c.mrn}</bdi></p>
            </div>
            <div className="text-center text-destructive">
              <p className="text-sm font-semibold">{t('blood')}</p>
              <bdi className="clinical-num text-5xl font-extrabold">{c.blood_type === 'unknown' ? t('unknown') : c.blood_type}</bdi>
            </div>
          </div>
          <Part icon={AlertTriangle} title={t('allergies')}>
            {c.allergies.length === 0 ? none : (
              <ul className="flex flex-wrap gap-2">
                {c.allergies.map((a, i) => {
                  const danger = a.severity === 'severe' || a.severity === 'anaphylaxis';
                  return <li key={i} className={`rounded-full border px-3 py-1 text-base font-bold ${danger ? 'border-destructive bg-destructive text-destructive-foreground' : 'border-destructive/50 bg-danger-surface text-destructive'}`}>{f.name(a.name)}{danger ? ` · ${t('danger')}` : ''}</li>;
                })}
              </ul>
            )}
          </Part>
          <div className="grid gap-3 sm:grid-cols-2">
            <Part icon={HeartPulse} title={t('conditions')}>{c.conditions.length === 0 ? none : <ul className="list-disc space-y-1 ps-5">{c.conditions.map((x, i) => <li key={i}>{f.name(x)}</li>)}</ul>}</Part>
            <Part icon={Pill} title={t('medicines')}>{c.medications.length === 0 ? none : <ul className="list-disc space-y-1 ps-5">{c.medications.map((m, i) => <li key={i}><bdi>{m}</bdi></li>)}</ul>}</Part>
          </div>
          {c.contacts.length > 0 ? (
            <Part icon={Phone} title={t('contacts')}>
              <div className="flex flex-wrap gap-2">{c.contacts.map((x) => <a key={x.phone} className={BTN_SECONDARY} href={`tel:${x.phone}`}><Phone className="h-4 w-4" aria-hidden="true" />{x.name} <bdi dir="ltr" className="clinical-num">{x.phone}</bdi></a>)}</div>
            </Part>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Code text={card!.value.offline_text} label={t('qrOffline')} testId="qr-offline" />
            <Code text={card!.value.qr_payload} label={t('qrSigned')} testId="qr-signed" />
          </div>
          <label className="no-print flex min-h-12 items-start gap-3 rounded-2xl border border-border bg-background p-4">
            <input type="checkbox" data-testid="card-keep" className="mt-1 h-5 w-5 accent-primary" checked={keep} onChange={(e) => { setKeep(e.target.checked); void setKeepsCard(e.target.checked); }} />
            <span><span className="block text-sm font-bold text-foreground">{t('keep')}</span><span className="block text-xs text-muted-foreground">{t('keepNote')}</span></span>
          </label>
          <button type="button" className={`${BTN_SECONDARY} no-print w-full`} onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden="true" />{t('print')}</button>
        </div>
      ) : null}
    </main>
  );
}
