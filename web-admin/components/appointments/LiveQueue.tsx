'use client';

import type { MyQueueResponseSchema } from '@smarthealth/contracts';
import { Hourglass } from 'lucide-react';
import type { z } from 'zod';
import { useGet } from '@/lib/api/hooks';
import { cairoFormat } from '@/lib/cairo';
import { defineText, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  { now: 'دورك دلوقتي، اتفضل', wait: 'دورك تقريباً الساعة', min: 'دقيقة', ahead: 'قبلك', serving: 'بيكشف دلوقتي رقم' },
  { now: 'It is your turn, please go in', wait: 'Your turn is at about', min: 'min', ahead: 'ahead of you', serving: 'Now with the doctor: number' },
);

/** The place in today's line, asked again twice a minute while the page is open. */
export function LiveQueue({ id }: { id: string }) {
  const t = useText(TEXT);
  const { locale } = useLang();
  const q = useGet<z.infer<typeof MyQueueResponseSchema>>(`/v1/appointments/${id}/queue`, { every: 30_000 });
  const d = q.data;
  if (!d || (d.eta === null && d.status !== 'in_consultation')) return null;
  return (
    <p data-testid="live-queue" role="status" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-primary/10 p-3 text-sm font-bold text-foreground">
      <Hourglass className="h-4 w-4 text-primary" aria-hidden="true" />
      {d.status === 'in_consultation' ? t.now : (
        <>
          <span>{t.wait} <span className="clinical-num">{cairoFormat(locale).time(d.eta!)}</span>{d.wait_minutes ? <span className="clinical-num"> ({d.wait_minutes} {t.min})</span> : null}</span>
          {d.ahead_of_you ? <span className="font-semibold text-muted-foreground"><span className="clinical-num">{d.ahead_of_you}</span> {t.ahead}</span> : null}
          {d.now_serving_number ? <span className="font-semibold text-muted-foreground">{t.serving} <span className="clinical-num">{d.now_serving_number}</span></span> : null}
        </>
      )}
    </p>
  );
}
