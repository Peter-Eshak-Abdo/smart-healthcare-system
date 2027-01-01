'use client';

import type { RefDrugDtoSchema, RefDrugsResponseSchema, StockImportResponseSchema, StockItem, StockResponseSchema } from '@smarthealth/contracts';
import { AlertTriangle, Boxes, CalendarClock, FileSpreadsheet, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { Chip, Field, Stat, StatGrid, Tabs, type Tone } from '@/components/care/ui';
import { BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { EmptyState } from '@/components/common/EmptyState';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { useGet, useSend } from '@/lib/api/hooks';
import { useRights } from '@/lib/auth/current-role';
import { addDays, cairoDate, cairoFormat } from '@/lib/cairo';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  {
    title: 'المخزون', views: 'عرض', all: 'الكل', low: 'قرب يخلص', expiring: 'قرب ينتهي', search: 'دوّر بالاسم أو المادة الفعالة', items: 'صنف', expired: 'منتهي', empty: 'مفيش أصناف هنا', add: 'ضيف صنف', find: 'اسم الدوا', import: 'استيراد CSV أو Excel', importHint: 'الأعمدة: drug (الكود أو الاسم الإنجليزي)، quantity، batch، expires، price، cost، low_at. الصنف الموجود في الملف بيتبدّل رصيده بالكامل.', sample: 'نزّل نموذج', updated: 'صنف اتحدّث', rejected: 'سطور متقبلتش', line: 'سطر', bad: 'الملف ده مقدرناش نقراه. جرّب تحفظه CSV.',
    reasons: { unknown_drug: 'دوا مش معروف', bad_quantity: 'الكمية غلط', bad_date: 'التاريخ غلط', bad_number: 'رقم غلط' } as Record<string, string>, available: 'متاح', reserved: 'محجوز لطلبات', batch: 'رقم التشغيلة', expires: 'ينتهي', qty: 'العدد', price: 'سعر البيع', cost: 'سعر الشراء', lowAt: 'نبّهني لما يوصل', addBatch: 'ضيف تشغيلة', drop: 'شيل التشغيلة', save: 'احفظ', close: 'اقفل', edit: 'عدّل الرصيد', rx: 'بروشتة', otc: 'من غير روشتة', controlled: 'جدول', group: 'رتّب بالمادة الفعالة',
    alerts: { low: 'قرب يخلص', out: 'خلص', expired: 'فيه منتهي', expires_30: 'ينتهي خلال ٣٠ يوم', expires_60: 'ينتهي خلال ٦٠ يوم', expires_90: 'ينتهي خلال ٩٠ يوم' } satisfies Record<StockItem['alerts'][number], string>,
  },
  {
    title: 'Stock', views: 'Show', all: 'All', low: 'Running low', expiring: 'Expiring soon', search: 'Search by name or active ingredient', items: 'Items', expired: 'Expired', empty: 'Nothing here', add: 'Add an item', find: 'Name of the medicine', import: 'Import CSV or Excel', importHint: 'Columns: drug (code or English name), quantity, batch, expires, price, cost, low_at. The stock of every medicine in the file is replaced.', sample: 'Download a sample', updated: 'items updated', rejected: 'Lines not accepted', line: 'line', bad: 'We could not read this file. Try saving it as CSV.',
    reasons: { unknown_drug: 'unknown medicine', bad_quantity: 'wrong quantity', bad_date: 'wrong date', bad_number: 'wrong number' } as Record<string, string>, available: 'Available', reserved: 'Held for orders', batch: 'Batch', expires: 'Expires', qty: 'Quantity', price: 'Selling price', cost: 'Cost price', lowAt: 'Warn me at', addBatch: 'Add a batch', drop: 'Remove this batch', save: 'Save', close: 'Close', edit: 'Change the stock', rx: 'Prescription', otc: 'No prescription', controlled: 'Controlled', group: 'Group by active ingredient',
    alerts: { low: 'Running low', out: 'Out of stock', expired: 'Has expired packs', expires_30: 'Expires within 30 days', expires_60: 'Expires within 60 days', expires_90: 'Expires within 90 days' },
  },
);
const TONE: Record<StockItem['alerts'][number], Tone> = { low: 'warn', out: 'bad', expired: 'bad', expires_30: 'bad', expires_60: 'warn', expires_90: 'quiet' };
type Draft = { drug_id: string; name: string; batches: Array<{ batch: string; expires: string; quantity: number }>; low_at: number; sell: number | null; cost: number | null };
type Drug = z.infer<typeof RefDrugDtoSchema>;
const SAMPLE = 'drug,quantity,batch,expires,price,cost,low_at\ndrug-aspirin-81,40,A1,2028-06-30,81,60,10\n';

function Editor({ start, boss, onDone }: { start: Draft; boss: boolean; onDone: () => void }) {
  const t = useText(TEXT);
  const [d, setD] = useState(start);
  const save = useSend({ refresh: ['/v1/pharmacy'], onDone });
  const batch = (i: number, patch: Partial<Draft['batches'][number]>) => setD({ ...d, batches: d.batches.map((b, n) => (n === i ? { ...b, ...patch } : b)) });
  const price = (label: string, key: 'sell' | 'cost', min: string) => <Field label={label}><input type="number" inputMode="decimal" min={min} step="0.01" value={d[key] ?? ''} onChange={(e) => setD({ ...d, [key]: e.target.value ? e.target.valueAsNumber : null })} className={`${FIELD} clinical-num`} /></Field>;
  return (
    <form
      data-testid="stock-editor"
      className="space-y-3 rounded-2xl border border-primary/40 bg-background p-4"
      onSubmit={(e) => { e.preventDefault(); save.mutate({ path: `/v1/pharmacy/stock/${d.drug_id}`, method: 'PUT', body: { drug_id: d.drug_id, batches: d.batches, low_at: d.low_at, sell_price_egp: d.sell, cost_price_egp: boss ? d.cost : null } }); }}
    >
      <p className="font-bold text-foreground">{d.name}</p>
      {d.batches.map((b, i) => (
        <div key={i} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_1fr_6rem_auto]">
          <Field label={t.batch}><input required maxLength={40} dir="ltr" value={b.batch} onChange={(e) => batch(i, { batch: e.target.value })} className={FIELD} /></Field>
          <Field label={t.expires}><input required type="date" value={b.expires} onChange={(e) => batch(i, { expires: e.target.value })} className={FIELD} /></Field>
          <Field label={t.qty}><input required type="number" min={0} data-testid="batch-qty" value={Number.isNaN(b.quantity) ? '' : b.quantity} onChange={(e) => batch(i, { quantity: e.target.valueAsNumber })} className={`${FIELD} clinical-num`} /></Field>
          <button type="button" data-icon-only aria-label={t.drop} className={BTN_SECONDARY} onClick={() => setD({ ...d, batches: d.batches.filter((_, n) => n !== i) })}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
        </div>
      ))}
      <button type="button" className={BTN_SECONDARY} onClick={() => setD({ ...d, batches: [...d.batches, { batch: '', expires: addDays(cairoDate(), 365), quantity: 1 }] })}><Plus className="h-4 w-4" aria-hidden="true" />{t.addBatch}</button>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label={t.lowAt}><input required type="number" min={0} max={10000} value={Number.isNaN(d.low_at) ? '' : d.low_at} onChange={(e) => setD({ ...d, low_at: e.target.valueAsNumber })} className={`${FIELD} clinical-num`} /></Field>
        {price(t.price, 'sell', '0.01')}{boss ? price(t.cost, 'cost', '0') : null}
      </div>
      {save.error ? <ProblemAlert error={save.error} /> : null}
      <div className="flex gap-2"><button type="submit" data-testid="stock-save" className={BTN_PRIMARY} disabled={save.isPending}>{t.save}</button><button type="button" className={BTN_SECONDARY} onClick={onDone}>{t.close}</button></div>
    </form>
  );
}

