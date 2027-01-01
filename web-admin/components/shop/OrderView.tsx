'use client';

import type { OrderDto, PostalAddress } from '@smarthealth/contracts';
import { Bike, CreditCard, MapPin, Minus, PackageSearch, Pencil, Phone, Pill, Plus, Replace } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AskButton, Chip, Row } from '@/components/care/ui';
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { addressLine } from '@/components/map/AddressFields';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { PayChip } from '@/components/pay/labels';
import { localPhone } from '@/components/profile/ProfilePage';
import { useGet, useSend } from '@/lib/api/hooks';
import { cairoFormat } from '@/lib/cairo';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';
import { OrderChip, OrderTimeline } from './order-status';

const TEXT = defineText(
  {
    order: 'طلب', track: 'متابعة الطلب', eta: 'الوصول المتوقع', retry: 'هنجرّب تاني', courier: 'المندوب', call: 'كلّم', items: 'الأدوية', edit: 'عدّل الكميات', save: 'احفظ التعديل', back: 'رجوع', editNote: 'تقدر تعدّل لحد ما الصيدلي يراجع الطلب.', less: 'قلّل', more: 'زوّد',
    sub: 'الصيدلية بتقترح بديل بنفس المادة الفعالة:', yes: 'موافق على البديل', no: 'لأ، رجّعلي فلوسه', packed: 'اتجهّز', partial: 'جزء من الطلب مكانش موجود، وفلوسه بترجعلك.', subtotal: 'الأدوية', fee: 'التوصيل', total: 'الإجمالي', pay: 'الدفع', cancel: 'الغي الطلب', cancelQ: 'متأكد؟ لو دفعت هترجعلك فلوسك.', address: 'العنوان', pickup: 'استلام من الصيدلية', approval: 'محتاج موافقة الصيدلي',
  },
  {
    order: 'Order', track: 'Where it is', eta: 'Expected', retry: 'Next try', courier: 'Courier', call: 'Call', items: 'Medicines', edit: 'Change amounts', save: 'Save the change', back: 'Back', editNote: 'You can change it until the pharmacist checks the order.', less: 'Less', more: 'More',
    sub: 'The pharmacy suggests a substitute with the same active ingredient:', yes: 'I accept the substitute', no: 'No, give the money back', packed: 'Packed', partial: 'Part of the order was not available and its price comes back to you.', subtotal: 'Medicines', fee: 'Delivery', total: 'Total', pay: 'Payment', cancel: 'Cancel the order', cancelQ: 'Are you sure? If you paid, you get your money back.', address: 'Address', pickup: 'Pick up at the pharmacy', approval: 'Requires pharmacist approval',
  },
);

