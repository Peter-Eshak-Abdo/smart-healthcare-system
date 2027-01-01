'use client';

import { Plus, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { planOf, TIME_PLANS, type TimePlan } from '@/lib/reminders/plan';
import { cn } from '@/lib/utils';

/** Once a day, morning and evening, every 8 hours, or exact times of one's own. */
export function TimesEditor({ times, onChange }: { times: string[]; onChange: (times: string[]) => void }) {
  const t = useTranslations('patientPortal.medicines');
  const plan = planOf(times);
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-foreground">{t('times')}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {(Object.keys(TIME_PLANS) as TimePlan[]).map((p) => (
          <button
            key={p}
            type="button"
            data-testid={`plan-${p}`}
            aria-pressed={plan === p}
            onClick={() => onChange(TIME_PLANS[p]([...times].sort()[0] || '09:00'))}
            className={cn('min-h-11 rounded-full border px-3.5 text-xs font-bold', plan === p ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:bg-muted')}
          >
            {t(p)}
          </button>
        ))}
        {plan === null ? <span className="inline-flex min-h-11 items-center rounded-full border border-primary px-3.5 text-xs font-bold text-primary">{t('custom')}</span> : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {times.map((time, i) => (
          <span key={i} className="inline-flex items-center gap-1">
            <input type="time" required aria-label={t('times')} value={time} onChange={(e) => onChange(times.map((x, n) => (n === i ? e.target.value : x)))} className={`${FIELD} clinical-num w-32`} />
            {times.length > 1 ? (
              <button type="button" aria-label={t('removeTime', { time })} className="flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted" onClick={() => onChange(times.filter((_, n) => n !== i))}>
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </span>
        ))}
        {times.length < 8 ? (
          <button type="button" className={BTN_SECONDARY} onClick={() => onChange([...times, ['21:00', '14:00', '18:00', '06:00', '12:00', '16:00', '23:00', '08:00'].find((x) => !times.includes(x))!])}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('addTime')}
          </button>
        ) : null}
      </div>
    </fieldset>
  );
}
