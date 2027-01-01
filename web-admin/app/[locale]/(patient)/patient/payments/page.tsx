'use client';

import type { PaymentDto } from '@smarthealth/contracts';
import { ChevronLeft, Coins, Wallet } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/common/EmptyState';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { PayChip, TestNote, useMethodName } from '@/components/pay/labels';
import { useGet } from '@/lib/api/hooks';
import { cairoFormat } from '@/lib/cairo';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  { title: 'مدفوعاتي', empty: 'لسه مفيش مدفوعات', hint: 'لما تحجز كشف أو تطلب دوا هتلاقي الدفع والإيصال هنا.', credit: 'رصيدك', creditHint: 'بيتخصم لوحده من اللي هتدفعه المرة الجاية في نفس المكان.', visit: 'كشف', order: 'طلب أدوية' },
  { title: 'My payments', empty: 'No payments yet', hint: 'When you book a visit or order medicine, the payment and the receipt appear here.', credit: 'Your credit', creditHint: 'It is offered the next time you pay at the same place.', visit: 'Visit', order: 'Medicine order' },
);

export default function PaymentsPage() {
  const t = useText(TEXT);
  const { locale, prefix } = useLang();
  const fmt = cairoFormat(locale);
  const methodName = useMethodName();
  const q = useGet<{ data: PaymentDto[] }>('/v1/payments');
  const credits = useGet<{ data: Array<{ payee_id: string; payee_name: string; balance_egp: number }> }>('/v1/payments/credits');
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {credits.data?.data.length ? (
        <Section icon={Coins} title={t.credit} testId="credits">
          <ul className="space-y-1.5">{credits.data.data.map((c) => <li key={c.payee_id} className="flex justify-between gap-3 text-sm"><span>{c.payee_name}</span><b className="clinical-num">{money(c.balance_egp, locale)}</b></li>)}</ul>
          <p className="mt-2 text-xs text-muted-foreground">{t.creditHint}</p>
        </Section>
      ) : null}
      <Section icon={Wallet} title={t.title} testId="payments">
        {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
        {q.isLoading ? <SkeletonRows /> : null}
        {q.data?.data.length === 0 ? <EmptyState title={t.empty} description={t.hint} /> : null}
        <ul className="space-y-3" data-guide="list">
          {q.data?.data.map((p) => (
            <li key={p.id}>
              <Link data-testid="payment-row" href={`${prefix}/patient/payments/${p.id}` as never} className="flex items-center gap-3 rounded-2xl border border-border bg-background p-4 hover:bg-muted">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold text-foreground">{p.payee.name}</span>
                  <span className="block text-xs text-muted-foreground">{p.subject_type === 'pharmacy_order' ? t.order : t.visit} · {methodName(p)} · {fmt.when(p.created_at)}</span>
                </span>
                <span className="flex flex-col items-end gap-1"><b className="clinical-num text-sm">{money(p.due_egp, locale)}</b><span className="flex gap-1"><TestNote show={p.is_test} /><PayChip status={p.status} /></span></span>
                <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground ltr:rotate-180" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
