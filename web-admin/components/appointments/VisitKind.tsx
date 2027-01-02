'use client';

import type { DoctorSlotsResponseSchema, FollowUpEligibility, VisitType } from '@smarthealth/contracts';
import { BadgeCheck, CircleAlert } from 'lucide-react';
import { useLocale } from 'next-intl';
import type { z } from 'zod';
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/common/controls';
import { cairoFormat } from '@/lib/cairo';
import { defineText, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  {
    kind: 'نوع الزيارة', new: 'كشف جديد', follow_up: 'استشارة', fee: '{fee} جنيه',
    ok: 'متاح حتى {until} (متبقي {days} أيام من كشفك بتاريخ {exam})', okToday: 'آخر يوم للاستشارة هو النهارده (كشفك كان بتاريخ {exam})',
    no: 'لا يمكن حجز استشارة بدون كشف حديث مع نفس الطبيب خلال آخر {window} يوم — يمكنك حجز كشف جديد',
    exam_not_completed: 'الاستشارة بتتفتح بعد ما الكشف يتم. كشفك مع الطبيب ده لسه ماخلصش.', already_used: 'استخدمت الاستشارة بتاعة كشفك بتاريخ {exam} — يمكنك حجز كشف جديد',
    not_offered: 'العيادة دي مابتقدمش استشارات — يمكنك حجز كشف جديد', book: 'احجز كشف جديد',
  },
  {
    kind: 'Kind of visit', new: 'New visit', follow_up: 'Follow-up', fee: '{fee} EGP',
    ok: 'Available until {until} ({days} days left after your visit on {exam})', okToday: 'Today is the last day for a follow-up (your visit was on {exam})',
    no: 'A follow-up needs a completed visit with the same doctor in the last {window} days. You can book a new visit.',
    exam_not_completed: 'A follow-up opens after the visit itself. Your visit with this doctor is not finished yet.', already_used: 'You have used the follow-up of your visit on {exam}. You can book a new visit.',
    not_offered: 'This clinic offers no follow-up visits. You can book a new visit.', book: 'Book a new visit',
  },
);

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ''));

/** Examination or follow-up, with the price of each and, for the follow-up, until when or why not. */
export function VisitKind({ types, right, value, onChange }: { types: z.infer<typeof DoctorSlotsResponseSchema>['visit_types']; right: FollowUpEligibility; value: VisitType; onChange: (kind: VisitType) => void }) {
  const t = useText(TEXT);
  const fmt = cairoFormat(useLocale());
  const words = { until: right.validUntil ? fmt.dayOf(right.validUntil) : '', exam: right.lastExamDate ? fmt.dayOf(right.lastExamDate) : '', days: right.remainingDays, window: right.windowDays };
  const why = right.reason === 'already_used' || right.reason === 'exam_not_completed' || right.reason === 'not_offered' ? t[right.reason] : t.no;
  return (
    <div className="mb-5 space-y-3">
      <div role="group" aria-label={t.kind} className="flex flex-wrap gap-2">
        {types.map((v) => (
          <button key={v.type} type="button" data-testid={`kind-${v.type}`} aria-pressed={value === v.type} aria-describedby={v.type === 'follow_up' ? 'follow-up-why' : undefined} disabled={!v.available} className={value === v.type ? BTN_PRIMARY : BTN_SECONDARY} onClick={() => onChange(v.type)}>
            {t[v.type]} · <span className="tabular-nums">{fill(t.fee, { fee: v.fee_egp })}</span>
          </button>
        ))}
      </div>
      {right.eligible ? (
        <p id="follow-up-why" data-testid="follow-up-ok" className="inline-flex items-start gap-2 rounded-xl border border-success/40 bg-success/10 px-3 py-2 text-sm font-semibold text-foreground">
          <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
          {fill(right.remainingDays === 0 ? t.okToday : t.ok, words)}
        </p>
      ) : (
        <div data-testid="follow-up-no" className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted px-3 py-2 text-sm text-foreground">
          <p id="follow-up-why" className="flex min-w-0 flex-1 basis-60 items-start gap-2">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            {fill(why, words)}
          </p>
          <button
            type="button"
            data-testid="book-exam-instead"
            className={BTN_SECONDARY}
            onClick={() => {
              onChange('new');
              const slot = document.querySelector<HTMLElement>('[data-testid="slot"]');
              slot?.focus();
              slot?.scrollIntoView?.({ block: 'center' });
            }}
          >
            {t.book}
          </button>
        </div>
      )}
    </div>
  );
}
