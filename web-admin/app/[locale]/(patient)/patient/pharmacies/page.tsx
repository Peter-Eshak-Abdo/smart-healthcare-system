'use client';

import type { PharmacyListing, ProfileResponse } from '@smarthealth/contracts';
import { Bike, LocateFixed, MapPin, PackageCheck, Phone, ShoppingCart, Store } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Chip, Toggle } from '@/components/care/ui';
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/common/controls';
import { EmptyState } from '@/components/common/EmptyState';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { GeoSelects } from '@/components/map/AddressFields';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { useGet } from '@/lib/api/hooks';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';
import { localPhone } from '@/components/profile/ProfilePage';

const TEXT = defineText(
  {
    title: 'اختار صيدلية', near: 'رتّب حسب الأقرب ليا', delivers: 'بتوصّل لحد عندي', km: 'كم', open: 'فاتحة', closed: 'قافلة دلوقتي', always: '٢٤ ساعة', delivery: 'توصيل', pickup: 'استلام من الصيدلية', free: 'مجاني', notHere: 'مش بتوصّل للحي ده',
    min: 'دقيقة', match: 'من أدوية روشتاتك موجودة', order: 'اطلب من هنا', empty: 'مفيش صيدليات مشتركة هنا', hint: 'جرّب محافظة أو حي تاني، أو شيل علامة التوصيل.', denied: 'المتصفح مش سامح بالموقع. اختار المحافظة والحي.',
  },
  {
    title: 'Choose a pharmacy', near: 'Nearest to me first', delivers: 'Delivers to me', km: 'km', open: 'Open', closed: 'Closed now', always: '24 hours', delivery: 'Delivery', pickup: 'Pick up', free: 'free', notHere: 'Does not deliver to this district',
    min: 'min', match: 'of your prescribed medicines in stock', order: 'Order here', empty: 'No partner pharmacies here', hint: 'Try another governorate or district, or switch off the delivery filter.', denied: 'The browser does not allow the location. Choose the governorate and district.',
  },
);

export default function PharmaciesPage() {
  const t = useText(TEXT);
  const { locale, prefix } = useLang();
  const profile = useGet<ProfileResponse>('/v1/me/profile');
  const [place, setPlace] = useState<{ governorate: string; district: string } | null>(null);
  const [at, setAt] = useState<{ lat: number; lng: number } | null>(null);
  const [delivers, setDelivers] = useState(false);
  const [denied, setDenied] = useState(false);
  const home = profile.data?.address;
  useEffect(() => {
    if (place || (!profile.data && !profile.error)) return;
    setPlace({ governorate: home?.governorate ?? '', district: home?.district ?? '' });
    if (home?.geo) setAt(home.geo);
  }, [place, profile.data, profile.error, home]);
  const params = new URLSearchParams({
    ...(place?.governorate ? { governorate: place.governorate } : {}),
    ...(place?.district ? { district: place.district } : {}),
    // Three decimals are about 100 metres: enough for a distance, and not the exact door.
    ...(at ? { lat: at.lat.toFixed(3), lng: at.lng.toFixed(3) } : {}),
    ...(delivers && place?.district ? { delivers: 'true' } : {}),
  });
  const q = useGet<{ data: PharmacyListing[] }>(place ? `/v1/pharmacies?${params}` : null, { keep: true });
  return (
    <div className="mx-auto max-w-5xl">
      <Section icon={Store} title={t.title} testId="pharmacies">
        <div className="mb-5 space-y-3">
          <GeoSelects optional governorate={place?.governorate ?? ''} district={place?.district ?? ''} onChange={setPlace} />
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" className={BTN_SECONDARY} onClick={() => navigator.geolocation?.getCurrentPosition(({ coords }) => { setDenied(false); setAt({ lat: coords.latitude, lng: coords.longitude }); }, () => setDenied(true), { timeout: 10_000 })}>
              <LocateFixed className="h-4 w-4" aria-hidden="true" />{t.near}
            </button>
            {place?.district ? <Toggle testId="delivers" checked={delivers} onChange={setDelivers} label={t.delivers} /> : null}
          </div>
          {denied ? <p role="status" className="text-sm font-semibold text-warning">{t.denied}</p> : null}
        </div>
        {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
        {!q.data && !q.error ? <SkeletonRows shape="rx" /> : null}
        {q.data?.data.length === 0 ? <EmptyState title={t.empty} description={t.hint} /> : null}
        <ul className="grid gap-4 lg:grid-cols-2" data-guide="list">
          {q.data?.data.map((p) => (
            <li key={p.id} data-testid="pharmacy-card" className="flex flex-col gap-3 rounded-2xl border border-border bg-background p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-foreground">{p.name}</h3>
                  <p className="flex items-start gap-1 text-sm text-muted-foreground"><MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{p.address ?? '—'}{p.distance_km !== null ? <span className="clinical-num shrink-0"> · {p.distance_km} {t.km}</span> : null}</p>
                </div>
                <Chip tone={p.open_now ? 'good' : 'quiet'}>{p.always_open ? t.always : p.open_now ? t.open : t.closed}</Chip>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                {p.stock_match.wanted > 0 ? <Chip tone={p.stock_match.available === p.stock_match.wanted ? 'good' : 'warn'} testId="stock-match"><PackageCheck className="h-3.5 w-3.5" aria-hidden="true" /><span className="clinical-num">{p.stock_match.available}/{p.stock_match.wanted}</span> {t.match}</Chip> : null}
                {p.delivery && p.delivery_fee_egp !== null ? <Chip tone="info"><Bike className="h-3.5 w-3.5" aria-hidden="true" />{t.delivery} {p.delivery_fee_egp === 0 ? t.free : money(p.delivery_fee_egp, locale)}{p.eta_minutes ? <span className="clinical-num"> · {p.eta_minutes} {t.min}</span> : null}</Chip> : p.delivery && place?.district ? <Chip>{t.notHere}</Chip> : p.delivery ? <Chip tone="info"><Bike className="h-3.5 w-3.5" aria-hidden="true" />{t.delivery}</Chip> : null}
                {p.pickup ? <Chip><Store className="h-3.5 w-3.5" aria-hidden="true" />{t.pickup}</Chip> : null}
              </div>
              <div className="mt-auto flex flex-wrap gap-2">
                <Link data-testid="order-here" className={`${BTN_PRIMARY} flex-1`} href={`${prefix}/patient/pharmacies/${p.id}` as never}><ShoppingCart className="h-4 w-4" aria-hidden="true" />{t.order}</Link>
                {p.phone ? <a className={BTN_SECONDARY} href={`tel:${p.phone}`} aria-label={`${p.name} ${localPhone(p.phone)}`} data-icon-only><Phone className="h-4 w-4" aria-hidden="true" /></a> : null}
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
