'use client';

import type { CatalogItem, OrderDto, PaymentDto, PostalAddress, PrefillCartResponse, ProfileResponse, QuoteResponse } from '@smarthealth/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Bike, MapPin, Plus, Search, ShoppingCart, Store } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Field, Row } from '@/components/care/ui';
import { BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { EmptyState } from '@/components/common/EmptyState';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { AddressFields, addressLine, EMPTY_ADDRESS, isCompleteAddress } from '@/components/map/AddressFields';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { MethodPicker, type Choice } from '@/components/pay/MethodPicker';
import { localPhone } from '@/components/profile/ProfilePage';
import { apiFetch } from '@/lib/api/client';
import { ApiRequestError } from '@/lib/api/errors';
import { useGet, useSend } from '@/lib/api/hooks';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';
import { useCart, withQuantity, type CartItem } from '@/stores/cart.store';
import { CartLine } from './Lines';

const TEXT = defineText(
  {
    cart: 'السلة', fromRx: 'جهّزنالك أدوية روشتاتك اللي لسه مصرفتهاش.', empty: 'السلة فاضية', emptyHint: 'دوّر على دوا من غير روشتة وضيفه، أو هات روشتة من الدكتور.', refill: 'رجّع أدوية الروشتات', add: 'ضيف حاجة تانية', search: 'دوّر على دوا أو منتج', addOne: 'ضيف', none: 'مفيش نتيجة هنا',
    how: 'هتستلم إزاي؟', delivery: 'توصيل للبيت', pickup: 'هستلم من الصيدلية', address: 'عنوان التوصيل', change: 'غيّر العنوان', phone: 'موبايل الاستلام', backup: 'موبايل تاني (اختياري)', note: 'ملحوظة للمندوب (اختياري)',
    subtotal: 'الأدوية', fee: 'التوصيل', total: 'الإجمالي', eta: 'بيوصل خلال حوالي', ready: 'بيجهز خلال حوالي', min: 'دقيقة', go: 'أكّد الطلب', pick: 'اختار طريقة الدفع الأول',
    problem: { area_not_covered: 'الصيدلية مش بتوصّل للحي ده. غيّر العنوان، أو اختار الاستلام بنفسك، أو صيدلية تانية.', pharmacy_closed: 'الصيدلية قافلة دلوقتي. جرّب في مواعيد العمل أو اختار صيدلية تانية.', blocked_lines: 'في أدوية مينفعش تتطلب. شيلها أو عدّلها عشان تكمّل.', not_accepting: 'الصيدلية مش بتستقبل طلبات دلوقتي.' },
  },
  {
    cart: 'Cart', fromRx: 'The medicines of your prescriptions that were not dispensed yet are already here.', empty: 'The cart is empty', emptyHint: 'Search for something sold without a prescription and add it, or get a prescription from a doctor.', refill: 'Add my prescribed medicines again', add: 'Add something else', search: 'Search for a medicine or product', addOne: 'Add', none: 'Nothing found here',
    how: 'How do you want to get it?', delivery: 'Home delivery', pickup: 'I pick it up', address: 'Delivery address', change: 'Change the address', phone: 'Mobile for the courier', backup: 'Second mobile (optional)', note: 'Note for the courier (optional)',
    subtotal: 'Medicines', fee: 'Delivery', total: 'Total', eta: 'Arrives in about', ready: 'Ready in about', min: 'min', go: 'Confirm the order', pick: 'Choose how to pay first',
    problem: { area_not_covered: 'This pharmacy does not deliver to that district. Change the address, pick it up yourself, or choose another pharmacy.', pharmacy_closed: 'The pharmacy is closed now. Try during its opening hours or choose another one.', blocked_lines: 'Some medicines cannot be ordered. Remove or change them to go on.', not_accepting: 'The pharmacy takes no orders now.' },
  },
);

function AddMore({ pharmacyId, onAdd }: { pharmacyId: string; onAdd: (d: CatalogItem) => void }) {
  const t = useText(TEXT);
  const { locale, en } = useLang();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const q = useGet<{ data: CatalogItem[] }>(query.length >= 2 ? `/v1/pharmacies/${pharmacyId}/catalog?limit=12&query=${encodeURIComponent(query)}` : null, { keep: true });
  return (
    <div className="mt-5 space-y-3 border-t border-border pt-4" data-guide="otc">
      <Field label={t.add}>
        <span className="relative block"><Search className="pointer-events-none absolute start-3 top-3.5 h-4 w-4 text-muted-foreground" aria-hidden="true" /><input type="search" data-testid="otc-search" placeholder={t.search} value={text} onChange={(e) => setText(e.target.value)} className={`${FIELD} ps-9`} /></span>
      </Field>
      {q.error ? <ProblemAlert error={q.error} /> : null}
      {query.length >= 2 && q.data?.data.length === 0 ? <p className="text-sm text-muted-foreground">{t.none}</p> : null}
      <ul className="grid gap-2 sm:grid-cols-2">
        {query.length >= 2 ? q.data?.data.map((d) => (
          <li key={d.drug_id} className="flex items-center gap-2 rounded-xl border border-border bg-background p-2.5">
            <span className="min-w-0 flex-1 text-sm"><b className="block truncate text-foreground">{en ? d.name : d.name_ar || d.name}</b><span className="clinical-num text-xs text-muted-foreground">{money(d.price_egp, locale)}</span></span>
            <button type="button" data-testid="otc-add" aria-label={`${t.addOne} ${en ? d.name : d.name_ar || d.name}`} className={BTN_SECONDARY} disabled={d.available < 1} onClick={() => onAdd(d)}><Plus className="h-4 w-4" aria-hidden="true" />{t.addOne}</button>
          </li>
        )) : null}
      </ul>
    </div>
  );
}

const METHODS = [
  { method: 'INSTAPAY' as const, channels: [], available: true, note: null },
  { method: 'CASH' as const, channels: [], available: true, note: null },
  { method: 'FALLBACK_GATEWAY' as const, channels: ['card' as const, 'wallet' as const, 'fawry' as const], available: true, note: null },
];

/** From the prescriptions to a placed order, on one page. Prices, fees and limits are always asked from the server. */
export function Checkout({ pharmacyId }: { pharmacyId: string }) {
  const t = useText(TEXT);
  const { locale, prefix } = useLang();
  const router = useRouter();
  const items = useCart((s) => s.carts[pharmacyId]);
  const setCart = useCart((s) => s.set);
  const clear = useCart((s) => s.clear);
  const prefill = useGet<PrefillCartResponse>(`/v1/orders/prefill?pharmacy_id=${pharmacyId}`);
  const profile = useGet<ProfileResponse>('/v1/me/profile');
  const [fulfilment, setFulfilment] = useState<'delivery' | 'pickup'>('delivery');
  const [address, setAddress] = useState<PostalAddress | null>(null);
  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState('');
  const [backup, setBackup] = useState('');
  const [note, setNote] = useState('');
  const [choice, setChoice] = useState<Choice | null>(null);
  const put = (next: CartItem[]) => setCart(pharmacyId, next);
  const prescribed = (): CartItem[] => (prefill.data?.items ?? []).map((i) => ({ drug_id: i.drug_id, quantity: Math.max(1, Math.min(50, i.packs)), prescription_item_id: i.prescription_item_id }));

  useEffect(() => {
    if (items === undefined && prefill.data) put(prescribed());
  }, [items, prefill.data]);
  const filled = useRef(false);
  useEffect(() => {
    if (filled.current || !profile.data) return;
    filled.current = true;
    setAddress(profile.data.address);
    setEditing(!profile.data.address);
    setPhone(localPhone(profile.data.phone));
    setBackup(localPhone(profile.data.phone_secondary));
  }, [profile.data]);

  const body = { pharmacy_id: pharmacyId, fulfilment, district: fulfilment === 'delivery' ? address?.district || null : null, items: items ?? [] };
  const key = JSON.stringify(body);
  const [settled, setSettled] = useState(key);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(key), 250);
    return () => clearTimeout(timer);
  }, [key]);
  const quote = useQuery({
    queryKey: ['api', '/v1/orders/quote', settled],
    queryFn: () => apiFetch<QuoteResponse>('/v1/orders/quote', { method: 'POST', body: JSON.parse(settled) as object, idempotencyKey: crypto.randomUUID() }),
    enabled: (JSON.parse(settled) as typeof body).items.length > 0,
    placeholderData: keepPreviousData,
  });
  const q = items?.length ? quote.data : undefined;
  const place = useSend<{ order: OrderDto; payment: PaymentDto }>({
    refresh: ['/v1/orders', '/v1/payments', '/v1/pharmacies'],
    onDone: ({ order, payment }) => {
      clear(pharmacyId);
      router.replace(`${prefix}/patient/${payment.method === 'CASH' || payment.status === 'CONFIRMED' ? `orders/${order.id}` : `payments/${payment.id}`}` as never);
    },
  });
  // The reason of a refusal switches that way to pay off; the cart and the address stay as they are.
  const refusal = place.error instanceof ApiRequestError && place.error.code === 'PAY_METHOD_UNAVAILABLE' ? place.error.problem.detail : null;
  const methods = METHODS.map((m) => {
    const off = (m.method === 'INSTAPAY' && (refusal === 'instapay_outage' || refusal === 'payee_has_no_ipa')) || (m.method === 'FALLBACK_GATEWAY' && refusal === 'gateway_off');
    return off ? { ...m, available: false, note: refusal as 'instapay_outage' } : m;
  });
  const ready = Boolean(q?.can_order && settled === key && !quote.isFetching && choice && (fulfilment === 'pickup' || (address && isCompleteAddress(address) && phone)));

  if (prefill.error && !items) return <ProblemAlert error={prefill.error} onRetry={() => void prefill.refetch()} />;
  if (!items) return <SkeletonRows shape="rx" />;
  return (
    <form
      data-testid="checkout"
      className="mx-auto grid max-w-5xl items-start gap-5 lg:grid-cols-[3fr_2fr]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready || !choice || !q) return;
        place.mutate({
          path: '/v1/orders',
          body: { ...body, ...choice, expected_total_egp: q.total_egp, delivery: fulfilment === 'delivery' ? { address, phone, backup_phone: backup.trim() || null, note: note.trim() } : null },
        });
      }}
    >
      <div className="space-y-5">
        <Section icon={ShoppingCart} title={q ? `${t.cart} · ${q.pharmacy.name}` : t.cart} testId="cart">
          {items.length > 0 && prefill.data?.items.length ? <p className="mb-3 text-sm text-muted-foreground">{t.fromRx}</p> : null}
          {items.length === 0 ? <EmptyState title={t.empty} description={t.emptyHint} action={prefill.data?.items.length ? <button type="button" className={BTN_PRIMARY} onClick={() => put(prescribed())}>{t.refill}</button> : undefined} /> : null}
          {quote.error && items.length ? <ProblemAlert error={quote.error} onRetry={() => void quote.refetch()} /> : null}
          {items.length && !q && !quote.error ? <SkeletonRows shape="rx" /> : null}
          <ul className="space-y-3" data-guide="list">
            {q?.lines.filter((l) => items.some((i) => i.drug_id === l.drug_id && i.prescription_item_id === l.prescription_item_id)).map((l) => {
              const mine = items.find((i) => i.drug_id === l.drug_id && i.prescription_item_id === l.prescription_item_id)!;
              return <CartLine key={`${l.drug_id}-${l.prescription_item_id}`} line={{ ...l, quantity: mine.quantity }} onQuantity={(n) => put(withQuantity(items, { drug_id: l.drug_id, prescription_item_id: l.prescription_item_id }, n))} />;
            })}
          </ul>
          <AddMore pharmacyId={pharmacyId} onAdd={(d) => put(withQuantity(items, { drug_id: d.drug_id, prescription_item_id: null }, (items.find((i) => i.drug_id === d.drug_id && !i.prescription_item_id)?.quantity ?? 0) + 1))} />
        </Section>
        <Section icon={MapPin} title={t.how} testId="fulfilment">
          <div className="mb-4 flex flex-wrap gap-2" data-guide="fulfilment">
            <button type="button" data-testid="by-delivery" aria-pressed={fulfilment === 'delivery'} className={`${fulfilment === 'delivery' ? BTN_PRIMARY : BTN_SECONDARY} flex-1`} onClick={() => setFulfilment('delivery')}><Bike className="h-4 w-4" aria-hidden="true" />{t.delivery}</button>
            <button type="button" data-testid="by-pickup" aria-pressed={fulfilment === 'pickup'} className={`${fulfilment === 'pickup' ? BTN_PRIMARY : BTN_SECONDARY} flex-1`} onClick={() => setFulfilment('pickup')}><Store className="h-4 w-4" aria-hidden="true" />{t.pickup}</button>
          </div>
          {fulfilment === 'delivery' ? (
            <div className="space-y-4">
              {address && !editing ? (
                <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-background p-3">
                  <p data-testid="delivery-address" className="min-w-0 flex-1 text-sm text-foreground"><b className="block text-xs text-muted-foreground">{t.address}</b>{addressLine(address, locale)}</p>
                  <button type="button" data-testid="change-address" className={BTN_SECONDARY} onClick={() => setEditing(true)}>{t.change}</button>
                </div>
              ) : <AddressFields value={address ?? EMPTY_ADDRESS} onChange={setAddress} locateAtStart={!address} />}
              <div className="grid gap-3 sm:grid-cols-2">
                {([[t.phone, phone, setPhone, true], [t.backup, backup, setBackup, false]] as const).map(([label, value, set, need]) => (
                  <Field key={label} label={label}><input type="tel" inputMode="tel" dir="ltr" required={need} data-testid={need ? 'delivery-phone' : 'delivery-backup'} pattern="(?:\+?20|0)1[0125][0-9]{8}" value={value} onChange={(e) => set(e.target.value)} className={`${FIELD} clinical-num`} /></Field>
                ))}
              </div>
              <Field label={t.note}><input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} className={FIELD} /></Field>
            </div>
          ) : null}
        </Section>
      </div>
      <section data-testid="totals" data-guide="total" className="space-y-4 rounded-3xl border border-border bg-card p-5 shadow-sm lg:sticky lg:top-20">
        <div>
          <Row label={t.subtotal}>{money(q?.subtotal_egp ?? 0, locale)}</Row>
          {fulfilment === 'delivery' ? <Row label={t.fee}>{money(q?.delivery_fee_egp ?? 0, locale)}</Row> : null}
          <div className="mt-1 border-t border-border pt-1"><Row label={t.total} strong><span data-testid="order-total">{money(q?.total_egp ?? 0, locale)}</span></Row></div>
          {q?.eta_minutes ? <p className="text-xs text-muted-foreground">{fulfilment === 'delivery' ? t.eta : t.ready} <span className="clinical-num">{q.eta_minutes}</span> {t.min}</p> : null}
        </div>
        {q?.problem && !(q.problem === 'area_not_covered' && !body.district && fulfilment === 'delivery') ? <p role="alert" data-testid="order-problem" className="rounded-xl bg-warning-surface p-3 text-sm font-semibold text-foreground">{t.problem[q.problem]}</p> : null}
        <MethodPicker methods={methods} value={choice} onChange={setChoice} cashBlocked={q ? !q.cod_allowed : false} />
        {place.error ? <ProblemAlert error={place.error} onRetry={() => void quote.refetch()} /> : null}
        <button type="submit" data-testid="place-order" className={`${BTN_PRIMARY} w-full`} disabled={!ready || place.isPending}>{t.go}{q ? <span className="clinical-num">· {money(q.total_egp, locale)}</span> : null}</button>
        {!choice ? <p className="text-center text-xs text-muted-foreground">{t.pick}</p> : null}
      </section>
    </form>
  );
}
