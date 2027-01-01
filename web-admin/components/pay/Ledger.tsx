'use client';

import type { PaymentLedgerResponseSchema } from '@smarthealth/contracts';
import { ShieldCheck, ShieldX } from 'lucide-react';
import type { z } from 'zod';
import { Drawer } from '@/components/common/Drawer';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { SkeletonRows } from '@/components/patient/ui';
import { useGet } from '@/lib/api/hooks';
import { cairoFormat } from '@/lib/cairo';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';
import { PersonName } from './DeskPayments';
import { usePayLabels } from './labels';

type Answer = z.infer<typeof PaymentLedgerResponseSchema>;
const TEXT = defineText(
  {
    title: 'سجل الدفعة', close: 'اقفل', ok: 'السجل سليم ومحدش عدّل فيه', bad: 'السجل اتعدّل أو ناقص. بلّغ الإدارة.',
    type: { INITIATED: 'بداية الدفع', STATUS: 'تغيير حالة', REPRICED: 'السعر اتغيّر', PROOF: 'رقم عملية اتبعت', PAYMENT_IN: 'مبلغ اتستلم', REJECTED: 'تحويل اترفض', VOID: 'استلام اتلغى', ADJUSTMENT: 'مبلغ اتصحح', REFUND_OPENED: 'إرجاع اتفتح', REFUND_PAID: 'إرجاع اتبعت', CREDIT_GIVEN: 'رصيد اتضاف', CREDIT_USED: 'رصيد اتستخدم', DISPUTE_OPENED: 'شكوى اتقدّمت', DISPUTE_RESOLVED: 'شكوى اتقفلت', METHOD_CHANGED: 'طريقة الدفع اتغيّرت' } as Record<string, string>,
  },
  {
    title: 'History of the payment', close: 'Close', ok: 'The history is complete and unchanged', bad: 'The history was changed or has gaps. Tell the administration.',
    type: { INITIATED: 'Payment started', STATUS: 'New state', REPRICED: 'Price changed', PROOF: 'Transaction number sent', PAYMENT_IN: 'Money received', REJECTED: 'Transfer refused', VOID: 'Cash undone', ADJUSTMENT: 'Amount corrected', REFUND_OPENED: 'Refund opened', REFUND_PAID: 'Refund sent', CREDIT_GIVEN: 'Credit given', CREDIT_USED: 'Credit used', DISPUTE_OPENED: 'Dispute opened', DISPUTE_RESOLVED: 'Dispute closed', METHOD_CHANGED: 'Way to pay changed' } as Record<string, string>,
  },
);

export function Ledger({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useText(TEXT);
  const l = usePayLabels();
  const { locale } = useLang();
  const fmt = cairoFormat(locale);
  const q = useGet<Answer>(`/v1/payments/${id}/ledger`);
  return (
    <Drawer title={t.title} closeLabel={t.close} onClose={onClose} testId="ledger">
      {q.error ? <ProblemAlert error={q.error} /> : null}
      {q.isLoading ? <SkeletonRows shape="timeline" /> : null}
      {q.data ? (
        <>
          <p data-testid="chain" data-ok={q.data.chain_ok} className={`mb-4 flex items-center gap-2 text-sm font-bold ${q.data.chain_ok ? 'text-success' : 'text-destructive'}`}>
            {q.data.chain_ok ? <ShieldCheck className="h-5 w-5" aria-hidden="true" /> : <ShieldX className="h-5 w-5" aria-hidden="true" />}{q.data.chain_ok ? t.ok : t.bad}
          </p>
          <ol className="space-y-3 border-s-2 border-border ps-4">
            {q.data.entries.map((e) => (
              <li key={e.id} className="text-sm">
                <p className="flex flex-wrap items-baseline justify-between gap-2"><b className="text-foreground">{t.type[e.type] ?? e.type}</b>{e.amount_egp ? <span className={`clinical-num font-bold ${e.amount_egp < 0 ? 'text-destructive' : 'text-success'}`}>{money(e.amount_egp, locale)}</span> : null}</p>
                <p className="text-xs text-muted-foreground">{fmt.when(e.at)} · <PersonName id={e.actor_id ?? ''} role={e.actor_role} /> · {l.status[e.to_status]}</p>
                {e.reference || e.reason ? <p className="text-xs text-muted-foreground"><bdi>{[e.reference, e.reason].filter(Boolean).join(' · ')}</bdi></p> : null}
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </Drawer>
  );
}
