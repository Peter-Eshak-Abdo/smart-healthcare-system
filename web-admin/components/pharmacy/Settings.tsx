'use client';

import { governorateOf } from '@smarthealth/contracts/geo';
import type { PharmacySettings, PharmacySettingsInput } from '@smarthealth/contracts';
import { Bike, Clock, Landmark, MapPin } from 'lucide-react';
import { useState } from 'react';
import { Field, Toggle } from '@/components/care/ui';
import { BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { GeoSelects } from '@/components/map/AddressFields';
import { LazyMap } from '@/components/map/LazyMap';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { localPhone } from '@/components/profile/ProfilePage';
import { useGet, useSend } from '@/lib/api/hooks';
import { defineText, useLang, useText } from '@/lib/i18n/text';
import { cn } from '@/lib/utils';

const TEXT = defineText(
  {
    orders: 'الطلبات', accepting: 'بنستقبل طلبات أونلاين', delivery: 'بنوصّل', pickup: 'استلام من الصيدلية', money: 'الدفع', ipa: 'عنوان إنستاباي بتاع الصيدلية', ipaHint: 'من غيره الدفع بإنستاباي مش هيظهر للعملاء.', ipaLink: 'لينك الدفع من تطبيق إنستاباي (اختياري)', ipaLinkHint: 'من التطبيق: شارك اللينك بتاعك. بيبدأ بـ https://ipn.eg/', ipaPhone: 'موبايل إنستاباي (اختياري)', hours: 'مواعيد العمل', always: 'شغالين ٢٤ ساعة', from: 'من', to: 'لـ', place: 'مكان الفرع', areas: 'مناطق التوصيل وأسعارها', areasHint: 'علّم على المناطق اللي بتوصّلها واكتب السعر والوقت.', fee: 'السعر', eta: 'دقيقة', all: 'زي أول منطقة للكل', save: 'احفظ', saved: 'اتحفظ', license: 'الترخيص',
  },
  {
    orders: 'Orders', accepting: 'We take online orders', delivery: 'We deliver', pickup: 'Pick-up at the pharmacy', money: 'Payment', ipa: 'InstaPay address of the pharmacy', ipaHint: 'Without it customers are not offered InstaPay.', ipaLink: 'Payment link from the InstaPay app (optional)', ipaLinkHint: 'In the app, share your link. It begins with https://ipn.eg/', ipaPhone: 'InstaPay mobile (optional)', hours: 'Opening hours', always: 'Open 24 hours', from: 'From', to: 'to', place: 'Where the branch is', areas: 'Delivery areas and fees', areasHint: 'Tick the areas you deliver to, and set the fee and the time.', fee: 'Fee', eta: 'min', all: 'Copy the first area to all', save: 'Save', saved: 'Saved', license: 'Licence',
  },
);
const DAY = (locale: string, weekday: number) => new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ar-EG', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 7 + weekday)));

function Form({ s }: { s: PharmacySettings }) {
  const t = useText(TEXT);
  const { locale, pick } = useLang();
  const { pharmacy } = s;
  const [f, setF] = useState<PharmacySettingsInput>({
    accepting_orders: s.accepting_orders, delivery: s.delivery, pickup: s.pickup, instapay_ipa: s.instapay_ipa, instapay_phone: localPhone(s.instapay_phone), instapay_link: s.instapay_link, always_open: s.always_open,
    hours: s.hours, governorate: s.governorate, district: s.district, geo: s.geo, areas: s.areas,
  });
  const save = useSend<PharmacySettings>({ refresh: ['/v1/pharmacy'] });
  const set = (patch: Partial<PharmacySettingsInput>) => setF({ ...f, ...patch });
  const here = governorateOf(f.governorate);
  const area = (id: string) => f.areas.find((a) => a.district === id);
  const setArea = (id: string, patch: Partial<PharmacySettingsInput['areas'][number]>) => set({ areas: f.areas.map((a) => (a.district === id ? { ...a, ...patch } : a)) });
  return (
    <form className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate({ path: '/v1/pharmacy/settings', method: 'PUT', body: { ...f, instapay_ipa: f.instapay_ipa?.trim() || null, instapay_phone: f.instapay_phone?.trim() || null, instapay_link: f.instapay_link?.trim() || null, district: f.district || null } }); }}>
      <Section icon={Bike} title={t.orders}>
        <p className="mb-2 text-sm text-muted-foreground"><b className="text-foreground">{pharmacy.name}</b>{pharmacy.license_number ? <> · {t.license} <bdi className="clinical-num">{pharmacy.license_number}</bdi></> : null}</p>
        <Toggle testId="accepting" checked={f.accepting_orders} onChange={(accepting_orders) => set({ accepting_orders })} label={t.accepting} />
        <Toggle checked={f.delivery} onChange={(delivery) => set({ delivery })} label={t.delivery} />
        <Toggle checked={f.pickup} onChange={(pickup) => set({ pickup })} label={t.pickup} />
      </Section>
      <Section icon={Landmark} title={t.money}>
        <div className="space-y-4">
          <Field label={t.ipa} hint={t.ipaHint}><input dir="ltr" data-testid="pharmacy-ipa" maxLength={80} placeholder="name@instapay" value={f.instapay_ipa ?? ''} onChange={(e) => set({ instapay_ipa: e.target.value })} className={FIELD} /></Field>
          <Field label={t.ipaPhone}><input type="tel" dir="ltr" pattern="(?:\+?20|0)1[0125][0-9]{8}" value={f.instapay_phone ?? ''} onChange={(e) => set({ instapay_phone: e.target.value })} className={`${FIELD} clinical-num`} /></Field>
          <Field label={t.ipaLink} hint={t.ipaLinkHint}><input type="url" dir="ltr" data-testid="ipa-link" maxLength={200} pattern="https://ipn\.eg/[A-Za-z0-9\/._~%\-]+" placeholder="https://ipn.eg/…" value={f.instapay_link ?? ''} onChange={(e) => set({ instapay_link: e.target.value })} className={FIELD} /></Field>
        </div>
      </Section>
      <Section icon={Clock} title={t.hours}>
        <Toggle testId="always-open" checked={f.always_open} onChange={(always_open) => set({ always_open })} label={t.always} />
        {!f.always_open ? (
          <ul className="space-y-1">
            {[6, 0, 1, 2, 3, 4, 5].map((day) => {
              const h = f.hours.find((x) => x.weekday === day);
              const change = (patch: object) => set({ hours: f.hours.map((x) => (x === h ? { ...x, ...patch } : x)) });
              return (
                <li key={day} className="flex flex-wrap items-center gap-2">
                  <label className="flex min-h-11 w-28 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-5 w-5" checked={Boolean(h)} onChange={(e) => set({ hours: e.target.checked ? [...f.hours, { weekday: day, start: '09:00', end: '23:00' }] : f.hours.filter((x) => x.weekday !== day) })} />{DAY(locale, day)}</label>
                  {h ? <span className="flex items-center gap-2 text-xs"><input type="time" required aria-label={`${t.from} ${DAY(locale, day)}`} value={h.start} onChange={(e) => change({ start: e.target.value })} className={cn(FIELD, 'clinical-num w-28 px-2')} />{t.to}<input type="time" required aria-label={`${t.to} ${DAY(locale, day)}`} value={h.end} onChange={(e) => change({ end: e.target.value })} className={cn(FIELD, 'clinical-num w-28 px-2')} /></span> : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </Section>
      <Section icon={MapPin} title={t.place}>
        <div className="space-y-4">
          <GeoSelects governorate={f.governorate} district={f.district ?? ''} onChange={(v) => set({ governorate: v.governorate, district: v.district || null })} />
          <LazyMap value={f.geo} near={here ? { lat: here.lat, lng: here.lng } : undefined} onChange={(geo) => set({ geo })} />
        </div>
      </Section>
      <Section icon={Bike} title={t.areas} className="lg:col-span-2">
        <p className="mb-3 text-sm text-muted-foreground">{t.areasHint}</p>
        {f.areas.length > 0 ? <button type="button" className={`${BTN_SECONDARY} mb-3`} onClick={() => set({ areas: f.areas.map((a) => ({ ...a, fee_egp: f.areas[0]!.fee_egp, eta_minutes: f.areas[0]!.eta_minutes })) })}>{t.all}</button> : null}
        <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 xl:grid-cols-3" data-guide="areas">
          {here?.districts.map((d) => {
            const a = area(d.id);
            return (
              <li key={d.id} className="flex min-h-12 items-center gap-2 border-b border-border py-1">
                <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm font-semibold"><input type="checkbox" data-testid={`area-${d.id}`} className="h-5 w-5 shrink-0" checked={Boolean(a)} onChange={(e) => set({ areas: e.target.checked ? [...f.areas, { district: d.id, fee_egp: f.areas[0]?.fee_egp ?? 20, eta_minutes: f.areas[0]?.eta_minutes ?? 45 }] : f.areas.filter((x) => x.district !== d.id) })} /><span className="truncate">{pick(d)}</span></label>
                {a ? <><input type="number" required min={0} max={1000} step="0.5" aria-label={`${t.fee} ${pick(d)}`} value={Number.isNaN(a.fee_egp) ? '' : a.fee_egp} onChange={(e) => setArea(d.id, { fee_egp: e.target.valueAsNumber })} className={cn(FIELD, 'clinical-num w-16 px-2')} /><input type="number" required min={10} max={1440} aria-label={`${t.eta} ${pick(d)}`} value={Number.isNaN(a.eta_minutes) ? '' : a.eta_minutes} onChange={(e) => setArea(d.id, { eta_minutes: e.target.valueAsNumber })} className={cn(FIELD, 'clinical-num w-16 px-2')} /><span className="text-xs text-muted-foreground">{t.eta}</span></> : null}
              </li>
            );
          })}
        </ul>
      </Section>
      <div className="space-y-3 lg:col-span-2">
        {save.error ? <ProblemAlert error={save.error} /> : null}
        <div className="flex items-center gap-3"><button type="submit" data-testid="save-pharmacy" data-guide="save" className={BTN_PRIMARY} disabled={save.isPending}>{t.save}</button><p role="status" className="text-sm font-semibold text-success">{save.isSuccess ? t.saved : null}</p></div>
      </div>
    </form>
  );
}

export function PharmacySettingsPage() {
  const q = useGet<PharmacySettings>('/v1/pharmacy/settings');
  if (q.error && !q.data) return <ProblemAlert error={q.error} onRetry={() => void q.refetch()} />;
  return q.data ? <Form s={q.data} /> : <SkeletonRows shape="form" />;
}
