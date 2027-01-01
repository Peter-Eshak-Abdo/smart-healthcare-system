'use client';

import type { AppointmentDto } from '@smarthealth/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, CreditCard } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { BookDoctor } from '@/components/appointments/BookDoctor';
import { SlotPicker } from '@/components/appointments/SlotPicker';
import { StatusChip } from '@/components/appointments/StatusChip';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { LiveQueue } from '@/components/appointments/LiveQueue';
import { VisitType } from '@/components/appointments/VisitType';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { PayChip } from '@/components/pay/labels';
import { apiFetch } from '@/lib/api/client';
import { cairoDate, cairoFormat } from '@/lib/cairo';

const ACTIVE = new Set(['booked', 'checked_in', 'in_consultation']);

function AppointmentCard({ a, onChanged }: { a: AppointmentDto; onChanged: (message: string | null) => void }) {
  const t = useTranslations('patientPortal.appointments');
  const locale = useLocale();
  const fmt = cairoFormat(locale);
  const [asking, setAsking] = useState<'cancel' | 'move' | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const act = useMutation({
    mutationFn: ({ path, body = {} }: { path: 'cancel' | 'check-in' | 'reschedule'; body?: object }) =>
      apiFetch(`/v1/appointments/${a.id}/${path}`, { method: 'POST', body }),
    onSuccess: (_res, { path }) => {
      setAsking(null);
      onChanged(path === 'reschedule' ? t('moved') : null);
    },
  });
  const isToday = cairoDate(new Date(a.starts_at)) === cairoDate();

  return (
    <li data-testid="appointment" className="rounded-2xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-foreground">{a.doctor.full_name}</p>
          <p className="text-sm text-muted-foreground">{[a.facility.name, a.facility.address].filter(Boolean).join(' · ')}</p>
        </div>
        <StatusChip status={a.status} />
      </div>
      <p className="mt-2 text-sm font-semibold text-foreground">
        {fmt.day(a.starts_at)} · <span className="clinical-num">{fmt.time(a.starts_at)}</span> · {t('fee', { fee: a.fee_egp })}
      </p>
      {a.queue_number && ACTIVE.has(a.status) ? (
        <p data-testid="queue" className="mt-2 text-base font-extrabold text-primary">
          {t('queue', { n: a.queue_number })}
          {a.ahead_of_you !== null ? ` · ${t('ahead', { n: a.ahead_of_you })}` : ''}
        </p>
      ) : null}
      {ACTIVE.has(a.status) && isToday ? <LiveQueue id={a.id} /> : null}
      {a.must_move && a.status === 'booked' ? <p role="alert" data-testid="must-move" className="mt-3 rounded-xl bg-warning-surface p-3 text-sm font-semibold text-foreground">{t('mustMove')}</p> : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {a.payment ? <PayChip status={a.payment.status} /> : null}
        {a.fee_egp > 0 && (a.payment || ACTIVE.has(a.status)) ? (
          <Link data-testid="pay-visit" className={BTN_SECONDARY} href={`${locale === 'en' ? '/en' : ''}/patient/payments/${a.payment ? a.payment.id : `new?type=appointment&id=${a.id}`}` as never}>
            <CreditCard className="h-4 w-4" aria-hidden="true" />
            {t(a.payment ? 'payment' : 'pay')}
          </Link>
        ) : null}
        {a.status === 'booked' ? <VisitType a={a} onChanged={() => onChanged(null)} /> : null}
      </div>
      {act.error ? <ProblemAlert error={act.error} className="mt-3" /> : null}
      {asking === 'move' ? (
        <div className="mt-4 space-y-4 border-t border-border pt-4">
          <SlotPicker doctorId={a.doctor.id} value={slot} onPick={setSlot} />
          <div className="flex flex-wrap gap-3">
            <button type="button" data-testid="confirm-move" className={BTN_PRIMARY} disabled={!slot || act.isPending} onClick={() => act.mutate({ path: 'reschedule', body: { starts_at: slot } })}>
              {t('move')}
            </button>
            <button type="button" className={BTN_SECONDARY} onClick={() => setAsking(null)}>{t('back')}</button>
          </div>
        </div>
      ) : asking === 'cancel' ? (
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" data-testid="confirm-cancel" className={BTN_DANGER} disabled={act.isPending} onClick={() => act.mutate({ path: 'cancel' })}>{t('cancelConfirm')}</button>
          <button type="button" className={BTN_SECONDARY} onClick={() => setAsking(null)}>{t('keep')}</button>
        </div>
      ) : a.status === 'booked' || a.status === 'checked_in' ? (
        <div className="mt-3 flex flex-wrap gap-3">
          {a.status === 'booked' && isToday ? (
            <button type="button" data-testid="check-in" className={BTN_PRIMARY} disabled={act.isPending} onClick={() => act.mutate({ path: 'check-in' })}>{t('checkIn')}</button>
          ) : null}
          {a.status === 'booked' ? (
            <button type="button" data-testid="move" className={BTN_SECONDARY} onClick={() => setAsking('move')}>{t('move')}</button>
          ) : null}
          <button type="button" data-testid="cancel" className={BTN_DANGER} onClick={() => setAsking('cancel')}>{t('cancel')}</button>
        </div>
      ) : null}
    </li>
  );
}

export default function PatientAppointmentsPage() {
  const t = useTranslations('patientPortal.appointments');
  const qc = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ['appointments'],
    queryFn: () => apiFetch<{ data: AppointmentDto[] }>('/v1/appointments').then((r) => r.data),
    // Keeps "how many are ahead of me" current in the waiting room.
    refetchInterval: (q) => (q.state.data?.some((a) => a.status === 'checked_in') ? 20_000 : false),
  });
  const changed = (note: string | null) => {
    setMessage(note);
    void qc.invalidateQueries({ queryKey: ['appointments'] });
    void qc.invalidateQueries({ queryKey: ['slots'] });
  };
  const all = list.data ?? [];
  const upcoming = all.filter((a) => ACTIVE.has(a.status)).reverse();
  const past = all.filter((a) => !ACTIVE.has(a.status));

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Section icon={CalendarDays} title={t('mine')} testId="my-appointments">
        {list.error ? <ProblemAlert error={list.error} onRetry={() => void list.refetch()} /> : null}
        {list.isLoading ? <SkeletonRows rows={1} /> : null}
        {list.data && upcoming.length === 0 ? <Muted>{t('none')}</Muted> : null}
        <ul className="space-y-3">
          {upcoming.map((a) => (
            <AppointmentCard key={a.id} a={a} onChanged={changed} />
          ))}
        </ul>
        <p role="status" className="mt-2 min-h-5 text-sm font-semibold text-success">{message}</p>
        {past.length > 0 ? (
          <details>
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-muted-foreground">{t('past')}</summary>
            <ul className="mt-2 space-y-3">
              {past.map((a) => (
                <AppointmentCard key={a.id} a={a} onChanged={changed} />
              ))}
            </ul>
          </details>
        ) : null}
      </Section>
      <BookDoctor onBooked={() => changed(t('booked'))} />
    </div>
  );
}
