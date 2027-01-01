'use client';

import type { OrderDto, PostalAddress, RefDrugsResponseSchema } from '@smarthealth/contracts';
import { AlertTriangle, Bike, ClipboardList, MapPin, PackageCheck, PhoneCall, Repeat, ShieldCheck, ShieldX, Undo2 } from 'lucide-react';
import { useState } from 'react';
import type { z } from 'zod';
import { AskButton, Chip, Field, Row, Tabs } from '@/components/care/ui';
import { BTN_PRIMARY, FIELD } from '@/components/common/controls';
import { EmptyState } from '@/components/common/EmptyState';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { addressLine } from '@/components/map/AddressFields';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { PayChip } from '@/components/pay/labels';
import { OrderChip } from '@/components/shop/order-status';
import { useGet, useSend } from '@/lib/api/hooks';
import { useRights } from '@/lib/auth/current-role';
import { cairoFormat } from '@/lib/cairo';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';
import { cn } from '@/lib/utils';

const TEXT = defineText(
  {
    title: 'طلبات التوصيل والاستلام', views: 'عرض', active: 'شغالة', done: 'خلصت', all: 'الكل', empty: 'مفيش طلبات هنا', delivery: 'توصيل', pickup: 'استلام من الصيدلية', rx: 'بروشتة', otc: 'من غير روشتة', controlled: 'جدول', over: 'أكتر من اللي مكتوب في الروشتة', allow: 'موافق على الكمية', subtotal: 'الأدوية', fee: 'التوصيل', total: 'الإجمالي',
    sealOk: 'ختم الروشتة سليم', sealBad: 'ختم الروشتة مش سليم. متصرفش الطلب.', sealWait: 'الختم بيتفحص لما تضغط "راجعت الطلب".', verify: 'راجعت الطلب والروشتة', pack: 'الطلب اتجهّز', packHint: 'لو صنف ناقص، اكتب الكمية اللي اتجهزت فعلًا. فرق السعر بيرجع للعميل تلقائي.', packed: 'اتجهّز', of: 'من', swap: 'اقترح بديل', swapHint: 'نفس المادة الفعالة والتركيز. العميل لازم يوافق.', swapWait: 'مستني موافقة العميل', swapYes: 'العميل وافق', swapNo: 'العميل رفض',
    courier: 'اسم المندوب', courierPhone: 'موبايل المندوب (اختياري)', go: 'خرج للتوصيل', delivered: 'اتسلّم', cash: 'الكاش اللي اتحصّل', deliveredQ: 'الطلب وصل للعميل؟', refused: 'رفض يستلم', refusedQ: 'الأصناف هترجع للمخزون، والرفض بيتسجّل على الحساب.', away: 'مردّش / مش موجود', awayQ: 'هنعيد المحاولة. اكتب اللي حصل لو تحب.', back: 'رجع الصيدلية', backQ: 'الأصناف هترجع للمخزون والطلب يتقفل.', cancel: 'الغي الطلب', cancelQ: 'السبب (بيوصل للعميل)', tries: 'محاولات التوصيل', waitPay: 'مستني الدفع يتأكد قبل التجهيز.', map: 'افتح الخريطة', handed: 'العميل استلم', note: 'ملاحظة العميل',
  },
  {
    title: 'Delivery and pick-up orders', views: 'Show', active: 'Open', done: 'Finished', all: 'All', empty: 'No orders here', delivery: 'Delivery', pickup: 'Pick-up', rx: 'Prescription', otc: 'No prescription needed', controlled: 'Controlled', over: 'More than prescribed', allow: 'Allow this quantity', subtotal: 'Medicines', fee: 'Delivery', total: 'Total',
    sealOk: 'Prescription seal is valid', sealBad: 'The prescription seal is not valid. Do not dispense.', sealWait: 'The seal is checked when you press "Order checked".', verify: 'Order checked', pack: 'Order packed', packHint: 'If something is missing, write what you really packed. The difference goes back to the customer automatically.', packed: 'Packed', of: 'of', swap: 'Offer a substitute', swapHint: 'Same active ingredient and strength. The customer has to agree.', swapWait: 'Waiting for the customer', swapYes: 'Customer agreed', swapNo: 'Customer declined',
    courier: 'Name of the courier', courierPhone: 'Mobile of the courier (optional)', go: 'Out for delivery', delivered: 'Delivered', cash: 'Cash collected', deliveredQ: 'Has the customer got the order?', refused: 'Customer refused it', refusedQ: 'The items go back on the shelf and the refusal is noted on the account.', away: 'Nobody answered', awayQ: 'We try again. Write what happened if you like.', back: 'Back in the pharmacy', backQ: 'The items go back on the shelf and the order is closed.', cancel: 'Cancel the order', cancelQ: 'Reason (the customer sees it)', tries: 'Delivery attempts', waitPay: 'Waiting for the payment before packing.', map: 'Open the map', handed: 'Customer has it', note: 'Note from the customer',
  },
);