function AddItem({ onPick }: { onPick: (d: Drug) => void }) {
  const t = useText(TEXT);
  const { en } = useLang();
  const [text, setText] = useState('');
  const q = useGet<z.infer<typeof RefDrugsResponseSchema>>(text.trim().length >= 2 ? `/v1/ref/drugs?query=${encodeURIComponent(text.trim())}&limit=8` : null, { keep: true });
  return (
    <div className="space-y-2 rounded-2xl border border-border bg-background p-4">
      <Field label={t.find}><input type="search" data-testid="stock-find" autoFocus value={text} onChange={(e) => setText(e.target.value)} className={FIELD} /></Field>
      <ul className="space-y-1">{q.data?.data.map((d) => <li key={d.id}><button type="button" data-testid="stock-pick" className="flex min-h-11 w-full items-center rounded-lg px-3 text-start text-sm hover:bg-muted" onClick={() => onPick(d)}><bdi><b>{en ? d.brand_name : d.brand_name_ar}</b> · {d.generic_name} {d.strength}</bdi></button></li>)}</ul>
    </div>
  );
}

export function Stock() {
  const t = useText(TEXT);
  const { locale, en } = useLang();
  const fmt = cairoFormat(locale);
  const boss = useRights().includes('pharmacy:manage');
  const mayEdit = useRights().includes('pharmacy:inventory');
  const [view, setView] = useState<'all' | 'low' | 'expiring'>('all');
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [grouped, setGrouped] = useState(false);
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<Draft | null>(null);
  const [badFile, setBadFile] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const q = useGet<z.infer<typeof StockResponseSchema>>(`/v1/pharmacy/stock?view=${view}${query ? `&query=${encodeURIComponent(query)}` : ''}`, { keep: true });
  const load = useSend<z.infer<typeof StockImportResponseSchema>>({ refresh: ['/v1/pharmacy'] });
  const s = q.data?.summary;
  const rows = grouped ? [...(q.data?.data ?? [])].sort((a, b) => a.active_ingredient.localeCompare(b.active_ingredient) || a.sell_price_egp - b.sell_price_egp) : (q.data?.data ?? []);
  const open = (i: StockItem) => setEdit({ drug_id: i.drug_id, name: en ? i.name : i.name_ar, batches: i.batches, low_at: i.low_at, sell: i.sell_price_egp, cost: i.cost_price_egp });
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setBadFile(false);
    try {
      const csv = file.name.toLowerCase().endsWith('.xlsx') ? await (await import('@/lib/files/xlsx')).xlsxToCsv(await file.arrayBuffer()) : await file.text();
      load.mutate({ path: '/v1/pharmacy/stock/import', body: { csv } });
    } catch {
      setBadFile(true);
    }
  };
  return (
    <div className="space-y-5">
      {s ? <StatGrid><Stat icon={Boxes} label={t.items} value={s.items} /><Stat icon={AlertTriangle} label={t.low} value={s.low} tone="warn" /><Stat icon={CalendarClock} label={t.expiring} value={s.expiring} tone="warn" /><Stat icon={CalendarClock} label={t.expired} value={s.expired} tone="bad" /></StatGrid> : null}
      <Section icon={Boxes} title={t.title} testId="stock" action={mayEdit ? <button type="button" data-testid="stock-add" data-guide="add" className={BTN_PRIMARY} onClick={() => { setAdding(!adding); setEdit(null); }}><Plus className="h-4 w-4" aria-hidden="true" />{t.add}</button> : undefined}>
        <div className="space-y-4">
          {adding ? <AddItem onPick={(d) => { setAdding(false); setEdit({ drug_id: d.id, name: en ? d.brand_name : d.brand_name_ar, batches: [{ batch: '', expires: addDays(cairoDate(), 365), quantity: 1 }], low_at: 5, sell: d.price_egp, cost: null }); }} /> : null}
          {edit ? <Editor key={edit.drug_id} start={edit} boss={boss} onDone={() => setEdit(null)} /> : null}
          <Tabs label={t.views} value={view} onChange={setView} items={(['all', 'low', 'expiring'] as const).map((id) => ({ id, label: t[id] }))} />
          <div className="flex flex-wrap items-center gap-3">
            <span className="relative min-w-56 flex-1"><Search className="pointer-events-none absolute start-3 top-3.5 h-4 w-4 text-muted-foreground" aria-hidden="true" /><input type="search" aria-label={t.search} placeholder={t.search} value={text} onChange={(e) => setText(e.target.value)} className={`${FIELD} ps-10`} /></span>
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-5 w-5" checked={grouped} onChange={(e) => setGrouped(e.target.checked)} />{t.group}</label>
          </div>
          {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
          {q.isLoading ? <SkeletonRows /> : null}
          {q.data?.data.length === 0 ? <EmptyState title={t.empty} /> : null}
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-guide="list">
            {rows.map((i) => (
              <li key={i.drug_id} data-testid="stock-row" className="flex flex-col gap-2 rounded-2xl border border-border bg-background p-4">
                <div className="flex items-start gap-2"><p className="min-w-0 flex-1"><b className="text-foreground">{en ? i.name : i.name_ar}</b><span className="block text-xs text-muted-foreground"><bdi>{i.active_ingredient} · {i.strength}</bdi></span></p><b className="clinical-num text-sm">{money(i.sell_price_egp, locale)}</b></div>
                <p className="flex flex-wrap gap-1.5"><Chip tone={i.requires_prescription ? 'info' : 'quiet'}>{i.requires_prescription ? t.rx : t.otc}</Chip>{i.is_controlled ? <Chip tone="bad">{t.controlled}</Chip> : null}{i.alerts.map((a) => <Chip key={a} tone={TONE[a]}>{t.alerts[a]}</Chip>)}</p>
                <p className="text-sm">{t.available}: <b className="clinical-num" data-testid="available">{i.available}</b>{i.reserved ? <span className="text-xs text-muted-foreground"> · {t.reserved}: <span className="clinical-num">{i.reserved}</span></span> : null}</p>
                <ul className="space-y-0.5 text-xs text-muted-foreground">{i.batches.map((b) => <li key={b.batch}><bdi>{b.batch}</bdi> · <span className="clinical-num">{b.quantity}</span> · {t.expires} {fmt.dayOf(b.expires)} <span className="clinical-num">{b.expires.slice(0, 4)}</span></li>)}</ul>
                {boss && i.cost_price_egp !== null ? <p className="text-xs text-muted-foreground">{t.cost}: <span className="clinical-num">{money(i.cost_price_egp, locale)}</span></p> : null}
                {mayEdit ? <button type="button" data-testid="stock-edit" className={`${BTN_SECONDARY} mt-auto`} onClick={() => { open(i); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{t.edit}</button> : null}
              </li>
            ))}
          </ul>
        </div>
      </Section>
      {boss ? (
        <Section icon={FileSpreadsheet} title={t.import} testId="stock-import">
          <p className="text-sm text-muted-foreground">{t.importHint}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <input type="file" data-testid="stock-file" aria-label={t.import} accept=".csv,.xlsx,text/csv" disabled={load.isPending} onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ''; }} className="min-h-11 max-w-full text-sm" />
            <a className={BTN_SECONDARY} download="stock.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`}>{t.sample}</a>
          </div>
          {badFile ? <p role="alert" className="mt-3 text-sm font-semibold text-destructive">{t.bad}</p> : null}
          {load.error ? <ProblemAlert error={load.error} className="mt-3" /> : null}
          {load.data ? (
            <div role="status" data-testid="import-result" className="mt-3 text-sm"><b className="text-success"><span className="clinical-num">{load.data.updated}</span> {t.updated}</b>
              {load.data.rejected.length ? <><p className="mt-2 font-semibold text-warning">{t.rejected}:</p><ul className="list-disc ps-5 text-xs">{load.data.rejected.slice(0, 20).map((r) => <li key={r.line}>{t.line} <span className="clinical-num">{r.line}</span>: {t.reasons[r.reason] ?? r.reason}</li>)}</ul></> : null}
            </div>
          ) : null}
        </Section>
      ) : null}
    </div>
  );
}
