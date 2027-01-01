'use client';

import type { DoseDto, MedicationScheduleDto, RefDrugsResponseSchema } from '@smarthealth/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, BellRing, Check, Clock, Coins, Pill, Plus, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Adherence } from '@/components/medicines/Adherence';
import { PermissionNote } from '@/components/medicines/PermissionNote';
import { TimesEditor } from '@/components/medicines/TimesEditor';
import { useFormat } from '@/components/patient/patient-api';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';
import { cairoFormat } from '@/lib/cairo';
import { recordDose, snoozeDose } from '@/lib/reminders/answer';

type Drugs = z.infer<typeof RefDrugsResponseSchema>;
type Drug = Drugs['data'][number];
const BASE = '/v1/patients/me';

function useRefresh() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['doses'] });
    void qc.invalidateQueries({ queryKey: ['medication-schedules'] });
    void qc.invalidateQueries({ queryKey: ['adherence'] });
  };
}

const fetchDoses = () => apiFetch<{ data: DoseDto[] }>(`${BASE}/doses`).then((r) => r.data);
const useDoses = () => useQuery({ queryKey: ['doses'], queryFn: fetchDoses, refetchInterval: 60_000 });
const useSchedules = () =>
  useQuery({
    queryKey: ['medication-schedules'],
    queryFn: () => apiFetch<{ data: MedicationScheduleDto[] }>(`${BASE}/medication-schedules`).then((r) => r.data),
  });

