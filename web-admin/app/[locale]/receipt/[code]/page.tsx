'use client';

import { BadgeCheck, ShieldX } from 'lucide-react';
import { useParams } from 'next/navigation';
import { LogoMark } from '@/components/brand/Logo';
import { Row } from '@/components/care/ui';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { SkeletonRows } from '@/components/patient/ui';
import { PayChip, TestNote } from '@/components/pay/labels';
import { useGet } from '@/lib/api/hooks';
import { formatCairoDateTime } from '@/lib/format/date';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';

interface Check { valid: boolean; receipt_no: string | null; status: string | null; payee_name: string | null; paid_egp: number | null; refunded_egp: number | null; issued_at: string | null; is_test: boolean | null }
const TEXT = defineText(
  { title: 'التأكد من إيصال', good: 'الإيصال ده صادر من سمارت هيلث', bad: 'الإيصال ده مش صادر من عندنا', no: 'رقم الإيصال', to: 'المستلم', paid: 'المدفوع', refunded: 'المرتجع', at: 'التاريخ', privacy: 'اسم صاحب الإيصال وتفاصيله مش بيظهروا هنا.' },
  { title: 'Check a receipt', good: 'This receipt was issued by SmartHealth', bad: 'This receipt was not issued by us', no: 'Receipt number', to: 'Paid to', paid: 'Paid', refunded: 'Refunded', at: 'Date', privacy: 'The name of the payer and the details are not shown here.' },
);

/** Opened by anybody who scans the QR code of a receipt; no sign-in. */
export default function PublicReceiptPage() {
  const t = useText(TEXT);
  const { locale } = useLang();
  const { code } = useParams<{ code: string }>();
  const q = useGet<Check>(`/v1/public/receipts/${code}`);
  const r = q.data;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-5 py-10">
      <div className="flex items-center gap-3"><LogoMark size={44} /><h1 className="text-lg font-extrabold text-foreground">{t.title}</h1></div>
      {q.isLoading ? <SkeletonRows shape="card" /> : null}
      {q.error && (q.error as { status?: number }).status !== 422 ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
      {r || q.error ? (
        <section data-testid="receipt-check" data-valid={r?.valid ?? false} className="rounded-3xl border border-border bg-card p-6">
          <p className={`flex items-center gap-3 text-base font-extrabold ${r?.valid ? 'text-success' : 'text-destructive'}`}>
            {r?.valid ? <BadgeCheck className="h-8 w-8 shrink-0" aria-hidden="true" /> : <ShieldX className="h-8 w-8 shrink-0" aria-hidden="true" />}
            {r?.valid ? t.good : t.bad}
          </p>
          {r?.valid ? (
            <div className="mt-4 space-y-1">
              <div className="flex flex-wrap gap-2 pb-2"><PayChip status={r.status!} /><TestNote show={r.is_test === true} /></div>
              <Row label={t.no}><bdi>{r.receipt_no}</bdi></Row>
              <Row label={t.to}>{r.payee_name}</Row>
              <Row label={t.at}>{formatCairoDateTime(r.issued_at!, locale)}</Row>
              <Row label={t.paid} strong>{money(r.paid_egp!, locale)}</Row>
              {r.refunded_egp ? <Row label={t.refunded}>{money(r.refunded_egp, locale)}</Row> : null}
              <p className="pt-3 text-xs text-muted-foreground">{t.privacy}</p>
            </div>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
