'use client';

import type { AppointmentDto, OrderDto, PaymentDto } from '@smarthealth/contracts';
import { useQuery } from '@tanstack/react-query';
import { PackageSearch, ShoppingCart, Wallet } from 'lucide-react';
import Link from 'next/link';
import { LiveQueue } from '@/components/appointments/LiveQueue';
import { BTN_PRIMARY } from '@/components/common/controls';
import { Muted, Section } from '@/components/patient/ui';
import { PayChip } from '@/components/pay/labels';
import { OrderChip } from '@/components/shop/order-status';
import { apiFetch } from '@/lib/api/client';
import { useGet } from '@/lib/api/hooks';
import { cairoDate } from '@/lib/cairo';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  { rx: 'روشتات جاهزة للصرف', rxHint: 'اطلبها من أقرب صيدلية بضغطة، توصيل أو استلام.', order: 'اطلب من الصيدلية', orders: 'آخر طلباتي', pays: 'آخر مدفوعاتي', none: 'لسه مفيش' },
  { rx: 'Prescriptions ready to order', rxHint: 'Order them from a pharmacy near you in one tap, delivered or picked up.', order: 'Order from a pharmacy', orders: 'My latest orders', pays: 'My latest payments', none: 'Nothing yet' },
);

/** What is moving right now: the place in the line, medicines to order, and the last orders and payments. */
export function MyOrders({ collectable }: { collectable: number }) {
  const t = useText(TEXT);
  const { locale, prefix } = useLang();
  // The same list the tile above asked for.
  const visits = useQuery({ queryKey: ['appointments'], queryFn: () => apiFetch<{ data: AppointmentDto[] }>('/v1/appointments').then((r) => r.data) });
  const orders = useGet<{ data: OrderDto[] }>('/v1/orders');
  const pays = useGet<{ data: PaymentDto[] }>('/v1/payments');
  const today = (visits.data ?? []).find((a) => cairoDate(new Date(a.starts_at)) === cairoDate() && ['booked', 'checked_in', 'in_consultation'].includes(a.status));
  const row = 'flex min-h-12 items-center justify-between gap-3 rounded-xl bg-muted/60 px-3 py-2 text-sm hover:bg-muted';
  return (
    <div className="space-y-4" data-testid="my-orders">
      {today ? <LiveQueue id={today.id} /> : null}
      <div className="grid items-start gap-4 md:grid-cols-3">
        <Section icon={ShoppingCart} title={t.rx}>
          <p className="text-sm text-muted-foreground"><b className="clinical-num text-2xl text-foreground">{collectable}</b> · {t.rxHint}</p>
          <Link data-testid="order-from-pharmacy" href={`${prefix}/patient/pharmacies` as never} className={`${BTN_PRIMARY} mt-3 w-full`}>{t.order}</Link>
        </Section>
        <Section icon={PackageSearch} title={t.orders}>
          {orders.data?.data.length ? <ul className="space-y-2">{orders.data.data.slice(0, 3).map((o) => <li key={o.id}><Link className={row} href={`${prefix}/patient/orders/${o.id}` as never}><span className="min-w-0 truncate">{o.pharmacy.name}</span><OrderChip status={o.status} /></Link></li>)}</ul> : <Muted>{t.none}</Muted>}
        </Section>
        <Section icon={Wallet} title={t.pays}>
          {pays.data?.data.length ? <ul className="space-y-2">{pays.data.data.slice(0, 3).map((p) => <li key={p.id}><Link className={row} href={`${prefix}/patient/payments/${p.id}` as never}><b className="clinical-num">{money(p.due_egp, locale)}</b><PayChip status={p.status} /></Link></li>)}</ul> : <Muted>{t.none}</Muted>}
        </Section>
      </div>
    </div>
  );
}