function TodayDoses() {
  const t = useTranslations('patientPortal.medicines');
  const fmt = cairoFormat(useLocale());
  const client = useQueryClient();
  const doses = useDoses();
  const schedules = useSchedules();
  const [queued, setQueued] = useState(false);
  const record = useMutation({
    mutationFn: ({ dose, status }: { dose: DoseDto; status: 'taken' | 'skipped' | null }) => recordDose(client, dose, status),
    onSuccess: setQueued,
  });
  const snooze = useMutation({
    mutationFn: (dose: DoseDto) => snoozeDose(client, dose, schedules.data?.find((s) => s.id === dose.schedule_id)?.snooze_minutes ?? 10),
  });

  return (
    <Section icon={Pill} title={t('today')} testId="today-doses">
      {doses.error ?? record.error ? <ProblemAlert error={doses.error ?? record.error} className="mb-3" /> : null}
      {queued ? <p role="status" className="mb-3 rounded-xl bg-warning-surface p-3 text-sm font-semibold text-warning">{t('queued')}</p> : null}
      {doses.isLoading ? <SkeletonRows shape="rx" /> : null}
      {doses.data?.length === 0 ? <Muted>{t('noDoses')}</Muted> : null}
      <ul className="space-y-3">
        {doses.data?.map((d, i) => {
          const answered = d.status === 'taken' || d.status === 'skipped';
          const later = !answered && d.snoozed_until && Date.parse(d.snoozed_until) > Date.now() ? d.snoozed_until : null;
          const busy = record.isPending || snooze.isPending;
          return (
            <li key={`${d.schedule_id}${d.due_at}`} data-testid="dose" data-status={d.status} style={{ animationDelay: `${i * 60}ms` }} className="sh-bento-enter flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-background p-4">
              <div className="min-w-0 flex-1 basis-40">
                <p className="font-bold text-foreground"><bdi>{d.name}</bdi></p>
                <p className="text-sm text-muted-foreground">
                  <span className="clinical-num font-semibold text-foreground">{fmt.time(d.due_at)}</span> · <bdi>{d.dose}</bdi>
                </p>
                <p className={`text-xs font-bold ${d.status === 'taken' ? 'text-success' : d.status === 'missed' ? 'text-warning' : 'text-muted-foreground'}`}>
                  {later ? t('snoozed', { time: fmt.time(later) }) : t(`status.${d.status}`)}
                </p>
              </div>
              {answered ? (
                <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={() => record.mutate({ dose: d, status: null })}>{t('undo')}</button>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button type="button" data-testid="dose-taken" className={BTN_PRIMARY} disabled={busy} onClick={() => record.mutate({ dose: d, status: 'taken' })}>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    {t('taken')}
                  </button>
                  <button type="button" data-testid="dose-snooze" className={BTN_SECONDARY} disabled={busy} onClick={() => snooze.mutate(d)}>
                    <AlarmClock className="h-4 w-4" aria-hidden="true" />
                    {t('snooze')}
                  </button>
                  <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={() => record.mutate({ dose: d, status: 'skipped' })}>{t('skip')}</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/** Switch, exact times, and how long "later" is, for one medicine. */
function ReminderSettings({ s }: { s: MedicationScheduleDto }) {
  const t = useTranslations('patientPortal.medicines');
  const refresh = useRefresh();
  const [editing, setEditing] = useState(false);
  const [times, setTimes] = useState(s.times);
  const patch = useMutation({
    mutationFn: (body: Partial<Pick<MedicationScheduleDto, 'times' | 'remind' | 'snooze_minutes'>>) =>
      apiFetch(`${BASE}/medication-schedules/${s.id}`, { method: 'PATCH', body }),
    onSuccess: refresh,
  });
  return (
    <div className="mt-3 space-y-3">
      {patch.error ? <ProblemAlert error={patch.error} /> : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          role="switch"
          aria-checked={s.remind}
          aria-label={t('remindFor', { name: s.name })}
          data-testid="reminder-switch"
          disabled={patch.isPending || !s.active}
          onClick={() => patch.mutate({ remind: !s.remind })}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-foreground disabled:opacity-60"
        >
          <span aria-hidden="true" className={`flex h-7 w-12 items-center rounded-full border p-0.5 ${s.remind ? 'justify-end border-primary bg-primary' : 'justify-start border-input bg-muted'}`}>
            <span className={`h-5 w-5 rounded-full ${s.remind ? 'bg-primary-foreground' : 'bg-muted-foreground'}`} />
          </span>
          {t('remind')}
        </button>
        <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          {t('snoozeFor')}
          <select data-testid="snooze-minutes" value={s.snooze_minutes} disabled={patch.isPending} onChange={(e) => patch.mutate({ snooze_minutes: Number(e.target.value) })} className={`${FIELD} w-auto`}>
            {[...new Set([5, 10, 15, 30, 60, s.snooze_minutes])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{t('minutes', { n })}</option>)}
          </select>
        </label>
      </div>
      {editing ? (
        <form
          data-testid="times-form"
          className="space-y-3 rounded-xl border border-border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            patch.mutate({ times: [...new Set(times)].sort() }, { onSuccess: () => setEditing(false) });
          }}
        >
          <TimesEditor times={times} onChange={setTimes} />
          <button type="submit" data-testid="save-times" className={BTN_PRIMARY} disabled={patch.isPending}>{t('saveTimes')}</button>
        </form>
      ) : (
        <button type="button" data-testid="edit-times" className={BTN_SECONDARY} onClick={() => { setTimes(s.times); setEditing(true); }}>
          <Clock className="h-4 w-4" aria-hidden="true" />
          {t('edit')}
        </button>
      )}
    </div>
  );
}

function AddReminder({ onDone }: { onDone: () => void }) {
  const t = useTranslations('patientPortal.medicines');
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [times, setTimes] = useState(['09:00']);
  const [until, setUntil] = useState('');
  const add = useMutation({
    mutationFn: () =>
      apiFetch(`${BASE}/medication-schedules`, {
        method: 'POST',
        body: { name: name.trim(), dose: dose.trim(), times: [...new Set(times)], end_date: until || null },
      }),
    onSuccess: onDone,
  });
  return (
    <form
      data-testid="reminder-form"
      className="mb-4 space-y-4 rounded-2xl border border-border bg-background p-4"
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-foreground">
          {t('name')}
          <input name="medicine" required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={`${FIELD} mt-1`} />
        </label>
        <label className="text-sm font-semibold text-foreground">
          {t('dose')}
          <input name="dose" required maxLength={120} placeholder={t('dosePlaceholder')} value={dose} onChange={(e) => setDose(e.target.value)} className={`${FIELD} mt-1`} />
        </label>
      </div>
      <TimesEditor times={times} onChange={setTimes} />
      <label className="block text-sm font-semibold text-foreground sm:max-w-xs">
        {t('until')}
        <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} className={`${FIELD} mt-1`} />
      </label>
      {add.error ? <ProblemAlert error={add.error} /> : null}
      <button type="submit" className={BTN_PRIMARY} disabled={add.isPending}>{t('save')}</button>
    </form>
  );
}

function Reminders() {
  const t = useTranslations('patientPortal.medicines');
  const { date } = useFormat();
  const refresh = useRefresh();
  const [adding, setAdding] = useState(false);
  const list = useSchedules();
  const change = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean | null }) =>
      apiFetch(`${BASE}/medication-schedules/${id}`, active === null ? { method: 'DELETE' } : { method: 'PATCH', body: { active } }),
    onSuccess: refresh,
  });
  return (
    <Section
      icon={BellRing}
      title={t('mine')}
      testId="reminders"
      action={
        <button type="button" data-testid="reminder-add" className={BTN_SECONDARY} aria-expanded={adding} onClick={() => setAdding(!adding)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('add')}
        </button>
      }
    >
      {adding ? (
        <AddReminder
          onDone={() => {
            setAdding(false);
            refresh();
          }}
        />
      ) : null}
      {list.error ?? change.error ? <ProblemAlert error={list.error ?? change.error} className="mb-3" /> : null}
      {list.isLoading ? <SkeletonRows rows={2} /> : null}
      {list.data?.length === 0 ? <Muted>{t('noSchedules')}</Muted> : null}
      <ul className="space-y-3">
        {list.data?.map((s) => (
          <li key={s.id} data-testid="reminder" className={`rounded-2xl border border-border bg-background p-4 ${s.active ? '' : 'opacity-60'}`}>
            <p className="font-bold text-foreground"><bdi>{s.name}</bdi></p>
            <p className="text-sm text-muted-foreground">
              <bdi>{s.dose}</bdi> · <bdi className="clinical-num">{s.times.join(' · ')}</bdi>
              {s.end_date ? ` · ${t('ends', { date: date(s.end_date) })}` : ''}
            </p>
            {s.from_prescription ? <p className="text-xs font-semibold text-primary">{t('fromRx')}</p> : null}
            <ReminderSettings s={s} />
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={BTN_SECONDARY} disabled={change.isPending} onClick={() => change.mutate({ id: s.id, active: !s.active })}>{t(s.active ? 'pause' : 'resume')}</button>
              <button type="button" className={BTN_DANGER} disabled={change.isPending} onClick={() => change.mutate({ id: s.id, active: null })}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {t('delete')}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function DrugRow({ d, children }: { d: Drug; children?: React.ReactNode }) {
  const t = useTranslations('patientPortal.medicines');
  const { ar } = useFormat();
  return (
    <li data-testid="drug" className="rounded-2xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-48">
          <p className="font-bold text-foreground"><bdi>{d.brand_name}</bdi></p>
          {ar && d.brand_name_ar !== d.brand_name ? <p className="text-sm text-foreground">{d.brand_name_ar}</p> : null}
          <p className="text-sm text-muted-foreground"><bdi>{d.ingredients.map((i) => i.name).join(' + ')}</bdi></p>
          {d.manufacturer ? <p className="text-xs text-muted-foreground"><bdi>{d.manufacturer}</bdi></p> : null}
        </div>
        <p data-testid="price" className="clinical-num text-base font-extrabold text-primary">{d.price_egp ? t('price', { price: d.price_egp }) : t('noPrice')}</p>
      </div>
      <p className="mt-1 flex flex-wrap gap-x-3 text-xs font-semibold">
        {d.on_market ? null : <span className="text-destructive">{t('offMarket')}</span>}
        {d.requires_prescription ? <span className="text-warning">{t('needsRx')}</span> : null}
      </p>
      {children}
    </li>
  );
}

function Alternatives({ id }: { id: string }) {
  const t = useTranslations('patientPortal.medicines');
  const alts = useQuery({ queryKey: ['alternatives', id], queryFn: () => apiFetch<Drugs>(`/v1/ref/drugs?equivalent_to=${id}&limit=20`) });
  if (alts.error) return <ProblemAlert error={alts.error} className="mt-3" />;
  if (alts.isLoading) return <SkeletonRows rows={1} />;
  return alts.data?.data.length === 0 ? (
    <div className="mt-3"><Muted>{t('noAlternatives')}</Muted></div>
  ) : (
    <>
      <p className="mt-3 text-xs text-muted-foreground">{t('swapNote')}</p>
      <ul className="mt-2 space-y-2">{alts.data?.data.map((d) => <DrugRow key={d.id} d={d} />)}</ul>
    </>
  );
}

function Prices() {
  const t = useTranslations('patientPortal.medicines');
  const { date } = useFormat();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const id = window.setTimeout(() => setQuery(text.trim()), 300);
    return () => window.clearTimeout(id);
  }, [text]);
  const drugs = useQuery({
    queryKey: ['drug-prices', query],
    enabled: query.length >= 2,
    queryFn: () => apiFetch<Drugs>(`/v1/ref/drugs?query=${encodeURIComponent(query)}&limit=10`),
  });
  return (
    <Section icon={Coins} title={t('prices')} testId="drug-prices">
      <input type="search" data-testid="drug-query" aria-label={t('search')} placeholder={t('search')} value={text} onChange={(e) => setText(e.target.value)} className={`${FIELD} mb-4`} />
      {drugs.error ? <ProblemAlert error={drugs.error} /> : null}
      {drugs.isLoading ? <SkeletonRows /> : null}
      {drugs.data?.data.length === 0 ? <Muted>{t('noResults')}</Muted> : null}
      <ul className="space-y-3">
        {drugs.data?.data.map((d) => (
          <DrugRow key={d.id} d={d}>
            {open === d.id ? (
              <Alternatives id={d.id} />
            ) : (
              <button type="button" data-testid="show-alternatives" className={`${BTN_SECONDARY} mt-3`} onClick={() => setOpen(d.id)}>{t('alternatives')}</button>
            )}
          </DrugRow>
        ))}
      </ul>
      {drugs.data ? <p className="mt-4 text-xs leading-6 text-muted-foreground">{t('priceNote', { date: date(drugs.data.prices_as_of) })}</p> : null}
    </Section>
  );
}

export default function PatientMedicinesPage() {
  const doses = useDoses();
  return (
    <div className="mx-auto grid max-w-6xl items-start gap-5 lg:grid-cols-2">
      <div className="space-y-5">
        <PermissionNote />
        <Adherence doses={doses.data} />
        <TodayDoses />
        <Reminders />
      </div>
      <Prices />
    </div>
  );
}
