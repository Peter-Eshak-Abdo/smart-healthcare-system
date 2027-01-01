'use client';

import type { AdherenceDto, DoseDto } from '@smarthealth/contracts';
import { useQuery } from '@tanstack/react-query';
import { Flame, Target } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';
import { cairoFormat } from '@/lib/cairo';

/** A ring for today and a bar for each of the last seven days. */
export function Adherence({ doses }: { doses: DoseDto[] | undefined }) {
  const t = useTranslations('patientPortal.medicines.adherence');
  const day = cairoFormat(useLocale()).dayOf;
  const week = useQuery({ queryKey: ['adherence'], queryFn: () => apiFetch<AdherenceDto>('/v1/patients/me/adherence') });
  const all = doses?.length ?? 0;
  const taken = doses?.filter((d) => d.status === 'taken').length ?? 0;
  const part = all === 0 ? 0 : taken / all;
  return (
    <Section icon={Target} title={t('title')} testId="adherence">
      {doses ? (
        <div className="flex flex-wrap items-center gap-5">
          <div className="relative h-28 w-28 shrink-0">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
              <circle cx="50" cy="50" r="42" fill="none" strokeWidth="11" className="stroke-border" />
              <circle cx="50" cy="50" r="42" fill="none" strokeWidth="11" strokeLinecap="round" pathLength={100} strokeDasharray={`${part * 100} 100`} className={`transition-[stroke-dasharray] duration-700 ${part === 1 ? 'stroke-success' : 'stroke-primary'} ${part === 0 ? 'opacity-0' : ''}`} />
            </svg>
            <span className="clinical-num absolute inset-0 flex items-center justify-center text-xl font-extrabold text-foreground">{Math.round(part * 100)}%</span>
          </div>
          <div className="min-w-0 flex-1 basis-40">
            <p data-testid="adherence-today" className="text-base font-bold text-foreground">{all === 0 ? t('none') : t('today', { taken, all })}</p>
            {week.data ? (
              <>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-warning"><Flame className="h-4 w-4" aria-hidden="true" />{t('streak', { days: week.data.streak })}</p>
                <ul className="mt-3 flex h-14 items-end gap-1.5">
                  {week.data.days.slice(-7).map((d) => {
                    const label = t('day', { date: day(d.date), taken: d.taken, all: d.planned });
                    return (
                      <li key={d.date} title={label} className="flex h-full flex-1 items-end rounded-md border border-border bg-muted">
                        <span className={`block w-full rounded-md ${d.taken === d.planned ? 'bg-success' : 'bg-primary'}`} style={{ height: d.planned ? `${(d.taken / d.planned) * 100}%` : 0 }} />
                        <span className="sr-only">{label}</span>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : null}
          </div>
        </div>
      ) : <SkeletonRows rows={1} />}
    </Section>
  );
}
