'use client';

import type { PaymentReturnResponseSchema } from '@smarthealth/contracts';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, Clock3, RefreshCw, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { LogoMark } from '@/components/brand/Logo';
import { Row } from '@/components/care/ui';
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { SkeletonRows } from '@/components/patient/ui';
import { TestNote } from '@/components/pay/labels';
import { apiFetch } from '@/lib/api/client';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';

type Answer = z.infer<typeof PaymentReturnResponseSchema>;
const TEXT = defineText(
  {
    title: 'نتيجة الدفع', verified: 'الدفع تم وأكدناه', pending: 'لسه بنتأكد من شركة الدفع', failed: 'الدفع منجحش ومفيش حاجة اتخصمت',
    verifiedNote: 'الإيصال جاهز في صفحة الدفعة.', pendingNote: 'متدفعش تاني دلوقتي. الصفحة بتسأل لوحدها، وتقدر تقفلها وحجزك محفوظ.', failedNote: 'حجزك أو طلبك محفوظ. جرّب الكارت تاني، أو كمّل بإنستاباي أو كاش.',
    reference: 'رقم الدفعة', amount: 'المبلغ', open: 'افتح الدفعة والإيصال', see: 'افتح الدفعة', again: 'جرّب تاني أو ادفع بطريقة تانية', ask: 'اسأل تاني', missing: 'الرابط ده ناقصه رقم الدفعة.', mine: 'صفحة المدفوعات', app: 'لو بدأت الدفع من التطبيق، ارجع له وهتلاقي النتيجة هناك.',
  },
  {
    title: 'Result of the payment', verified: 'Paid and verified', pending: 'We are still checking with the payment company', failed: 'The payment did not go through and nothing was taken',
    verifiedNote: 'The receipt is ready on the page of the payment.', pendingNote: 'Do not pay again now. This page keeps asking by itself; you can close it and your booking stays.', failedNote: 'Your booking or order is kept. Try the card again, or go on with InstaPay or cash.',
    reference: 'Payment number', amount: 'Amount', open: 'Open the payment and its receipt', see: 'Open the payment', again: 'Try again or pay another way', ask: 'Ask again', missing: 'This link has no payment number.', mine: 'My payments', app: 'If you started in the app, go back to it: the result is there too.',
  },
);
const LOOK = { verified: { icon: BadgeCheck, tone: 'text-success' }, pending: { icon: Clock3, tone: 'text-warning' }, failed: { icon: XCircle, tone: 'text-destructive' } } as const;
const ASK_TIMES = 20;

/**
 * Where the payment company sends the browser back to. Nobody has to be signed in, because the app opens the payment in
 * a browser. The result comes from our API; what the address says is only passed on to it, with the company's signature.
 */
export default function PaymentCallbackPage() {
  const t = useText(TEXT);
  const { locale, prefix } = useLang();
  const [back, setBack] = useState<{ id: string | null; params: Record<string, string> } | null>(null);
  useEffect(() => {
    const { pid, ...params } = Object.fromEntries(new URLSearchParams(window.location.search));
    setBack({ id: pid ?? null, params });
    // The details of the transaction do not stay in the address bar or the history.
    if (pid && Object.keys(params).length > 0) window.history.replaceState(window.history.state, '', `${window.location.pathname}?pid=${encodeURIComponent(pid)}`);
  }, []);
  const q = useQuery({
    queryKey: ['payment-return', back?.id],
    queryFn: () => apiFetch<Answer>('/v1/public/payments/return', { method: 'POST', body: { payment_id: back!.id, params: back!.params } }),
    enabled: Boolean(back?.id),
    refetchInterval: (s) => (s.state.data?.state === 'pending' && s.state.dataUpdateCount < ASK_TIMES ? 10_000 : false),
  });
  const r = q.data;
  const look = r ? LOOK[r.state] : null;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-5 py-10">
      <div className="flex items-center gap-3"><LogoMark size={44} /><h1 className="text-lg font-extrabold text-foreground">{t.title}</h1></div>
      {!back || q.isLoading ? <SkeletonRows shape="card" /> : null}
      {back && !back.id ? (
        <section className="space-y-4 rounded-3xl border border-border bg-card p-6"><p role="alert" className="font-semibold text-foreground">{t.missing}</p><Link className={BTN_PRIMARY} href={`${prefix}/patient/payments` as never}>{t.mine}</Link></section>
      ) : null}
      {q.error && !r ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
      {r && look ? (
        <section data-testid="payment-result" data-state={r.state} className="space-y-4 rounded-3xl border border-border bg-card p-6">
          <p role="status" className={`flex items-center gap-3 text-base font-extrabold ${look.tone}`}><look.icon className="h-8 w-8 shrink-0" aria-hidden="true" />{t[r.state]}</p>
          <p className="text-sm text-foreground">{t[`${r.state}Note`]}</p>
          <div>
            <Row label={t.reference}><bdi className="clinical-num">{r.reference}</bdi></Row>
            <Row label={t.amount} strong>{money(r.amount_egp, locale)}</Row>
          </div>
          <TestNote show={r.is_test} />
          <div className="flex flex-wrap gap-3">
            <Link data-testid="open-payment" className={BTN_PRIMARY} href={`${prefix}/patient/payments/${r.payment_id}` as never}>{r.state === 'verified' ? t.open : r.state === 'failed' ? t.again : t.see}</Link>
            {r.state === 'pending' ? <button type="button" data-testid="ask-again" className={BTN_SECONDARY} disabled={q.isFetching} onClick={() => void q.refetch()}><RefreshCw className="h-4 w-4" aria-hidden="true" />{t.ask}</button> : null}
          </div>
          <p className="text-xs text-muted-foreground">{t.app}</p>
        </section>
      ) : null}
    </main>
  );
}
