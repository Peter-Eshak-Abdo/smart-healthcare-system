'use client';

import type { GeoPoint, PostalAddress } from '@smarthealth/contracts';
import { EGYPT_GEO, districtOf, governorateOf, nearestGovernorate } from '@smarthealth/contracts/geo';
import { FIELD } from '@/components/common/controls';
import { Field } from '@/components/care/ui';
import { defineText, useLang, useText } from '@/lib/i18n/text';
import { LazyMap } from './LazyMap';

const TEXT = defineText(
  { gov: 'المحافظة', district: 'الحي / المركز', choose: 'اختار…', street: 'الشارع', building: 'رقم العمارة', floor: 'الدور', apartment: 'الشقة', landmark: 'علامة مميزة', landmarkHint: 'زي: جنب الجامع، فوق الصيدلية' },
  { gov: 'Governorate', district: 'District', choose: 'Choose…', street: 'Street', building: 'Building', floor: 'Floor', apartment: 'Apartment', landmark: 'Landmark', landmarkHint: 'For example: next to the mosque' },
);

export const EMPTY_ADDRESS: PostalAddress = { governorate: '', district: '', street: '', building: '', floor: '', apartment: '', landmark: '', geo: null };
export const isCompleteAddress = (a: PostalAddress): boolean => a.governorate !== '' && a.district !== '' && a.street.trim().length >= 2;

/** One line for lists and receipts. */
export function addressLine(a: PostalAddress | null | undefined, locale: 'ar' | 'en'): string {
  if (!a) return '';
  const sep = locale === 'ar' ? '، ' : ', ';
  const part = (ar: string, en: string, v: string) => (v ? `${locale === 'ar' ? ar : en} ${v}` : '');
  return [a.street, part('عمارة', 'building', a.building), part('دور', 'floor', a.floor), part('شقة', 'apartment', a.apartment), a.landmark, districtOf(a.district)?.[locale] ?? '', governorateOf(a.governorate)?.[locale] ?? '']
    .filter(Boolean)
    .join(sep);
}

export function GeoSelects({ governorate, district, onChange, optional }: { governorate: string; district: string; onChange: (v: { governorate: string; district: string }) => void; optional?: boolean }) {
  const t = useText(TEXT);
  const { pick } = useLang();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t.gov}>
        <select data-testid="governorate" required={!optional} value={governorate} onChange={(e) => onChange({ governorate: e.target.value, district: '' })} className={FIELD}>
          <option value="">{t.choose}</option>
          {EGYPT_GEO.map((g) => <option key={g.code} value={g.code}>{pick(g)}</option>)}
        </select>
      </Field>
      <Field label={t.district}>
        <select data-testid="district" required={!optional} value={district} disabled={!governorate} onChange={(e) => onChange({ governorate, district: e.target.value })} className={FIELD}>
          <option value="">{t.choose}</option>
          {governorateOf(governorate)?.districts.map((d) => <option key={d.id} value={d.id}>{pick(d)}</option>)}
        </select>
      </Field>
    </div>
  );
}

/** Address in the parts that a courier needs, with a pin. The first pin also fills in an empty governorate. */
export function AddressFields({ value, onChange, locateAtStart }: { value: PostalAddress; onChange: (v: PostalAddress) => void; locateAtStart?: boolean }) {
  const t = useText(TEXT);
  const set = (patch: Partial<PostalAddress>) => onChange({ ...value, ...patch });
  const pin = (geo: GeoPoint) => {
    const near = nearestGovernorate(geo).code;
    set(value.governorate ? { geo } : { geo, governorate: near, district: '' });
  };
  const gov = governorateOf(value.governorate);
  return (
    <div className="space-y-3" data-testid="address-fields">
      <LazyMap value={value.geo} near={gov} onChange={pin} locateAtStart={locateAtStart ?? false} />
      <GeoSelects governorate={value.governorate} district={value.district} onChange={(v) => set(v)} />
      <Field label={t.street}><input data-testid="street" required minLength={2} maxLength={160} autoComplete="address-line1" value={value.street} onChange={(e) => set({ street: e.target.value })} className={FIELD} /></Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label={t.building}><input maxLength={40} value={value.building} onChange={(e) => set({ building: e.target.value })} className={FIELD} /></Field>
        <Field label={t.floor}><input maxLength={20} value={value.floor} onChange={(e) => set({ floor: e.target.value })} className={FIELD} /></Field>
        <Field label={t.apartment}><input maxLength={20} value={value.apartment} onChange={(e) => set({ apartment: e.target.value })} className={FIELD} /></Field>
      </div>
      <Field label={t.landmark} hint={t.landmarkHint}><input maxLength={160} value={value.landmark} onChange={(e) => set({ landmark: e.target.value })} className={FIELD} /></Field>
    </div>
  );
}
