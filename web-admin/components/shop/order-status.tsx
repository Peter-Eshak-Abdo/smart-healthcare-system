'use client';

import type { OrderDto, OrderStatus } from '@smarthealth/contracts';
import { Check, X } from 'lucide-react';
import { Chip, type Tone } from '@/components/care/ui';
import { cairoFormat } from '@/lib/cairo';
import { defineText, useLang, useText } from '@/lib/i18n/text';
import { cn } from '@/lib/utils';

const TEXT = defineText(
  {
    placed: 'اتطلب', pharmacist_verified: 'الصيدلي راجعه', preparing: 'بيتجهّز', ready_for_pickup: 'جاهز للاستلام', out_for_delivery: 'في الطريق', delivery_failed: 'معرفناش نوصّله', delivered: 'اتسلّم', cod_refused: 'اترفض عند الاستلام', cancelled: 'اتلغى',
    events: { edited: 'الطلب اتعدّل', substitute_offered: 'بديل متقترح', substitute_approved: 'البديل اتوافق عليه', substitute_refused: 'البديل اترفض', partial: 'جزء مش متاح' } as Record<string, string>,
  } satisfies Record<OrderStatus, string> & { events: Record<string, string> },
  {
    placed: 'Placed', pharmacist_verified: 'Pharmacist verified', preparing: 'Preparing', ready_for_pickup: 'Ready for pick-up', out_for_delivery: 'Out for delivery', delivery_failed: 'Delivery failed', delivered: 'Delivered', cod_refused: 'Refused at the door', cancelled: 'Cancelled',
    events: { edited: 'Order changed', substitute_offered: 'Substitute offered', substitute_approved: 'Substitute approved', substitute_refused: 'Substitute declined', partial: 'Partly unavailable' } as Record<string, string>,
  },
);
const TONE: Record<OrderStatus, Tone> = { placed: 'warn', pharmacist_verified: 'info', preparing: 'info', ready_for_pickup: 'good', out_for_delivery: 'info', delivery_failed: 'bad', delivered: 'good', cod_refused: 'bad', cancelled: 'quiet' };

export const useOrderLabel = () => {
  const t = useText(TEXT);
  return (s: string) => (t as unknown as Record<string, string>)[s] ?? t.events[s] ?? s.replaceAll('_', ' ');
};
export function OrderChip({ status }: { status: OrderStatus }) {
  const label = useOrderLabel();
  return <Chip testId="order-status" value={status} tone={TONE[status]}>{label(status)}</Chip>;
}

/** The way of an order: what has happened with its time, and what is still to come. */
export function OrderTimeline({ order }: { order: OrderDto }) {
  const label = useOrderLabel();
  const { locale } = useLang();
  const fmt = cairoFormat(locale);
  const way: OrderStatus[] = order.fulfilment === 'delivery' ? ['placed', 'pharmacist_verified', 'preparing', 'out_for_delivery', 'delivered'] : ['placed', 'pharmacist_verified', 'preparing', 'ready_for_pickup', 'delivered'];
  const at = new Map(order.timeline.map((e) => [e.status, e.at]));
  const reached = Math.max(...way.map((s, i) => (at.has(s) || order.status === s ? i : 0)));
  const broken = ['cancelled', 'cod_refused', 'delivery_failed'].includes(order.status);
  return (
    <ol data-testid="timeline" data-guide="timeline" className="space-y-0">
      {way.filter((_, i) => !broken || i <= reached).map((s, i, all) => {
        const done = i <= reached;
        return (
          <li key={s} data-done={done} className="flex gap-3">
            <span className="flex flex-col items-center">
              <span className={cn('flex h-7 w-7 items-center justify-center rounded-full border-2', done ? 'border-success bg-success text-background' : 'border-border bg-card')}>{done ? <Check className="h-4 w-4" aria-hidden="true" /> : null}</span>
              {i < all.length - 1 || broken ? <span className={cn('min-h-6 w-0.5 flex-1', i < reached ? 'bg-success' : 'bg-border')} /> : null}
            </span>
            <span className="pb-4"><b className={cn('block text-sm', done ? 'text-foreground' : 'text-muted-foreground')}>{label(s)}</b>{at.get(s) ? <span className="clinical-num text-xs text-muted-foreground">{fmt.when(at.get(s)!)}</span> : null}</span>
          </li>
        );
      })}
      {broken ? (
        <li className="flex gap-3"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-destructive text-background"><X className="h-4 w-4" aria-hidden="true" /></span><span><b className="block text-sm text-destructive">{label(order.status)}</b>{at.get(order.status) ? <span className="clinical-num text-xs text-muted-foreground">{fmt.when(at.get(order.status)!)}</span> : null}</span></li>
      ) : null}
    </ol>
  );
}