export function OrderView({ id }: { id: string }) {
  const t = useText(TEXT);
  const { locale, en, prefix } = useLang();
  const fmt = cairoFormat(locale);
  const q = useGet<OrderDto>(`/v1/orders/${id}`, { every: 20_000 });
  const [amounts, setAmounts] = useState<Record<string, number> | null>(null);
  const act = useSend<OrderDto>({ refresh: ['/v1/orders', '/v1/payments'], onDone: () => setAmounts(null) });
  const o = q.data;
  if (q.error && !o) return <ProblemAlert error={q.error} onRetry={() => void q.refetch()} />;
  if (!o) return <SkeletonRows shape="timeline" />;
  const left = amounts ? o.items.filter((i) => (amounts[i.key] ?? i.quantity) > 0) : o.items;
  const answer = (key: string, approve: boolean) => act.mutate({ path: `/v1/orders/${id}/substitute`, body: { key, approve } });
  return (
    <div className="mx-auto max-w-5xl space-y-5" data-testid="order" data-status={o.status}>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 flex-1 text-lg font-extrabold text-foreground">{t.order} <bdi className="clinical-num">{o.number}</bdi> · {o.pharmacy.name}</h1>
        <OrderChip status={o.status} />
      </div>
      {act.error ? <ProblemAlert error={act.error} onRetry={() => void q.refetch()} /> : null}
      <div className="grid items-start gap-5 lg:grid-cols-[2fr_3fr]">
        <Section icon={PackageSearch} title={t.track} testId="tracking">
          <OrderTimeline order={o} />
          <div className="mt-2 space-y-2 border-t border-border pt-3 text-sm">
            {o.eta && !['delivered', 'cancelled', 'cod_refused'].includes(o.status) ? <p>{t.eta}: <b className="clinical-num">{fmt.when(o.eta)}</b></p> : null}
            {o.status === 'delivery_failed' && o.next_attempt_at ? <p>{t.retry}: <b className="clinical-num">{fmt.when(o.next_attempt_at)}</b></p> : null}
            {o.courier ? <p className="flex flex-wrap items-center gap-2"><Bike className="h-4 w-4 text-primary" aria-hidden="true" />{t.courier}: <b>{o.courier.name}</b>{o.courier.phone ? <a className={BTN_SECONDARY} href={`tel:${o.courier.phone}`}><Phone className="h-4 w-4" aria-hidden="true" />{t.call}</a> : null}</p> : null}
            <p className="flex items-start gap-2 text-muted-foreground"><MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{o.delivery ? <span>{addressLine(o.delivery.address as PostalAddress, locale)} · <bdi className="clinical-num">{localPhone(o.delivery.phone)}</bdi></span> : t.pickup}</p>
            {o.pharmacy.phone ? <a className={`${BTN_SECONDARY} w-full`} href={`tel:${o.pharmacy.phone}`}><Phone className="h-4 w-4" aria-hidden="true" />{t.call} {o.pharmacy.name}</a> : null}
          </div>
        </Section>
        <Section icon={Pill} title={t.items} testId="order-items" action={o.status === 'placed' && !amounts ? <button type="button" data-testid="edit-order" className={BTN_SECONDARY} onClick={() => setAmounts({})}><Pencil className="h-4 w-4" aria-hidden="true" />{t.edit}</button> : undefined}>
          {amounts ? <p className="mb-3 text-sm text-muted-foreground">{t.editNote}</p> : null}
          {o.partial_dispensed ? <p data-testid="partial" className="mb-3 rounded-xl bg-warning-surface p-3 text-sm font-semibold text-foreground">{t.partial}</p> : null}
          <ul className="divide-y divide-border">
            {o.items.map((i) => {
              const name = en ? i.name : i.name_ar || i.name;
              const n = amounts?.[i.key] ?? i.quantity;
              return (
                <li key={i.key} data-testid="order-item" className="space-y-2 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1"><b className="text-foreground">{name}</b> <bdi className="text-xs text-muted-foreground">{i.strength}</bdi></span>
                    {amounts ? (
                      <span className="flex items-center rounded-xl border border-border">
                        <button type="button" data-icon-only aria-label={`${t.less} ${name}`} className="flex h-11 w-11 items-center justify-center" onClick={() => setAmounts({ ...amounts, [i.key]: Math.max(0, n - 1) })}><Minus className="h-4 w-4" aria-hidden="true" /></button>
                        <span className="clinical-num min-w-8 text-center font-bold">{n}</span>
                        <button type="button" data-testid="edit-more" data-icon-only aria-label={`${t.more} ${name}`} className="flex h-11 w-11 items-center justify-center" onClick={() => setAmounts({ ...amounts, [i.key]: Math.min(50, n + 1) })}><Plus className="h-4 w-4" aria-hidden="true" /></button>
                      </span>
                    ) : <span className="clinical-num text-sm">× {i.quantity}{i.packed !== null && i.packed !== i.quantity ? ` · ${t.packed} ${i.packed}` : ''}</span>}
                    <b className="clinical-num text-sm">{money(i.unit_price_egp * n, locale)}</b>
                  </div>
                  {i.needs_approval && o.status === 'placed' ? <Chip tone="warn">{t.approval}</Chip> : null}
                  {i.substitute && i.substitute.approved === null ? (
                    <div data-testid="substitute-offer" className="space-y-2 rounded-2xl border border-primary/40 bg-primary/10 p-3 text-sm">
                      <p className="flex items-start gap-2 font-semibold text-foreground"><Replace className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{t.sub} <span><bdi>{i.substitute.name}</bdi> · <span className="clinical-num">{money(i.substitute.unit_price_egp, locale)}</span></span></p>
                      <div className="flex flex-wrap gap-2"><button type="button" data-testid="substitute-yes" className={BTN_PRIMARY} disabled={act.isPending} onClick={() => answer(i.key, true)}>{t.yes}</button><button type="button" data-testid="substitute-no" className={BTN_SECONDARY} disabled={act.isPending} onClick={() => answer(i.key, false)}>{t.no}</button></div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {amounts ? (
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              <button type="button" data-testid="save-order" className={BTN_PRIMARY} disabled={act.isPending || left.length === 0} onClick={() => act.mutate({ path: `/v1/orders/${id}`, method: 'PUT', body: { version: o.version, items: left.map((i) => ({ drug_id: i.drug_id, quantity: amounts[i.key] ?? i.quantity, prescription_item_id: i.prescription_item_id })) } })}>{t.save}</button>
              <button type="button" className={BTN_SECONDARY} onClick={() => setAmounts(null)}>{t.back}</button>
            </div>
          ) : (
            <div className="border-t border-border pt-3">
              <Row label={t.subtotal}>{money(o.subtotal_egp, locale)}</Row>
              {o.delivery_fee_egp ? <Row label={t.fee}>{money(o.delivery_fee_egp, locale)}</Row> : null}
              <Row label={t.total} strong>{money(o.total_egp, locale)}</Row>
            </div>
          )}
          {o.payment ? <Link data-testid="order-payment" className={`${BTN_SECONDARY} mt-3 w-full`} href={`${prefix}/patient/payments/${o.payment.id}` as never}><CreditCard className="h-4 w-4" aria-hidden="true" />{t.pay}<PayChip status={o.payment.status} /></Link> : null}
          {['placed', 'pharmacist_verified'].includes(o.status) ? <div className="mt-3"><AskButton danger label={t.cancel} question={t.cancelQ} reason="optional" disabled={act.isPending} testId="cancel-order" onSend={({ reason }) => act.mutate({ path: `/v1/orders/${id}/cancel`, body: { reason } })} /></div> : null}
        </Section>
      </div>
    </div>
  );
}
