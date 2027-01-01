'use client';

import type { AppointmentDto } from '@smarthealth/contracts';
import { BTN_SECONDARY } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { useSend } from '@/lib/api/hooks';
import { defineText, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  { new: 'كشف جديد', follow_up: 'استشارة', toNew: 'غيّرها لكشف', toFollow: 'غيّرها لاستشارة' },
  { new: 'New visit', follow_up: 'Follow-up', toNew: 'Change to a new visit', toFollow: 'Change to a follow-up' },
);

/** Changing the kind of visit changes the price; what was paid too much comes back, what is missing is asked for. */
export function VisitType({ a, onChanged }: { a: AppointmentDto; onChanged: () => void }) {
  const t = useText(TEXT);
  const send = useSend({ refresh: ['/v1/payments'], onDone: onChanged });
  const next = a.visit_type === 'new' ? 'follow_up' : 'new';
  return (
    <>
      <span className="text-sm text-muted-foreground">{t[a.visit_type]}</span>
      <button type="button" data-testid="visit-type" className={BTN_SECONDARY} disabled={send.isPending} onClick={() => send.mutate({ path: `/v1/appointments/${a.id}/visit-type`, body: { visit_type: next } })}>{next === 'new' ? t.toNew : t.toFollow}</button>
      {send.error ? <ProblemAlert error={send.error} className="w-full" /> : null}
    </>
  );
}
