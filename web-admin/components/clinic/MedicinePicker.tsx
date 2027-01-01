'use client';

import type { DrugBrowseResponseSchema, FormularyItem, RefDrugDtoSchema, RefDrugsResponseSchema } from '@smarthealth/contracts';
import { BookMarked, Star } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { Chip, Tabs } from '@/components/care/ui';
import { BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';
import { useGet } from '@/lib/api/hooks';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';
import type { DraftRxItem } from '@/stores/rx-builder.store';

type Browse = z.infer<typeof DrugBrowseResponseSchema>;
type RefDrugDto = z.infer<typeof RefDrugDtoSchema>;
export type BrowseDrug = Browse['data'][number];
export interface UsualDose {
  dose: string;
  frequency: DraftRxItem['frequency'] | null;
  days: number | null;
  notes: string;
}
export const TIMES_A_DAY: Partial<Record<DraftRxItem['frequency'], number>> = { once_daily: 1, at_bedtime: 1, twice_daily: 2, three_times_daily: 3, four_times_daily: 4, every_x_hours: 3 };
export const FREQUENCIES = ['once_daily', 'twice_daily', 'three_times_daily', 'four_times_daily', 'at_bedtime', 'as_needed', 'once', 'weekly'] as const;
export const asFrequency = (v: string): DraftRxItem['frequency'] | null => ((FREQUENCIES as readonly string[]).includes(v) ? (v as DraftRxItem['frequency']) : null);

const TEXT = defineText(
  {
    open: 'اختار من ليستة', by: 'طريقة العرض', mine: 'أدويتي', ingredient: 'المادة الفعالة', company: 'الشركة', category: 'الاستخدام العلاجي', form: 'الشكل', search: 'صفّي القايمة', back: 'رجوع للقايمة', empty: 'ليستتك فاضية.', make: 'جهّز ليستة أدويتك', noPrice: 'السعر مش معروف',
    custom: 'مش في قاعدة الأدوية: بيتكتب ملحوظة للصيدلي ومبيتفحصش للتعارضات.', note: 'اكتبه ملحوظة', none: 'مفيش نتيجة',
  },
  {
    open: 'Choose from a list', by: 'Show by', mine: 'My medicines', ingredient: 'Active ingredient', company: 'Company', category: 'Therapeutic use', form: 'Dosage form', search: 'Filter the list', back: 'Back to the list', empty: 'Your list is empty.', make: 'Set up your list', noPrice: 'Price unknown',
    custom: 'Not in the medicine database: it is written as a note to the pharmacist and is not checked for interactions.', note: 'Write as a note', none: 'Nothing found',
  },
);
type By = 'ingredient' | 'company' | 'category' | 'form';

/** Groups of the national catalogue: pick a group, compare what is in it, cheapest first. */
export function CatalogBrowser({ by, onPick, action }: { by: By; onPick: (d: BrowseDrug) => void; action?: (d: BrowseDrug) => React.ReactNode }) {
  const t = useText(TEXT);
  const { locale, en } = useLang();
  const [value, setValue] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const params = new URLSearchParams({ by, limit: '60', ...(value ? { value } : {}), ...(query && !value ? { query } : {}) });
  const q = useGet<Browse>(`/v1/ref/drugs/browse?${params}`, { keep: true });
  return (
    <div className="space-y-3">
      {value ? (
        <div className="flex flex-wrap items-center gap-2"><button type="button" className={BTN_SECONDARY} onClick={() => setValue(null)}>{t.back}</button><b className="text-sm"><bdi>{value}</bdi></b></div>
      ) : <input type="search" data-testid="browse-search" aria-label={t.search} placeholder={t.search} value={text} onChange={(e) => setText(e.target.value)} className={FIELD} />}
      {q.error ? <ProblemAlert error={q.error} /> : null}
      {q.isLoading ? <SkeletonRows rows={2} /> : null}
      {!value ? (
        <div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto">
          {q.data?.groups.length === 0 ? <p className="text-sm text-muted-foreground">{t.none}</p> : null}
          {q.data?.groups.map((g) => <button key={g.value} type="button" data-testid="browse-group" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-semibold hover:bg-muted" onClick={() => setValue(g.value)}><bdi>{g.value}</bdi><span className="clinical-num text-xs text-muted-foreground">{g.count}</span></button>)}
        </div>
      ) : (
        <ul className="max-h-72 space-y-1.5 overflow-y-auto">
          {q.data?.data.map((d) => (
            <li key={d.id} className="flex items-center gap-2">
              <button type="button" data-testid="browse-drug" className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2 text-start hover:bg-muted" onClick={() => onPick(d)}>
                <span className="min-w-0"><b className="block truncate text-sm text-foreground">{en ? d.brand_name : d.brand_name_ar || d.brand_name}</b><span className="block truncate text-xs text-muted-foreground"><bdi>{[d.active_ingredient, d.strength, d.form, d.company].filter(Boolean).join(' · ')}</bdi></span></span>
                <span className="clinical-num shrink-0 text-xs font-bold">{d.price_egp === null ? t.noPrice : money(d.price_egp, locale)}</span>
              </button>
              {action?.(d)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** In the prescription: the doctor's own list first, then the whole catalogue by ingredient, company, use or form. */
export function MedicinePicker({ onPick, onCustom }: { onPick: (drug: RefDrugDto, usual?: UsualDose) => void; onCustom: (line: string) => void }) {
  const t = useText(TEXT);
  const { locale, prefix } = useLang();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'mine' | By>('mine');
  const [error, setError] = useState<unknown>(null);
  const list = useGet<{ data: FormularyItem[] }>(open ? '/v1/doctor/formulary' : null);
  const choose = async (id: string, usual?: UsualDose) => {
    setError(null);
    try {
      const { data } = await apiFetch<z.infer<typeof RefDrugsResponseSchema>>(`/v1/ref/drugs?id=${encodeURIComponent(id)}`);
      if (data[0]) onPick(data[0], usual);
    } catch (e) {
      setError(e);
    }
  };
  const mine = [...(list.data?.data ?? [])].sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.brand_name.localeCompare(b.brand_name));
  return (
    <div className="mt-3">
      <button type="button" data-testid="open-picker" aria-expanded={open} className={BTN_SECONDARY} onClick={() => setOpen(!open)}><BookMarked className="h-4 w-4" aria-hidden="true" />{t.open}</button>
      {open ? (
        <div data-testid="medicine-picker" className="mt-3 space-y-3 rounded-2xl border border-border bg-background p-3">
          <Tabs label={t.by} value={view} onChange={setView} items={(['mine', 'ingredient', 'company', 'category', 'form'] as const).map((id) => ({ id, label: t[id] }))} />
          {error ? <ProblemAlert error={error} /> : null}
          {view === 'mine' ? (
            <>
              {list.error ? <ProblemAlert error={list.error} /> : null}
              {list.isLoading ? <SkeletonRows rows={2} /> : null}
              {list.data && mine.length === 0 ? <p className="text-sm text-muted-foreground">{t.empty} <Link className="font-bold text-primary underline" href={`${prefix}/doctor/formulary` as never}>{t.make}</Link></p> : null}
              <ul className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
                {mine.map((i) => (
                  <li key={i.id}>
                    <button
                      type="button"
                      data-testid="pick-mine"
                      className="flex min-h-14 w-full items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-start hover:bg-muted"
                      onClick={() => i.drug_id ? void choose(i.drug_id, { dose: i.default_dose, frequency: asFrequency(i.default_frequency), days: i.default_days, notes: i.notes }) : onCustom([i.brand_name, i.strength, i.form, i.default_dose, i.notes].filter(Boolean).join(' - '))}
                    >
                      {i.favorite ? <Star className="h-4 w-4 shrink-0 fill-current text-warning" aria-hidden="true" /> : null}
                      <span className="min-w-0 flex-1"><b className="block truncate text-sm">{i.brand_name} <bdi className="font-normal text-muted-foreground">{i.strength}</bdi></b><span className="block truncate text-xs text-muted-foreground"><bdi>{[i.active_ingredient, i.company].filter(Boolean).join(' · ')}</bdi></span></span>
                      {i.drug_id ? i.price_egp !== null ? <span className="clinical-num text-xs font-bold">{money(i.price_egp, locale)}</span> : null : <Chip tone="warn">{t.note}</Chip>}
                    </button>
                  </li>
                ))}
              </ul>
              {mine.some((i) => !i.drug_id) ? <p className="text-xs text-muted-foreground">{t.custom}</p> : null}
            </>
          ) : <CatalogBrowser key={view} by={view} onPick={(d) => void choose(d.id)} />}
        </div>
      ) : null}
    </div>
  );
}
