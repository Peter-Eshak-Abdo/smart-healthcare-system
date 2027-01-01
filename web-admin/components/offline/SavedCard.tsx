'use client';

import type { DoseDto, MedicationScheduleDto, MeResponse } from '@smarthealth/contracts';
import { AlertTriangle, Check, Droplets, HeartPulse, IdCard, Phone, Pill, ReceiptText } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { BTN_SECONDARY } from '@/components/common/controls';
import { type Contact, type CriticalInfo, type RxSummary, useFormat } from '@/components/patient/patient-api';
import { HoloLoader } from '@/components/skeletons/HoloSkeleton';
import { queueDose, queuedDoses, type QueuedDose } from '@/lib/offline/dose-queue';
import { load, type Saved } from '@/lib/offline/vault';
import { dosesOnDay } from '@/lib/reminders/plan';

/** Reads one saved page; undefined while reading, null when there is none. */
function useSaved<T>(path: string): Saved<T> | null | undefined {
  const [saved, setSaved] = useState<Saved<T> | null>();
  useEffect(() => void load<T>(path).then(setSaved), [path]);
  return saved;
}

function Part({ icon: Icon, title, children }: { icon: typeof Pill; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-background p-4">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-foreground">
        <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
        {title}
      </h3>
      {children}
    </section>
  );
}

export function SavedCard() {
  const t = useTranslations('hub.card');
  const whole = useTranslations('card')('title');
  const prefix = useLocale() === 'en' ? '/en' : '';
  const f = useFormat();
  const me = useSaved<MeResponse>('/v1/me');
  const info = useSaved<CriticalInfo>('/v1/patients/me/critical-info');
  const rx = useSaved<{ data: RxSummary[] }>('/v1/patients/me/prescriptions?limit=50');
  const contacts = useSaved<{ data: Contact[] }>('/v1/patients/me/emergency-contacts');
  if (info === undefined || me === undefined) return <HoloLoader shape="card" />;
  // A whole page, so that it also opens without internet (public/sw.js keeps it).
  const open = <a href={`${prefix}/emergency-card`} data-testid="open-card" className={`${BTN_SECONDARY} w-full`}><IdCard className="h-4 w-4" aria-hidden="true" />{whole}</a>;
  if (!info) return <div className="space-y-3"><p data-testid="saved-card-empty" className="rounded-2xl border border-dashed border-border p-8 text-center text-muted-foreground">{t('empty')}</p>{open}</div>;
  const c = info.value;
  const none = <p className="text-sm text-muted-foreground">{t('none')}</p>;
  const waiting = (rx?.value.data ?? []).filter((r) => r.status === 'pending' || r.status === 'partially_dispensed');
  return (
    <div className="space-y-3" data-testid="saved-card">
      {open}
      <div className="sh-holo flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
        <div className="min-w-0">
          <p className="font-display text-xl font-bold text-foreground">{me?.value.full_name}</p>
          <p className="text-sm text-muted-foreground"><bdi className="clinical-num">{me?.value.patient?.mrn}</bdi></p>
        </div>
        <p className="flex items-center gap-2 text-destructive">
          <Droplets className="h-5 w-5" aria-hidden="true" />
          <span className="text-sm">{t('blood')}</span>
          <bdi className="clinical-num text-2xl font-extrabold">{c.blood_type.value === 'unknown' ? t('unknown') : c.blood_type.value}</bdi>
        </p>
      </div>
      <Part icon={AlertTriangle} title={t('allergies')}>
        {c.allergies.length === 0 ? none : (
          <ul className="flex flex-wrap gap-2">
            {c.allergies.map((a) => (
              <li key={a.id} className="rounded-full border border-destructive/50 bg-danger-surface px-3 py-1 text-sm font-semibold text-destructive">{f.name(a.allergen?.name) || a.free_text}</li>
            ))}
          </ul>
        )}
      </Part>
      <div className="grid gap-3 sm:grid-cols-2">
        <Part icon={HeartPulse} title={t('conditions')}>
          {c.chronic_conditions.length === 0 ? none : <ul className="list-disc space-y-1 ps-5 text-sm">{c.chronic_conditions.map((x) => <li key={x.id}>{f.name(x.name)}</li>)}</ul>}
        </Part>
        <Part icon={Pill} title={t('medicines')}>
          {c.current_medications.length === 0 ? none : (
            <ul className="list-disc space-y-1 ps-5 text-sm">{c.current_medications.map((m, i) => <li key={i}><bdi>{m.drug.display}</bdi></li>)}</ul>
          )}
        </Part>
        {waiting.length > 0 ? (
          <Part icon={ReceiptText} title={t('prescriptions')}>
            <ul className="space-y-1 text-sm">{waiting.map((r) => <li key={r.id}><bdi className="clinical-num font-semibold">{r.rx_number}</bdi> · {r.doctor.name}</li>)}</ul>
          </Part>
        ) : null}
        {contacts?.value.data.length ? (
          <Part icon={Phone} title={t('contacts')}>
            <ul className="space-y-2 text-sm">
              {contacts.value.data.map((x) => (
                <li key={x.id}><a className="font-semibold text-primary underline" href={`tel:${x.phone}`}>{x.full_name} <bdi dir="ltr">{x.phone}</bdi></a></li>
              ))}
            </ul>
          </Part>
        ) : null}
      </div>
      <p className="text-center text-xs text-muted-foreground">{t('saved', { time: f.dateTime(new Date(info.at).toISOString()) })}</p>
    </div>
  );
}

export function SavedMedicines() {
  const t = useTranslations('hub.meds');
  const f = useFormat();
  const plans = useSaved<{ data: MedicationScheduleDto[] }>('/v1/patients/me/medication-schedules');
  const answered = useSaved<{ data: DoseDto[] }>('/v1/patients/me/doses');
  const [queue, setQueue] = useState<QueuedDose[]>([]);
  useEffect(() => void queuedDoses().then(setQueue), []);
  if (plans === undefined) return <HoloLoader shape="list" />;
  const doses = dosesOnDay(plans?.value.data ?? []);
  if (doses.length === 0) return <p className="rounded-2xl border border-dashed border-border p-8 text-center text-muted-foreground">{t('empty')}</p>;
  const take = async (d: { schedule_id: string; due_at: string }) => {
    await queueDose({ schedule_id: d.schedule_id, due_at: d.due_at, status: 'taken' });
    setQueue(await queuedDoses());
  };
  return (
    <ul className="space-y-3" data-testid="saved-medicines">
      {doses.map((d) => {
        const mine = (x: { schedule_id: string; due_at: string }) => x.schedule_id === d.schedule_id && x.due_at === d.due_at;
        const queued = queue.some((q) => mine(q) && q.status === 'taken');
        const taken = queued || answered?.value.data.some((x) => mine(x) && x.status === 'taken');
        return (
          <li key={d.schedule_id + d.due_at} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-background p-4">
            <div className="min-w-0 flex-1">
              <p className="font-bold text-foreground"><bdi>{d.name}</bdi></p>
              <p className="text-sm text-muted-foreground">{f.dateTime(d.due_at)} · <bdi>{d.dose}</bdi></p>
              {queued ? <p className="text-xs font-semibold text-success">{t('queued')}</p> : null}
            </div>
            <button type="button" className={BTN_SECONDARY} disabled={taken} onClick={() => void take(d)}>
              <Check className="h-4 w-4" aria-hidden="true" />
              {t('taken')}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
