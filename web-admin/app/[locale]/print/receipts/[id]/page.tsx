'use client';

import type { ReceiptDto } from '@smarthealth/contracts';
import { Printer } from 'lucide-react';
import { useParams } from 'next/navigation';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { LogoMark } from '@/components/brand/Logo';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { HoloLoader } from '@/components/skeletons/HoloSkeleton';
import { useGet } from '@/lib/api/hooks';
import { formatCairoDateTime } from '@/lib/format/date';
import { money } from '@/lib/i18n/text';

const AR = { title: 'إيصال رقمي', no: 'رقم الإيصال', pay: 'رقم الدفعة', at: 'التاريخ', from: 'من', to: 'إلى', total: 'الإجمالي', paid: 'المدفوع', refunded: 'المرتجع', by: 'طريقة الدفع', ref: 'رقم العملية' };
const EN = { title: 'Digital receipt', no: 'Receipt number', pay: 'Payment number', at: 'Date', from: 'From', to: 'To', total: 'Total', paid: 'Paid', refunded: 'Refunded', by: 'Paid with', ref: 'Transaction number' };
const METHOD = { INSTAPAY: ['إنستاباي', 'InstaPay'], CASH: ['كاش', 'Cash'], FALLBACK_GATEWAY: ['شركة دفع', 'Payment company'] } as const;

/** Both languages on one page, because the person and the insurance or employer may read different ones. */
export default function ReceiptPage() {
  const { id } = useParams<{ id: string }>();
  const q = useGet<{ receipt: ReceiptDto; from_snapshot: boolean }>(`/v1/payments/${id}/receipt`);
  const [qr, setQr] = useState<string | null>(null);
  const url = q.data?.receipt.verify_url;
  useEffect(() => {
    if (url) void QRCode.toString(url, { type: 'svg', margin: 0 }).then((svg) => setQr(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`));
  }, [url]);
  if (q.error) return <main className="mx-auto max-w-2xl p-6"><ProblemAlert error={q.error} onRetry={() => void q.refetch()} /></main>;
  if (!q.data) return <main className="mx-auto max-w-2xl p-6"><HoloLoader shape="rx" /></main>;
  const r = q.data.receipt;
  const line = (key: keyof typeof AR, value: string, strong = false) => (
    <tr className={strong ? 'border-t border-black text-base font-extrabold' : ''}>
      <th className="py-1 text-start font-normal">{AR[key]} <span dir="ltr" lang="en" className="text-xs opacity-70">· {EN[key]}</span></th>
      <td className="clinical-num py-1 text-end font-bold"><bdi>{value}</bdi></td>
    </tr>
  );
  return (
    <main data-testid="receipt" dir="rtl" lang="ar" className="mx-auto my-4 max-w-2xl rounded-2xl bg-white p-6 text-black print:my-0 print:p-2">
      <header className="flex items-start justify-between gap-3 border-b-2 border-black pb-4">
        <div className="flex items-center gap-3">
          <LogoMark size={44} variant="light" />
          <div><h1 className="text-lg font-extrabold">{AR.title}</h1><p dir="ltr" lang="en" className="text-start text-sm">SmartHealth · {EN.title}</p></div>
        </div>
        <button type="button" data-testid="print" onClick={() => window.print()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-black px-3 text-xs font-bold print:hidden"><Printer className="h-4 w-4" aria-hidden="true" />طباعة / PDF</button>
      </header>
      {r.is_test ? <p className="mt-3 border-2 border-dashed border-black p-2 text-center text-sm font-bold">تجربة، من غير فلوس حقيقية · <span dir="ltr" lang="en">Test only, no real money</span></p> : null}
      {q.data.from_snapshot ? <p className="mt-3 text-center text-xs">آخر نسخة محفوظة · <span dir="ltr" lang="en">Last saved copy</span></p> : null}
      <table className="my-4 w-full text-sm">
        <tbody>
          {line('no', r.receipt_no)}
          {line('pay', r.payment_reference)}
          {line('at', formatCairoDateTime(r.issued_at, 'en'))}
          {line('from', r.payer_name)}
          {line('to', r.payee_name)}
        </tbody>
      </table>
      <table className="w-full border-y-2 border-black text-sm">
        <tbody>
          {r.lines.map((l, i) => (
            <tr key={i} className="border-b border-black/20">
              <td className="py-1.5">{l.label.ar}<span dir="ltr" lang="en" className="block text-start text-xs opacity-70">{l.label.en}</span></td>
              <td className="clinical-num py-1.5 text-end">{money(l.amount_egp, 'en')}</td>
            </tr>
          ))}
          {line('total', money(r.total_egp, 'en'), true)}
          {line('paid', money(r.paid_egp, 'en'))}
          {r.refunded_egp > 0 ? line('refunded', money(r.refunded_egp, 'en')) : null}
        </tbody>
      </table>
      <footer className="mt-4 flex items-end justify-between gap-4">
        <div className="text-sm">
          <p>{AR.by}: <b>{METHOD[r.method][0]}</b> <span dir="ltr" lang="en" className="text-xs opacity-70">· {METHOD[r.method][1]}</span></p>
          {r.transfer_references.map((x) => <p key={x}>{AR.ref}: <bdi className="clinical-num font-bold">{x}</bdi></p>)}
          <p className="mt-3 text-xs">صوّر الكود للتأكد من الإيصال<br /><span dir="ltr" lang="en">Scan the code to check this receipt</span></p>
        </div>
        {qr ? <img data-testid="receipt-qr" src={qr} alt={r.verify_url} className="h-28 w-28" /> : null}
      </footer>
    </main>
  );
}
