'use client';

import type { DoctorSlotsResponseSchema } from '@smarthealth/contracts';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { z } from 'zod';
import { BTN_SECONDARY } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Muted, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';
import { addDays, cairoDate, cairoFormat } from '@/lib/cairo';
import { cn } from '@/lib/utils';

type Slots = z.infer<typeof DoctorSlotsResponseSchema>;
const WEEK = 7;

export function SlotPicker({ doctorId, value, onPick, until = null }: { doctorId: string; value: string | null; onPick: (slot: string) => void; until?: string | null }) {
  const t = useTranslations('patientPortal.appointments');
  const fmt = cairoFormat(useLocale());
  const today = cairoDate();
  const [from, setFrom] = useState(today);
  const slots = useQuery({
    queryKey: ['slots', doctorId, from],
    queryFn: () => apiFetch<Slots>(`/v1/doctors/${doctorId}/slots?from=${from}&days=${WEEK}`),
    // Someone else may be booking the same doctor right now.
    refetchInterval: 30_000,
  });
  const days = slots.data?.days.filter((d) => d.slots.length > 0 && (!until || d.date <= until)) ?? [];

  return (
    <div className="space-y-4" data-testid="slot-picker">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-foreground">{t('choose')}</p>
        <div className="flex gap-2">
          <button type="button" className={BTN_SECONDARY} disabled={from <= today} onClick={() => setFrom(addDays(from, -WEEK))}>
            {t('earlier')}
          </button>
          <button type="button" className={BTN_SECONDARY} disabled={from >= addDays(today, 49) || (until !== null && addDays(from, WEEK) > until)} onClick={() => setFrom(addDays(from, WEEK))}>
            {t('later')}
          </button>
        </div>
      </div>
      {slots.error ? <ProblemAlert error={slots.error} onRetry={() => void slots.refetch()} /> : null}
      {slots.isLoading ? <SkeletonRows shape="slots" /> : null}
      {slots.data && days.length === 0 ? <Muted>{t('noSlots')}</Muted> : null}
      {days.map((d) => (
        <fieldset key={d.date}>
          <legend className="mb-2 text-sm font-semibold text-muted-foreground">{fmt.dayOf(d.date)}</legend>
          <div className="flex flex-wrap gap-2">
            {d.slots.map((s) => (
              <button
                key={s}
                type="button"
                data-testid="slot"
                aria-pressed={value === s}
                onClick={() => onPick(s)}
                className={cn(
                  'clinical-num min-h-11 rounded-xl border px-3 py-2 text-sm font-semibold',
                  value === s ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:border-primary',
                )}
              >
                {fmt.time(s)}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
