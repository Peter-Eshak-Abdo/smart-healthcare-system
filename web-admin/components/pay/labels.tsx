'use client';

import type { GatewayChannel, PaymentDto, PaymentMethod, PaymentStatus } from '@smarthealth/contracts';
import { Chip, type Tone } from '@/components/care/ui';
import { defineText, useText } from '@/lib/i18n/text';

const LABELS = defineText(
  {
    status: {
      INITIATED: 'لسه مبدأش', AWAITING_PROOF: 'مستني تحوّل', PENDING_AT_DESK: 'الدفع كاش', PROCESSING_GATEWAY: 'الدفع شغال', AWAITING_VERIFICATION: 'بنراجع التحويل', PENDING_RECONCILIATION: 'تحت المطابقة',
      CONFIRMED: 'مدفوع', PARTIALLY_PAID: 'مدفوع جزء', FAILED: 'الدفع منجحش', EXPIRED: 'الوقت خلص', CANCELLED: 'اتلغى', REFUND_PENDING: 'الفلوس راجعة', REFUNDED: 'الفلوس رجعت', PARTIALLY_REFUNDED: 'رجع جزء', DISPUTED: 'في شكوى',
    } satisfies Record<PaymentStatus, string>,
    method: { INSTAPAY: 'إنستاباي', CASH: 'كاش', FALLBACK_GATEWAY: 'كارت / محفظة / فوري' } satisfies Record<PaymentMethod, string>,
    channel: { card: 'كارت بنكي', wallet: 'محفظة موبايل', fawry: 'فوري' } satisfies Record<GatewayChannel, string>,
    test: 'تجربة، من غير فلوس حقيقية',
  },
  {
    status: {
      INITIATED: 'Not started', AWAITING_PROOF: 'Waiting for your transfer', PENDING_AT_DESK: 'Pay in cash', PROCESSING_GATEWAY: 'Payment running', AWAITING_VERIFICATION: 'Transfer being checked', PENDING_RECONCILIATION: 'Being reconciled',
      CONFIRMED: 'Paid', PARTIALLY_PAID: 'Partly paid', FAILED: 'Payment failed', EXPIRED: 'Time is over', CANCELLED: 'Cancelled', REFUND_PENDING: 'Refund on its way', REFUNDED: 'Refunded', PARTIALLY_REFUNDED: 'Partly refunded', DISPUTED: 'Under dispute',
    },
    method: { INSTAPAY: 'InstaPay', CASH: 'Cash', FALLBACK_GATEWAY: 'Card / wallet / Fawry' },
    channel: { card: 'Bank card', wallet: 'Mobile wallet', fawry: 'Fawry' },
    test: 'Test only, no real money',
  },
);
export const usePayLabels = () => useText(LABELS);

const TONE: Record<PaymentStatus, Tone> = {
  INITIATED: 'quiet', AWAITING_PROOF: 'warn', PENDING_AT_DESK: 'info', PROCESSING_GATEWAY: 'info', AWAITING_VERIFICATION: 'info', PENDING_RECONCILIATION: 'warn', CONFIRMED: 'good', PARTIALLY_PAID: 'warn',
  FAILED: 'bad', EXPIRED: 'bad', CANCELLED: 'quiet', REFUND_PENDING: 'warn', REFUNDED: 'quiet', PARTIALLY_REFUNDED: 'quiet', DISPUTED: 'bad',
};
export function PayChip({ status }: { status: string }) {
  const l = usePayLabels();
  return <Chip testId="pay-status" value={status} tone={TONE[status as PaymentStatus] ?? 'quiet'}>{l.status[status as PaymentStatus] ?? status}</Chip>;
}
export const TestNote = ({ show }: { show: boolean }) => {
  const l = usePayLabels();
  return show ? <Chip tone="warn" testId="test-money">{l.test}</Chip> : null;
};

/** `InstaPay`, or the channel of the gateway when that says more. */
export const useMethodName = () => {
  const l = usePayLabels();
  return (p: Pick<PaymentDto, 'method' | 'channel'>) => (p.channel ? l.channel[p.channel] : l.method[p.method]);
};
