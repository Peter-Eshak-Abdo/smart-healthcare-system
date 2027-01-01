'use client';

import { roleIcon } from '@/lib/auth/current-role';
import type { DoseDto, MedicationScheduleDto } from '@smarthealth/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { AlarmClock, Check, Pill } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/common/controls';
import { Overlay } from '@/components/common/Overlay';
import { cairoFormat } from '@/lib/cairo';
import { isOffline } from '@/lib/net/status';
import { pushState } from '@/lib/notifications/push';
import { load } from '@/lib/offline/vault';
import { getPreferences, isQuiet } from '@/lib/prefs/preferences';
import { laterTimes, recordDose, snoozeDose } from '@/lib/reminders/answer';
import { doseKey, dosesOnDay, dosesToAlert, type PlannedDose } from '@/lib/reminders/plan';
import { readAlert } from '@/lib/voice/speak';

const EVERY_MS = 20_000;

/** Two soft notes. Browsers allow sound only after the person has touched the page once; until then it stays silent. */
function chime(): void {
  try {
    const audio = new AudioContext();
    [660, 880].forEach((pitch, i) => {
      const [tone, volume] = [audio.createOscillator(), audio.createGain()];
      const at = audio.currentTime + i * 0.28;
      tone.frequency.value = pitch;
      volume.gain.setValueAtTime(0.0001, at);
      volume.gain.exponentialRampToValueAtTime(0.22, at + 0.04);
      volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      tone.connect(volume).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 0.55);
    });
    window.setTimeout(() => void audio.close(), 1_500);
  } catch {
    // No sound on this device: the window and the vibration are still there.
  }
  navigator.vibrate?.([180, 90, 180]);
}

/**
 * Reminds while the site is open, on any page of the patient portal and also without internet: it works from the saved
 * plan and asks the server nothing. When the site is closed, the server's push message takes over.
 */
export function ReminderAlerts() {
  const t = useTranslations('patientPortal.medicines');
  const locale = useLocale() === 'en' ? 'en' : 'ar';
  const client = useQueryClient();
  const [dose, setDose] = useState<PlannedDose | null>(null);
  const shown = useRef(new Map<string, number>());

  useEffect(() => {
    let current = true;
    const look = async () => {
      const wants = getPreferences().notify;
      if (!wants.medicines || isQuiet(wants.quiet)) return;
      const plans =
        client.getQueryData<MedicationScheduleDto[]>(['medication-schedules']) ??
        (await load<{ data: MedicationScheduleDto[] }>('/v1/patients/me/medication-schedules'))?.value.data ??
        [];
      const answers =
        client.getQueryData<DoseDto[]>(['doses']) ?? (await load<{ data: DoseDto[] }>('/v1/patients/me/doses'))?.value.data ?? [];
      const later = laterTimes();
      const next = dosesToAlert(dosesOnDay(plans), answers, later).find((d) => shown.current.get(doseKey(d)) !== (later[doseKey(d)] ?? 0));
      if (!current || !next) return;
      shown.current.set(doseKey(next), later[doseKey(next)] ?? 0);
      setDose(next);
      chime();
      readAlert(`${t('alert.title')}. ${next.name}. ${next.dose}`, locale);
      // Another tab is in front. With push on, the server's message arrives there by itself.
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted' && (pushState() !== 'on' || isOffline())) {
        const worker = await navigator.serviceWorker?.getRegistration('/');
        await worker?.showNotification(t('alert.title'), {
          body: `${next.name} · ${next.dose}`,
          tag: doseKey(next),
          icon: roleIcon(),
          dir: 'auto',
          data: { dose: next, url: `${locale === 'en' ? '/en' : ''}/patient/medicines` },
          actions: [{ action: 'taken', title: t('taken') }, { action: 'snooze', title: t('snooze') }],
        } as NotificationOptions);
      }
    };
    void look();
    const timer = window.setInterval(() => void look(), EVERY_MS);
    return () => {
      current = false;
      window.clearInterval(timer);
    };
  }, [client, locale, t]);

  // The buttons of the system notification: through the open page, or through the address when it was closed.
  useEffect(() => {
    const act = (m: { type?: string; action?: string; dose?: PlannedDose } | null) => {
      if (m?.type !== 'sh-dose' || !m.dose) return;
      if (m.action === 'taken') void recordDose(client, m.dose, 'taken').catch(() => undefined);
      if (m.action === 'snooze') void snoozeDose(client, m.dose, m.dose.snooze_minutes);
      if (m.action === 'open') setDose(m.dose);
      else setDose(null);
    };
    const onMessage = (e: MessageEvent) => act(e.data as never);
    const asked = new URLSearchParams(window.location.search).get('dose');
    if (asked) {
      window.history.replaceState(null, '', window.location.pathname);
      try {
        act(JSON.parse(asked) as never);
      } catch {
        // Somebody typed the address by hand.
      }
    }
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
  }, [client]);

  if (!dose) return null;
  const close = (run: Promise<unknown>) => {
    setDose(null);
    void run.catch(() => undefined); // the dose stays in the list and can be answered there
  };
  return (
    <Overlay>
      <div className="fixed inset-x-3 bottom-4 z-[65] mx-auto max-w-md">
        <div role="alertdialog" aria-labelledby="dose-alert-title" aria-describedby="dose-alert-body" data-testid="dose-alert" className="sh-modal-in rounded-3xl border-2 border-primary bg-card p-5 shadow-2xl">
          <div className="flex items-center gap-4">
            <span className="sh-float flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><Pill className="h-7 w-7" aria-hidden="true" /></span>
            <div className="min-w-0" id="dose-alert-body">
              <h2 id="dose-alert-title" className="text-sm font-bold text-primary">{t('alert.title')} · <span className="clinical-num">{cairoFormat(locale).time(dose.due_at)}</span></h2>
              <p className="text-lg font-extrabold text-foreground"><bdi>{dose.name}</bdi></p>
              <p className="text-sm text-muted-foreground"><bdi>{dose.dose}</bdi></p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" data-testid="alert-taken" className={`${BTN_PRIMARY} flex-1`} onClick={() => close(recordDose(client, dose, 'taken'))}>
              <Check className="h-5 w-5" aria-hidden="true" />
              {t('taken')}
            </button>
            <button type="button" data-testid="alert-snooze" className={`${BTN_SECONDARY} flex-1`} onClick={() => close(snoozeDose(client, dose, dose.snooze_minutes))}>
              <AlarmClock className="h-5 w-5" aria-hidden="true" />
              {t('snooze')}
            </button>
            <button type="button" className={BTN_SECONDARY} onClick={() => close(recordDose(client, dose, 'skipped'))}>{t('skip')}</button>
          </div>
        </div>
      </div>
    </Overlay>
  );
}
