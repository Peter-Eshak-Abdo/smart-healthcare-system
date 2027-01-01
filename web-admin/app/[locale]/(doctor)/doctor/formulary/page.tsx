'use client';

import type { FormularyItem, FormularyItemInput } from '@smarthealth/contracts';
import { Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { AskButton, Chip, Field, Tabs } from '@/components/care/ui';
import { CatalogBrowser, FREQUENCIES, asFrequency, type BrowseDrug } from '@/components/clinic/MedicinePicker';
import { BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { EmptyState } from '@/components/common/EmptyState';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { useGet, useSend } from '@/lib/api/hooks';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  {
    title: 'ليستة أدويتي', add: 'ضيف دوا', fromCatalog: 'من قاعدة الأدوية', custom: 'دوا مش موجود', search: 'دوّر في ليستتك', empty: 'ليستتك فاضية', hint: 'ضيف الأدوية اللي بتكتبها كتير بجرعتها المعتادة، وهتختارها بضغطة وإنت بتكتب الروشتة.',
    by: 'دوّر حسب', ingredient: 'المادة الفعالة', company: 'الشركة', category: 'الاستخدام', form: 'الشكل', brand: 'الاسم التجاري', active: 'المادة الفعالة', comp: 'الشركة', shape: 'الشكل', strength: 'التركيز', dose: 'الجرعة المعتادة', freq: 'كام مرة', days: 'كام يوم', notes: 'ملاحظات للمريض', rep: 'اسم المندوب', repPhone: 'موبايل المندوب', save: 'احفظ', cancel: 'رجوع', fav: 'مميّز', edit: 'تعديل', remove: 'شيل', removeQ: 'تشيله من ليستتك؟', none: 'مش محدد', customNote: 'الدوا اللي بتكتبه بنفسك مش بيتفحص للتعارضات، وبيتكتب في الروشتة كملحوظة.', isCustom: 'مضاف بإيدك',
  },
  {
    title: 'My medicines list', add: 'Add a medicine', fromCatalog: 'From the database', custom: 'Not in the database', search: 'Search my list', empty: 'Your list is empty', hint: 'Add the medicines you prescribe often with their usual dose, and pick them with one tap while prescribing.',
    by: 'Look by', ingredient: 'Active ingredient', company: 'Company', category: 'Use', form: 'Form', brand: 'Brand name', active: 'Active ingredient', comp: 'Company', shape: 'Form', strength: 'Strength', dose: 'Usual dose', freq: 'How often', days: 'Days', notes: 'Notes for the patient', rep: 'Representative', repPhone: 'Mobile of the representative', save: 'Save', cancel: 'Back', fav: 'Favourite', edit: 'Edit', remove: 'Remove', removeQ: 'Take it off your list?', none: 'Not set', customNote: 'A medicine you type in yourself is not checked for interactions and goes on the prescription as a note.', isCustom: 'Typed in',
  },
);
const EMPTY: FormularyItemInput = { drug_id: null, brand_name: '', active_ingredient: '', company: '', form: '', strength: '', default_dose: '', default_frequency: '', default_days: null, notes: '', rep_name: '', rep_phone: '', favorite: false };
/** The saved row without what the server adds to it. */
const inputOf = (i: FormularyItem): FormularyItemInput => Object.fromEntries((Object.keys(EMPTY) as Array<keyof FormularyItemInput>).map((k) => [k, i[k]])) as unknown as FormularyItemInput;
const fromDrug = (d: BrowseDrug): FormularyItemInput => ({ ...EMPTY, drug_id: d.id, brand_name: d.brand_name, active_ingredient: d.active_ingredient, company: d.company ?? '', form: d.form, strength: d.strength });

export default function FormularyPage() {
  const t = useText(TEXT);
  const tFrequency = useTranslations('patientPortal.frequency');
  const { locale } = useLang();
  const [adding, setAdding] = useState(false);
  const [by, setBy] = useState<'ingredient' | 'company' | 'category' | 'form'>('ingredient');
  const [edit, setEdit] = useState<{ id: string | null; item: FormularyItemInput } | null>(null);
  const [text, setText] = useState('');
  const q = useGet<{ data: FormularyItem[] }>('/v1/doctor/formulary');
  const send = useSend({ refresh: ['/v1/doctor/formulary', '/v1/clinic/dashboard'], onDone: () => { setEdit(null); setAdding(false); } });
  const set = (patch: Partial<FormularyItemInput>) => setEdit({ ...edit!, item: { ...edit!.item, ...patch } });
  const field = (key: 'brand_name' | 'active_ingredient' | 'company' | 'form' | 'strength' | 'default_dose' | 'notes' | 'rep_name' | 'rep_phone', label: string, more: object = {}) => (
    <Field label={label}><input data-testid={`f-${key}`} maxLength={key === 'rep_phone' ? 30 : key === 'form' ? 40 : key === 'strength' ? 60 : 120} value={edit!.item[key]} onChange={(e) => set({ [key]: e.target.value })} className={FIELD} {...more} /></Field>
  );
  const words = text.trim().toLowerCase();
  const rows = (q.data?.data ?? []).filter((i) => !words || [i.brand_name, i.active_ingredient, i.company, i.form, i.category ?? ''].join(' ').toLowerCase().includes(words)).sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.brand_name.localeCompare(b.brand_name));
  const known = edit?.item.drug_id !== null;
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {edit ? (
        <Section icon={Pencil} title={edit.item.brand_name || t.add} testId="formulary-form">
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: `/v1/doctor/formulary${edit.id ? `/${edit.id}` : ''}`, method: edit.id ? 'PUT' : 'POST', body: edit.item }); }}>
            {field('brand_name', t.brand, { required: true, minLength: 2, readOnly: known })}
            {field('active_ingredient', t.active, { readOnly: known })}
            {field('company', t.comp, { readOnly: known })}
            <div className="grid grid-cols-2 gap-3">{field('form', t.shape, { readOnly: known })}{field('strength', t.strength, { readOnly: known })}</div>
            {field('default_dose', t.dose)}
            <div className="grid grid-cols-2 gap-3">
              <Field label={t.freq}><select value={edit.item.default_frequency} onChange={(e) => set({ default_frequency: e.target.value })} className={FIELD}><option value="">{t.none}</option>{FREQUENCIES.map((f) => <option key={f} value={f}>{tFrequency(f as never)}</option>)}</select></Field>
              <Field label={t.days}><input type="number" min={1} max={365} value={edit.item.default_days ?? ''} onChange={(e) => set({ default_days: e.target.value ? e.target.valueAsNumber : null })} className={`${FIELD} clinical-num`} /></Field>
            </div>
            {field('notes', t.notes, { maxLength: 400 })}
            <div className="grid grid-cols-2 gap-3">{field('rep_name', t.rep)}{field('rep_phone', t.repPhone, { dir: 'ltr', type: 'tel' })}</div>
            {!known ? <p className="text-xs text-muted-foreground sm:col-span-2">{t.customNote}</p> : null}
            {send.error ? <div className="sm:col-span-2"><ProblemAlert error={send.error} /></div> : null}
            <div className="flex gap-2 sm:col-span-2"><button type="submit" data-testid="f-save" className={BTN_PRIMARY} disabled={send.isPending}>{t.save}</button><button type="button" className={BTN_SECONDARY} onClick={() => setEdit(null)}>{t.cancel}</button></div>
          </form>
        </Section>
      ) : null}
      <Section icon={Star} title={t.title} testId="formulary" action={<button type="button" data-testid="f-add" data-guide="add" className={BTN_PRIMARY} onClick={() => setAdding(!adding)}><Plus className="h-4 w-4" aria-hidden="true" />{t.add}</button>}>
        <div className="space-y-4">
          {adding ? (
            <div className="space-y-3 rounded-2xl border border-border bg-background p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><b className="text-sm">{t.fromCatalog}</b><button type="button" data-testid="f-custom" className={BTN_SECONDARY} onClick={() => setEdit({ id: null, item: EMPTY })}>{t.custom}</button></div>
              <Tabs label={t.by} value={by} onChange={setBy} items={(['ingredient', 'company', 'category', 'form'] as const).map((id) => ({ id, label: t[id] }))} />
              <CatalogBrowser key={by} by={by} onPick={(d) => setEdit({ id: null, item: fromDrug(d) })} />
            </div>
          ) : null}
          {q.data?.data.length ? <input type="search" aria-label={t.search} placeholder={t.search} value={text} onChange={(e) => setText(e.target.value)} className={FIELD} /> : null}
          {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
          {q.isLoading ? <SkeletonRows /> : null}
          {q.data?.data.length === 0 ? <EmptyState title={t.empty} description={t.hint} /> : null}
          <ul className="grid gap-3 md:grid-cols-2" data-guide="list">
            {rows.map((i) => (
              <li key={i.id} data-testid="formulary-row" className="space-y-2 rounded-2xl border border-border bg-background p-4">
                <div className="flex items-start gap-2">
                  <button type="button" data-icon-only aria-pressed={i.favorite} aria-label={`${t.fav} ${i.brand_name}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-muted" disabled={send.isPending} onClick={() => send.mutate({ path: `/v1/doctor/formulary/${i.id}`, method: 'PUT', body: { ...inputOf(i), favorite: !i.favorite } })}><Star className={`h-5 w-5 ${i.favorite ? 'fill-current text-warning' : 'text-muted-foreground'}`} aria-hidden="true" /></button>
                  <div className="min-w-0 flex-1"><p className="font-bold text-foreground">{i.brand_name} <bdi className="text-sm font-normal text-muted-foreground">{i.strength}</bdi></p><p className="text-xs text-muted-foreground"><bdi>{[i.active_ingredient, i.form, i.company].filter(Boolean).join(' · ')}</bdi></p></div>
                  {i.price_egp !== null ? <b className="clinical-num shrink-0 text-sm">{money(i.price_egp, locale)}</b> : !i.drug_id ? <Chip tone="warn">{t.isCustom}</Chip> : null}
                </div>
                {i.default_dose || i.default_frequency ? <p className="text-sm">{[i.default_dose, asFrequency(i.default_frequency) ? tFrequency(i.default_frequency as never) : '', i.default_days ? `${i.default_days} ${t.days}` : ''].filter(Boolean).join(' · ')}</p> : null}
                {i.notes ? <p className="text-xs text-muted-foreground">{i.notes}</p> : null}
                {i.rep_name ? <p className="text-xs text-muted-foreground">{t.rep}: {i.rep_name} <bdi className="clinical-num">{i.rep_phone}</bdi></p> : null}
                <div className="flex flex-wrap gap-2"><button type="button" className={BTN_SECONDARY} onClick={() => { setEdit({ id: i.id, item: inputOf(i) }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Pencil className="h-4 w-4" aria-hidden="true" />{t.edit}</button><AskButton danger icon={Trash2} label={t.remove} question={t.removeQ} reason={false} disabled={send.isPending} onSend={() => send.mutate({ path: `/v1/doctor/formulary/${i.id}`, method: 'DELETE' })} /></div>
              </li>
            ))}
          </ul>
        </div>
      </Section>
    </div>
  );
}
