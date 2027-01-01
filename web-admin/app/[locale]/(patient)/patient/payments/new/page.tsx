'use client';

import type { PaymentDto, PaymentOptionsResponse } from '@smarthealth/contracts';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Row, Toggle } from '@/components/care/ui';
import { BTN_PRIMARY } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { SkeletonRows } from '@/components/patient/ui';
import { MethodPicker, type Choice } from '@/components/pay/MethodPicker';
import { useGet, useSend } from '@/lib/api/hooks';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  { title: 'ادفع لـ', due: 'المطلوب', credit: 'استخدم رصيدك', creditHint: 'هيتخصم من المطلوب', left: 'هتدفع', go: 'كمّل', free: 'مفيش حاجة مطلوبة.' },
  { title: 'Pay', due: 'Due', credit: 'Use your credit', creditHint: 'It is taken off what is due', left: 'You pay', go: 'Continue', free: 'Nothing is due.' },
);

function Start() {
  const t = useText(TEXT);
  const { locale, prefix } = useLang();
  const router = useRouter();
  const search = useSearchParams();
  const subject = { subject_type: search.get('type') ?? 'appointment', subject_id: search.get('id') ?? '' };
  const q = useGet<PaymentOptionsResponse>(subject.subject_id ? `/v1/payments/options?${new URLSearchParams(subject)}` : null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [useCredit, setUseCredit] = useState(true);
  const open = (id: string) => router.replace(`${prefix}/patient/payments/${id}` as never);
  const create = useSend<PaymentDto>({ refresh: ['/v1/payments'], onDone: (p) => open(p.id) });
  const current = q.data?.current;
  // Coming back to a payment that is under way continues it; a cancelled one is started again.
  const going = current && !['CANCELLED', 'REFUNDED'].includes(current.status) ? current.id : null;
  useEffect(() => {
    if (going) open(going);
  }, [going]);
  if (q.error) return <ProblemAlert error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data || going) return <SkeletonRows shape="form" />;
  const o = q.data;
  const credit = useCredit ? Math.min(o.credit_egp, o.due_egp) : 0;
  return (
    <form
      data-testid="start-payment"
      className="mx-auto max-w-2xl space-y-5 rounded-3xl border border-border bg-card p-5 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (choice) create.mutate({ path: '/v1/payments', body: { ...subject, ...choice, use_credit: credit > 0, expected_amount_egp: o.due_egp } });
      }}
    >
      <h1 className="text-lg font-extrabold text-foreground">{t.title} {o.payee_name}</h1>
      <div>
        <Row label={t.due} strong>{money(o.due_egp, locale)}</Row>
        {o.credit_egp > 0 ? <Toggle checked={useCredit} onChange={setUseCredit} label={`${t.credit} (${money(o.credit_egp, locale)})`} hint={t.creditHint} /> : null}
        {credit > 0 ? <Row label={t.left} strong>{money(o.due_egp - credit, locale)}</Row> : null}
      </div>
      {o.due_egp === 0 ? <p className="text-sm text-muted-foreground">{t.free}</p> : (
        <>
          <MethodPicker methods={o.methods} value={choice} onChange={setChoice} />
          {create.error ? <ProblemAlert error={create.error} onRetry={() => void q.refetch()} /> : null}
          <button type="submit" data-testid="pay-go" className={`${BTN_PRIMARY} w-full`} disabled={!choice || create.isPending}>{t.go}</button>
        </>
      )}
    </form>
  );
}

export default function NewPaymentPage() {
  return <Suspense fallback={<SkeletonRows shape="form" />}><Start /></Suspense>;
}
