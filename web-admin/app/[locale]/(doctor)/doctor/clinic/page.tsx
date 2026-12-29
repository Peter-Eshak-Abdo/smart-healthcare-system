'use client';

import type { DoctorAppointmentDto, DoctorDayResponseSchema, DoctorScheduleInput, DoctorScheduleResponseSchema } from '@smarthealth/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Clock, FolderOpen, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { z } from 'zod';
import { StatusChip } from '@/components/appointments/StatusChip';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';
import { cairoDate, cairoFormat } from '@/lib/cairo';

type Day = z.infer<typeof DoctorDayResponseSchema>;
type Schedule = z.infer<typeof DoctorScheduleResponseSchema>;
type NextStatus = 'checked_in' | 'in_consultation' | 'completed' | 'no_show' | 'cancelled';

const ACTIONS: Partial<Record<DoctorAppointmentDto['status'], Array<[NextStatus, string, string]>>> = {
  booked: [
    ['checked_in', 'checkIn', BTN_PRIMARY],
    ['no_show', 'noShow', BTN_SECONDARY],
    ['cancelled', 'cancel', BTN_DANGER],
  ],
  checked_in: [
    ['in_consultation', 'start', BTN_PRIMARY],
    ['no_show', 'noShow', BTN_SECONDARY],
  ],
  in_consultation: [['completed', 'complete', BTN_PRIMARY]],
};

/** Waiting patients first, in order of arrival; then the rest by time. */
const RANK: Record<DoctorAppointmentDto['status'], number> = { in_consultation: 0, checked_in: 1, booked: 2, completed: 3, no_show: 4, cancelled: 5 };
const byQueue = (a: DoctorAppointmentDto, b: DoctorAppointmentDto) =>
  RANK[a.status] - RANK[b.status] || (a.queue_number ?? 0) - (b.queue_number ?? 0) || a.starts_at.localeCompare(b.starts_at);