function Swap({ item, busy, onPick, onClose }: { item: OrderDto['items'][number]; busy: boolean; onPick: (drugId: string) => void; onClose: () => void }) {
  const t = useText(TEXT);
  const { locale, en } = useLang();
  const q = useGet<z.infer<typeof RefDrugsResponseSchema>>(`/v1/ref/drugs?equivalent_to=${encodeURIComponent(item.drug_id)}&limit=12`);
  return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-3">
      <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">{t.swapHint}<button type="button" className="min-h-11 px-2 text-lg" aria-label="×" onClick={onClose}>×</button></p>
      {q.error ? <ProblemAlert error={q.error} /> : null}
      {q.isLoading ? <SkeletonRows rows={1} /> : null}
      <ul className="max-h-56 space-y-1.5 overflow-y-auto">
        {q.data?.data.filter((d) => d.id !== item.drug_id && !d.is_controlled).map((d) => <li key={d.id}><button type="button" data-testid="swap-pick" disabled={busy} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-border px-3 text-start text-sm hover:bg-muted" onClick={() => onPick(d.id)}><bdi>{en ? d.brand_name : d.brand_name_ar}</bdi><span className="clinical-num text-xs">{d.price_egp === null ? '' : money(d.price_egp, locale)}</span></button></li>)}
      </ul>
    </div>
  );
}

function OrderCard({ o }: { o: OrderDto }) {
  const t = useText(TEXT);
  const { locale, en } = useLang();
  const fmt = cairoFormat(locale);
  const rights = useRights();
  const mayCheck = rights.includes('prescription:verify');
  const mayPack = rights.includes('prescription:dispense');
  const act = useSend({ refresh: ['/v1/pharmacy', '/v1/desk'] });
  const busy = act.isPending;
  const base = `/v1/pharmacy/orders/${o.id}`;
  const send = (path: string, body: object = {}) => act.mutate({ path: `${base}/${path}`, body });
  const [allowed, setAllowed] = useState<string[]>([]);
  const [packed, setPacked] = useState<Record<string, number>>({});
  const [swap, setSwap] = useState<string | null>(null);
  const [courier, setCourier] = useState({ name: '', phone: '' });
  const closed = ['delivered', 'cancelled', 'cod_refused'].includes(o.status);
  const cash = o.payment?.method === 'CASH' && o.payment.status !== 'CONFIRMED';
  const paid = ['CONFIRMED', 'PARTIALLY_REFUNDED'].includes(o.payment?.status ?? '');
  const ready = paid || o.payment?.method === 'CASH' || !o.payment;
  const address = o.delivery?.address as PostalAddress | undefined;
  const overLines = o.items.filter((i) => i.needs_approval && o.status === 'placed');
  return (
    <li data-testid="pharmacy-order" data-status={o.status} className="space-y-3 rounded-2xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-start gap-2">
        <p className="min-w-0 flex-1"><b className="clinical-num block text-foreground"><bdi>{o.number}</bdi></b><span className="text-sm text-foreground">{o.patient_name}</span><span className="block text-xs text-muted-foreground">{t[o.fulfilment]} · <span className="clinical-num">{fmt.when(o.created_at)}</span></span></p>
        {o.payment ? <PayChip status={o.payment.status} /> : null}<OrderChip status={o.status} />
      </div>
      <ul className="divide-y divide-border rounded-xl border border-border">
        {o.items.map((i) => (
          <li key={i.key} data-testid="order-line" className="space-y-2 p-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="min-w-0 flex-1"><b className="text-foreground">{en ? i.name : i.name_ar}</b> <bdi className="text-xs text-muted-foreground">{i.strength}</bdi></span>
              <Chip tone={i.requires_prescription ? 'info' : 'quiet'}>{i.rx_number ? <bdi>{i.rx_number}</bdi> : i.requires_prescription ? t.rx : t.otc}</Chip>
              {i.is_controlled ? <Chip tone="bad">{t.controlled}</Chip> : null}
              <b className="clinical-num">× {i.packed ?? i.quantity}{i.packed !== null && i.packed !== i.quantity ? ` ${t.of} ${i.quantity}` : ''}</b>
            </div>
            {i.needs_approval ? <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-warning"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />{t.over}{o.status === 'placed' && mayCheck ? <span className="ms-auto inline-flex items-center gap-2 text-foreground"><input type="checkbox" data-testid="allow-over" className="h-5 w-5" checked={allowed.includes(i.key)} onChange={(e) => setAllowed(e.target.checked ? [...allowed, i.key] : allowed.filter((k) => k !== i.key))} />{t.allow}</span> : null}</label> : null}
            {i.substitute ? <p className="text-xs font-semibold text-foreground"><Repeat className="me-1 inline h-4 w-4 text-primary" aria-hidden="true" /><bdi>{i.substitute.name}</bdi> · <span className="clinical-num">{money(i.substitute.unit_price_egp, locale)}</span> · {i.substitute.approved === null ? t.swapWait : i.substitute.approved ? t.swapYes : t.swapNo}</p> : null}
            {mayPack && o.status === 'pharmacist_verified' ? <label className="flex items-center gap-2 text-xs text-muted-foreground">{t.packed}<input type="number" min={0} max={i.quantity} data-testid="packed" value={packed[i.key] ?? i.quantity} onChange={(e) => setPacked({ ...packed, [i.key]: Math.max(0, Math.min(i.quantity, e.target.valueAsNumber || 0)) })} className={cn(FIELD, 'clinical-num w-20')} /> {t.of} {i.quantity}</label> : null}
            {mayCheck && ['placed', 'pharmacist_verified'].includes(o.status) && !i.substitute && !i.is_controlled ? swap === i.key ? <Swap item={i} busy={busy} onClose={() => setSwap(null)} onPick={(drug_id) => { send('substitute', { key: i.key, drug_id }); setSwap(null); }} /> : <button type="button" data-testid="swap" className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-primary" onClick={() => setSwap(i.key)}><Repeat className="h-4 w-4" aria-hidden="true" />{t.swap}</button> : null}
          </li>
        ))}
      </ul>
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        <div><Row label={t.subtotal}>{money(o.subtotal_egp, locale)}</Row>{o.fulfilment === 'delivery' ? <Row label={t.fee}>{money(o.delivery_fee_egp, locale)}</Row> : null}<Row strong label={t.total}>{money(o.total_egp, locale)}</Row></div>
        {o.delivery && address ? (
          <div className="space-y-1 text-sm">
            <p className="flex items-start gap-1.5 text-foreground"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{addressLine(address, locale)}</p>
            <p className="flex flex-wrap gap-3">{[o.delivery.phone, o.delivery.backup_phone].filter(Boolean).map((p) => <a key={p} href={`tel:${p}`} className="clinical-num inline-flex min-h-11 items-center gap-1 font-semibold text-primary" dir="ltr"><PhoneCall className="h-4 w-4" aria-hidden="true" />{p}</a>)}{address.geo ? <a className="inline-flex min-h-11 items-center font-semibold text-primary underline" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${address.geo.lat},${address.geo.lng}`}>{t.map}</a> : null}</p>
            {o.delivery.note ? <p className="text-xs text-muted-foreground">{t.note}: {o.delivery.note}</p> : null}
          </div>
        ) : null}
      </div>
      {o.note ? <p className="text-xs text-muted-foreground">{t.note}: {o.note}</p> : null}
      {o.items.some((i) => i.prescription_item_id) ? (
        <p data-testid="seal" data-ok={String(o.signature_ok)} className={`flex items-center gap-2 text-sm font-semibold ${o.signature_ok === false ? 'text-destructive' : o.signature_ok ? 'text-success' : 'text-muted-foreground'}`}>{o.signature_ok === false ? <ShieldX className="h-5 w-5" aria-hidden="true" /> : <ShieldCheck className="h-5 w-5" aria-hidden="true" />}{o.signature_ok === null ? t.sealWait : o.signature_ok ? t.sealOk : t.sealBad}</p>
      ) : null}
      {o.attempts > 0 ? <p className="text-xs text-muted-foreground">{t.tries}: <span className="clinical-num">{o.attempts}</span></p> : null}
      {act.error ? <ProblemAlert error={act.error} /> : null}
      {!closed ? (
        <div className="flex flex-wrap items-end gap-2">
          {o.status === 'placed' && mayCheck ? <button type="button" data-testid="verify-order" className={BTN_PRIMARY} disabled={busy || overLines.some((i) => !allowed.includes(i.key))} onClick={() => send('verify', { version: o.version, approved_keys: allowed })}><ShieldCheck className="h-4 w-4" aria-hidden="true" />{t.verify}</button> : null}
          {o.status === 'pharmacist_verified' && mayPack ? (
            <>
              <p className="w-full text-xs text-muted-foreground">{ready ? t.packHint : t.waitPay}</p>
              <button type="button" data-testid="pack-order" className={BTN_PRIMARY} disabled={busy || !ready || o.items.some((i) => i.substitute?.approved === null)} onClick={() => send('pack', { version: o.version, packed: o.items.filter((i) => packed[i.key] !== undefined && packed[i.key] !== i.quantity).map((i) => ({ key: i.key, quantity: packed[i.key] })) })}><PackageCheck className="h-4 w-4" aria-hidden="true" />{t.pack}</button>
            </>
          ) : null}
          {o.fulfilment === 'delivery' && ['preparing', 'delivery_failed'].includes(o.status) ? (
            <form className="flex w-full flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); send('dispatch', { courier_name: courier.name.trim(), ...(courier.phone.trim() ? { courier_phone: courier.phone.trim() } : {}) }); }}>
              <Field label={t.courier} className="min-w-40 flex-1"><input required minLength={2} maxLength={80} data-testid="courier" value={courier.name} onChange={(e) => setCourier({ ...courier, name: e.target.value })} className={FIELD} /></Field>
              <Field label={t.courierPhone} className="min-w-40 flex-1"><input type="tel" dir="ltr" pattern="(?:\+?20|0)1[0125][0-9]{8}" value={courier.phone} onChange={(e) => setCourier({ ...courier, phone: e.target.value })} className={`${FIELD} clinical-num`} /></Field>
              <button type="submit" data-testid="dispatch" className={BTN_PRIMARY} disabled={busy}><Bike className="h-4 w-4" aria-hidden="true" />{t.go}</button>
            </form>
          ) : null}
          {o.status === 'out_for_delivery' || o.status === 'ready_for_pickup' ? (
            <>
              <AskButton icon={PackageCheck} label={o.fulfilment === 'pickup' ? t.handed : t.delivered} question={t.deliveredQ} reason={false} amount={cash ? { label: t.cash, value: o.total_egp } : undefined} disabled={busy} testId="delivered" onSend={({ amount }) => send('result', { result: 'delivered', ...(cash ? { cash_egp: amount } : {}) })} />
              {o.fulfilment === 'delivery' ? <AskButton label={t.away} question={t.awayQ} reason="optional" disabled={busy} testId="unreachable" onSend={({ reason }) => send('result', { result: 'unreachable', ...(reason ? { note: reason } : {}) })} /> : null}
              {cash ? <AskButton danger label={t.refused} question={t.refusedQ} reason="optional" disabled={busy} testId="refused" onSend={({ reason }) => send('result', { result: 'cod_refused', ...(reason ? { note: reason } : {}) })} /> : null}
            </>
          ) : null}
          {o.status === 'delivery_failed' ? <AskButton danger icon={Undo2} label={t.back} question={t.backQ} reason="optional" disabled={busy} testId="returned" onSend={({ reason }) => send('result', { result: 'returned', ...(reason ? { note: reason } : {}) })} /> : null}
          {['placed', 'pharmacist_verified', 'preparing', 'ready_for_pickup'].includes(o.status) ? <AskButton danger label={t.cancel} question={t.cancelQ} disabled={busy} testId="cancel-order" onSend={({ reason }) => send('cancel', { reason })} /> : null}
        </div>
      ) : o.courier ? <p className="text-xs text-muted-foreground">{t.courier}: {o.courier.name}</p> : null}
    </li>
  );
}

export function PharmacyOrders() {
  const t = useText(TEXT);
  const [view, setView] = useState<'active' | 'done' | 'all'>('active');
  const q = useGet<{ data: OrderDto[] }>(`/v1/pharmacy/orders?view=${view}`, { every: 30_000 });
  return (
    <Section icon={ClipboardList} title={t.title} testId="pharmacy-orders">
      <div className="space-y-4">
        <Tabs label={t.views} value={view} onChange={setView} items={(['active', 'done', 'all'] as const).map((id) => ({ id, label: t[id] }))} />
        {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
        {q.isLoading ? <SkeletonRows /> : null}
        {q.data?.data.length === 0 ? <EmptyState title={t.empty} /> : null}
        <ul className="grid items-start gap-4 xl:grid-cols-2" data-guide="list">{q.data?.data.map((o) => <OrderCard key={`${o.id}-${o.version}`} o={o} />)}</ul>
      </div>
    </Section>
  );
}
