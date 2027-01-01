'use client';

import type { DoctorDayResponseSchema } from '@smarthealth/contracts';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import type { z } from 'zod';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';
import { cairoDate, cairoFormat } from '@/lib/cairo';

/** The next few visits of the day as a line of time. */
export function ClinicToday() {
  const t = useTranslations('home.clinic');
  const locale = useLocale();
  const f = cairoFormat(locale);
  const today = cairoDate();
  const day = useQuery({
    queryKey: ['clinic-day', today],
    queryFn: () => apiFetch<z.infer<typeof DoctorDayResponseSchema>>(`/v1/doctor/appointments?date=${today}`),
  });
  const visits = (day.data?.data ?? []).filter((a) => !['cancelled', 'completed', 'no_show'].includes(a.status));
  const waiting = visits.filter((a) => a.queue_number !== null).length;
  return (
    <Section
      icon={CalendarDays}
      title={t('title')}
      testId="clinic-today"
      action={<Link href={`${locale === 'en' ? '/en' : ''}/doctor/clinic` as never} className="rounded-full bg-primary-subtle px-3 py-1 text-xs font-bold text-on-primary-subtle">{t('waiting', { n: waiting })}</Link>}
    >
      {day.isLoading ? <SkeletonRows rows={2} shape="timeline" /> : null}
      {day.data && visits.length === 0 ? <p className="text-sm text-muted-foreground">{t('empty')}</p> : null}
      <ol className="space-y-0 border-s-2 border-primary/40 ps-4">
        {visits.slice(0, 4).map((a, i) => (
          <li key={a.id} className="sh-bento-enter relative py-2" style={{ animationDelay: `${i * 60}ms` }}>
            <span className="absolute -start-[1.45rem] top-4 h-3 w-3 rounded-full border-2 border-card bg-primary" aria-hidden="true" />
            <p className="text-sm font-bold text-foreground">{a.patient.full_name}</p>
            <p className="text-xs text-muted-foreground"><span className="clinical-num">{f.time(a.starts_at)}</span>{a.reason ? ` · ${a.reason}` : ''}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}
