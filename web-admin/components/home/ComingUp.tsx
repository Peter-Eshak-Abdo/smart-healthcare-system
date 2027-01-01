'use client';

import type { AppointmentDto, DoseDto, MedicationScheduleDto } from '@smarthealth/contracts';
import { useQuery } from '@tanstack/react-query';
import { CalendarHeart, Pill } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { HoloLoader } from '@/components/skeletons/HoloSkeleton';
import { apiFetch } from '@/lib/api/client';
import { cairoFormat } from '@/lib/cairo';

const get = <T,>(path: string) => () => apiFetch<{ data: T }>(path).then((r) => r.data);

/** The next visit and the next dose. Asking for them here also keeps them ready for a day without internet. */
export function ComingUp() {
  const t = useTranslations('home.next');
  const locale = useLocale();
  const prefix = locale === 'en' ? '/en' : '';
  const f = cairoFormat(locale);
  const visits = useQuery({ queryKey: ['appointments'], queryFn: get<AppointmentDto[]>('/v1/appointments') });
  const doses = useQuery({ queryKey: ['doses'], queryFn: get<DoseDto[]>('/v1/patients/me/doses') });
  useQuery({ queryKey: ['medication-schedules'], queryFn: get<MedicationScheduleDto[]>('/v1/patients/me/medication-schedules') });

  const visit = (visits.data ?? [])
    .filter((a) => Date.parse(a.ends_at) > Date.now() && !['cancelled', 'completed', 'no_show'].includes(a.status))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  const all = doses.data ?? [];
  const next = all.find((d) => d.status === 'due');
  const taken = all.filter((d) => d.status === 'taken').length;
  return (
    <section aria-label={t('title')} data-testid="coming-up" className="grid gap-4 sm:grid-cols-2">
      <Tile href={`${prefix}/patient/appointments`} icon={<CalendarHeart className="h-6 w-6" aria-hidden="true" />} label={t('visit')} loading={visits.isLoading}>
        {visit ? (
          <>
            <p className="font-bold text-foreground">{visit.doctor.full_name}</p>
            <p className="text-sm text-muted-foreground">{f.day(visit.starts_at)} · <span className="clinical-num">{f.time(visit.starts_at)}</span></p>
          </>
        ) : <p className="text-sm text-muted-foreground">{t('noVisit')}</p>}
      </Tile>
      <Tile href={`${prefix}/patient/medicines`} icon={<Pill className="h-6 w-6" aria-hidden="true" />} label={t('dose')} loading={doses.isLoading}>
        {next ? (
          <>
            <p className="font-bold text-foreground"><bdi>{next.name}</bdi></p>
            <p className="text-sm text-muted-foreground"><span className="clinical-num">{f.time(next.due_at)}</span> · <bdi>{next.dose}</bdi></p>
          </>
        ) : <p className="text-sm text-muted-foreground">{t('noDose')}</p>}
        {all.length > 0 ? (
          <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-success transition-[width] duration-700" style={{ width: `${(taken / all.length) * 100}%` }} /></span>
            <span>{t('doses')}: {t('of', { taken, all: all.length })}</span>
          </div>
        ) : null}
      </Tile>
    </section>
  );
}

function Tile({ href, icon, label, loading, children }: { href: string; icon: ReactNode; label: string; loading: boolean; children: ReactNode }) {
  if (loading) return <HoloLoader shape="card" rows={1} />;
  return (
    <Link href={href as never} className="sh-tilt sh-bento-enter flex items-start gap-4 rounded-3xl border border-border bg-card p-5">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-subtle text-on-primary-subtle">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-primary">{label}</p>
        {children}
      </div>
    </Link>
  );
}
