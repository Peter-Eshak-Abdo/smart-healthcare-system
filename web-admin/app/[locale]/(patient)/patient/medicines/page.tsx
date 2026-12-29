'use client';

import type { DoseDto, MedicationScheduleDto, RefDrugsResponseSchema } from '@smarthealth/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, Check, Coins, Pill, Plus, Trash2, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { useFormat } from '@/components/patient/patient-api';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';
import { cairoFormat } from '@/lib/cairo';

type Drugs = z.infer<typeof RefDrugsResponseSchema>;
type Drug = Drugs['data'][number];
const BASE = '/v1/patients/me';

function useRefresh() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['doses'] });
    void qc.invalidateQueries({ queryKey: ['medication-schedules'] });
  };
}

function TodayDoses() {
  const t = useTranslations('patientPortal.medicines');
  const fmt = cairoFormat(useLocale());
  const refresh = useRefresh();
  const doses = useQuery({
    queryKey: ['doses'],
    queryFn: () => apiFetch<{ data: DoseDto[] }>(`${BASE}/doses`).then((r) => r.data),
    refetchInterval: 60_000,
  });
  const record = useMutation({
    mutationFn: ({ dose, status }: { dose: DoseDto; status: 'taken' | 'skipped' | null }) =>
      apiFetch(`${BASE}/doses`, { method: 'PUT', body: { schedule_id: dose.schedule_id, due_at: dose.due_at, status } }),
    onSuccess: refresh,
  });

  return (
    <Section icon={Pill} title={t('today')} testId="today-doses">
      {doses.error ?? record.error ? <ProblemAlert error={doses.error ?? record.error} className="mb-3" /> : null}
      {doses.isLoading ? <SkeletonRows /> : null}
      {doses.data?.length === 0 ? <Muted>{t('noDoses')}</Muted> : null}
      <ul className="space-y-3">
        {doses.data?.map((d) => {
          const answered = d.status === 'taken' || d.status === 'skipped';
          return (
            <li key={`${d.schedule_id}${d.due_at}`} data-testid="dose" data-status={d.status} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-background p-4">
              <div className="min-w-0 flex-1 basis-40">
                <p className="font-bold text-foreground"><bdi>{d.name}</bdi></p>
                <p className="text-sm text-muted-foreground">
                  <span className="clinical-num font-semibold text-foreground">{fmt.time(d.due_at)}</span> · <bdi>{d.dose}</bdi>
                </p>
                <p className={`text-xs font-bold ${d.status === 'taken' ? 'text-success' : d.status === 'missed' ? 'text-warning' : 'text-muted-foreground'}`}>{t(`status.${d.status}`)}</p>
              </div>
              {answered ? (
                <button type="button" className={BTN_SECONDARY} disabled={record.isPending} onClick={() => record.mutate({ dose: d, status: null })}>{t('undo')}</button>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button type="button" data-testid="dose-taken" className={BTN_PRIMARY} disabled={record.isPending} onClick={() => record.mutate({ dose: d, status: 'taken' })}>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    {t('taken')}
                  </button>
                  <button type="button" className={BTN_SECONDARY} disabled={record.isPending} onClick={() => record.mutate({ dose: d, status: 'skipped' })}>{t('skip')}</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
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
      <fieldset>
        <legend className="text-sm font-semibold text-foreground">{t('times')}</legend>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {times.map((time, i) => (
            <span key={i} className="inline-flex items-center gap-1">
              <input type="time" required aria-label={t('times')} value={time} onChange={(e) => setTimes(times.map((x, n) => (n === i ? e.target.value : x)))} className={`${FIELD} clinical-num w-32`} />
              {times.length > 1 ? (
                <button type="button" aria-label={t('removeTime', { time })} className="flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted" onClick={() => setTimes(times.filter((_, n) => n !== i))}>
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </span>
          ))}
          {times.length < 8 ? (
            <button type="button" className={BTN_SECONDARY} onClick={() => setTimes([...times, '21:00'])}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('addTime')}
            </button>
          ) : null}
        </div>
      </fieldset>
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
  const list = useQuery({
    queryKey: ['medication-schedules'],
    queryFn: () => apiFetch<{ data: MedicationScheduleDto[] }>(`${BASE}/medication-schedules`).then((r) => r.data),
  });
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
  return (
    <div className="mx-auto grid max-w-6xl items-start gap-5 lg:grid-cols-2">
      <div className="space-y-5">
        <TodayDoses />
        <Reminders />
      </div>
      <Prices />
    </div>
  );
}