function DayList() {
  const t = useTranslations('doctor.clinic');
  const locale = useLocale();
  const fmt = cairoFormat(locale);
  const qc = useQueryClient();
  const today = cairoDate();
  const [date, setDate] = useState(today);
  const day = useQuery({
    queryKey: ['clinic-day', date],
    queryFn: () => apiFetch<Day>(`/v1/doctor/appointments?date=${date}`),
    refetchInterval: 30_000,
  });
  const move = useMutation({
    mutationFn: ({ id, status }: { id: string; status: NextStatus }) =>
      apiFetch(`/v1/doctor/appointments/${id}/status`, { method: 'POST', body: { status } }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['clinic-day'] }),
  });
  const rows = [...(day.data?.data ?? [])].sort(byQueue);
  const now = new Date().toISOString();

  return (
    <Section
      icon={CalendarDays}
      title={t('title')}
      testId="clinic-day"
      action={<input type="date" aria-label={t('day')} value={date} onChange={(e) => setDate(e.target.value || today)} className={`${FIELD} w-40`} />}
    >
      <p className="mb-3 text-sm font-semibold text-primary">{t('waiting', { n: rows.filter((a) => a.status === 'checked_in').length })}</p>
      {day.error ?? move.error ? <ProblemAlert error={day.error ?? move.error} className="mb-3" /> : null}
      {day.isLoading ? <SkeletonRows /> : null}
      {day.data && rows.length === 0 ? <Muted>{t('empty')}</Muted> : null}
      <ul className="space-y-3">
        {rows.map((a) => (
          <li key={a.id} data-testid="clinic-row" data-status={a.status} className="rounded-2xl border border-border bg-background p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-foreground">{a.patient.full_name}</p>
                <p className="clinical-num text-sm text-muted-foreground">
                  {fmt.time(a.starts_at)}
                  {a.queue_number ? ` · ${t('number', { n: a.queue_number })}` : ''}
                </p>
              </div>
              <StatusChip status={a.status} />
            </div>
            {a.reason ? <p className="mt-2 text-sm text-foreground">{a.reason}</p> : null}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {(ACTIONS[a.status] ?? [])
                .filter(([next]) => next === 'cancelled' || (date === today && (next !== 'no_show' || a.starts_at <= now)))
                .map(([next, label, style]) => (
                  <button key={next} type="button" data-testid={`clinic-${next}`} className={style} disabled={move.isPending} onClick={() => move.mutate({ id: a.id, status: next })}>
                    {t(label as 'start')}
                  </button>
                ))}
              {a.status === 'in_consultation' && a.record_open ? (
                <Link data-testid="open-record" className={BTN_SECONDARY} href={`${locale === 'en' ? '/en' : ''}/doctor/patients/${a.patient.id}` as never}>
                  <FolderOpen className="h-4 w-4" aria-hidden="true" />
                  {t('openRecord')}
                </Link>
              ) : null}
              {a.status === 'in_consultation' && !a.record_open ? <Muted>{t('noRecord')}</Muted> : null}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function HoursForm({ data }: { data: Schedule }) {
  const t = useTranslations('doctor.clinic');
  const qc = useQueryClient();
  const [form, setForm] = useState<DoctorScheduleInput>(
    data.schedule ?? {
      facility_id: data.facilities[0]?.id ?? '',
      accepting_bookings: true,
      slot_minutes: 20,
      fee_egp: 300,
      weekly: [0, 1, 2, 3, 4].map((weekday) => ({ weekday, start: '17:00', end: '21:00' })),
      closed_dates: [],
    },
  );
  const set = (patch: Partial<DoctorScheduleInput>) => setForm({ ...form, ...patch });
  const setWindow = (i: number, patch: object) => set({ weekly: form.weekly.map((w, n) => (n === i ? { ...w, ...patch } : w)) });
  const save = useMutation({
    mutationFn: () => apiFetch<Schedule>('/v1/doctor/schedule', { method: 'PUT', body: form }),
    onSuccess: (res) => qc.setQueryData(['doctor-schedule'], res),
  });
  const conflicts = data.conflicting_appointments;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-foreground">
        <input type="checkbox" className="h-5 w-5" checked={form.accepting_bookings} onChange={(e) => set({ accepting_bookings: e.target.checked })} />
        {t('accepting')}
      </label>
      <label className="block text-sm font-semibold text-foreground">
        {t('facility')}
        <select value={form.facility_id} onChange={(e) => set({ facility_id: e.target.value })} className={`${FIELD} mt-1`}>
          {data.facilities.map((f) => (
            <option key={f.id} value={f.id}>{f.name}</option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold text-foreground">
          {t('slot')}
          <input type="number" min={10} max={60} step={5} required value={form.slot_minutes} onChange={(e) => set({ slot_minutes: e.target.valueAsNumber })} className={`${FIELD} mt-1`} />
        </label>
        <label className="text-sm font-semibold text-foreground">
          {t('fee')}
          <input type="number" min={0} max={10000} required value={form.fee_egp} onChange={(e) => set({ fee_egp: e.target.valueAsNumber })} className={`${FIELD} mt-1`} />
        </label>
      </div>
      <ul className="space-y-2">
        {form.weekly.map((w, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <select aria-label={t('day')} value={w.weekday} onChange={(e) => setWindow(i, { weekday: Number(e.target.value) })} className={`${FIELD} w-32 flex-1`}>
              {(['0', '1', '2', '3', '4', '5', '6'] as const).map((d) => (
                <option key={d} value={d}>{t(`days.${d}`)}</option>
              ))}
            </select>
            <input type="time" required aria-label={t('from')} value={w.start} onChange={(e) => setWindow(i, { start: e.target.value })} className={`${FIELD} clinical-num w-28`} />
            <input type="time" required aria-label={t('to')} value={w.end} onChange={(e) => setWindow(i, { end: e.target.value })} className={`${FIELD} clinical-num w-28`} />
            <button type="button" aria-label={t('remove')} className="flex h-11 w-11 items-center justify-center rounded-xl text-destructive hover:bg-danger-surface" onClick={() => set({ weekly: form.weekly.filter((_, n) => n !== i) })}>
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className={BTN_SECONDARY} onClick={() => set({ weekly: [...form.weekly, { weekday: 6, start: '10:00', end: '14:00' }] })}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('addWindow')}
      </button>
      <div>
        <label className="text-sm font-semibold text-foreground">
          {t('addClosed')}
          <input
            type="date"
            min={cairoDate()}
            value=""
            onChange={(e) => e.target.value && set({ closed_dates: [...new Set([...form.closed_dates, e.target.value])].sort() })}
            className={`${FIELD} mt-1`}
          />
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          {form.closed_dates.map((d) => (
            <button key={d} type="button" aria-label={`${t('remove')} ${d}`} className={`${BTN_SECONDARY} clinical-num`} onClick={() => set({ closed_dates: form.closed_dates.filter((x) => x !== d) })}>
              {d}
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
      {conflicts > 0 ? <p role="alert" className="rounded-xl bg-warning-surface p-3 text-sm font-semibold text-foreground">{t('conflicts', { n: conflicts })}</p> : null}
      {save.error ? <ProblemAlert error={save.error} /> : null}
      <button type="submit" data-testid="save-hours" className={BTN_PRIMARY} disabled={save.isPending}>{t('save')}</button>
      <p role="status" className="min-h-5 text-sm font-semibold text-success">{save.isSuccess ? t('saved') : null}</p>
    </form>
  );
}

export default function DoctorClinicPage() {
  const t = useTranslations('doctor.clinic');
  const schedule = useQuery({ queryKey: ['doctor-schedule'], queryFn: () => apiFetch<Schedule>('/v1/doctor/schedule') });
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[3fr_2fr]">
      <DayList />
      <Section icon={Clock} title={t('hours')} testId="clinic-hours">
        {schedule.error ? <ProblemAlert error={schedule.error} onRetry={() => void schedule.refetch()} /> : null}
        {schedule.isLoading ? <SkeletonRows /> : null}
        {schedule.data?.facilities.length === 0 ? <Muted>{t('noFacility')}</Muted> : null}
        {schedule.data && schedule.data.facilities.length > 0 ? <HoursForm data={schedule.data} /> : null}
      </Section>
    </div>
  );
}
