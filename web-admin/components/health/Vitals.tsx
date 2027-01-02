'use client';

import { Activity, AlertTriangle, CheckCircle2, HeartPulse, PhoneCall, TrendingDown, TrendingUp } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AskButton, Chip, Field, Tabs, type Tone } from '@/components/care/ui';
import { BTN_PRIMARY, FIELD } from '@/components/common/controls';
import { EmptyState } from '@/components/common/EmptyState';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { useGet, useSend } from '@/lib/api/hooks';
import { CAIRO, cairoFormat, cairoToUtc } from '@/lib/cairo';
import { useLang, useText } from '@/lib/i18n/text';
import { HEALTH, KINDS, reading, type VitalDto, type VitalKind } from './text';
import { TrendChart } from './TrendChart';

const TONE: Record<NonNullable<VitalDto['level']>, [Tone, typeof Activity]> = { ok: ['good', CheckCircle2], low: ['warn', TrendingDown], high: ['warn', TrendingUp], urgent: ['bad', AlertTriangle] };
const MINE = '/v1/patients/me/vitals';

function Level({ of }: { of: VitalDto }) {
  const t = useText(HEALTH);
  if (!of.level) return null;
  const [tone, Icon] = TONE[of.level];
  return <Chip tone={tone} testId="level" value={of.level}><Icon className="h-3.5 w-3.5" aria-hidden="true" />{t.level[of.level]}</Chip>;
}

/** `2027-01-02T09:30` on the clock of Cairo, for the time field. */
const nowInCairo = () => new Intl.DateTimeFormat('sv-SE', { timeZone: CAIRO, dateStyle: 'short', timeStyle: 'short' }).format(new Date()).replace(' ', 'T');

export function AddVital() {
  const t = useText(HEALTH);
  const [kind, setKind] = useState<VitalKind>('bp');
  const [form, setForm] = useState({ value: '', value2: '', sugar: 'fasting' as NonNullable<VitalDto['sugar_time']>, when: '', note: '' });
  const [last, setLast] = useState<VitalDto | null>(null);
  const set = (part: Partial<typeof form>) => setForm((f) => ({ ...f, ...part }));
  const send = useSend<VitalDto>({
    refresh: [MINE],
    onDone: (saved) => {
      setLast(saved);
      set({ value: '', value2: '', note: '', when: '' });
    },
  });
  const save = (e: FormEvent) => {
    e.preventDefault();
    setLast(null);
    const [date, time] = form.when.split('T');
    const at = date && time ? cairoToUtc(date, time) : null;
    send.mutate({
      path: MINE,
      body: { kind, value: Number(form.value), value2: kind === 'bp' ? Number(form.value2) : null, sugar_time: kind === 'sugar' ? form.sugar : null, note: form.note.trim() || null, ...(at ? { at: at.toISOString() } : {}) },
    });
  };
  const number = (id: 'value' | 'value2', label: string) => (
    <Field label={label}>
      <input data-testid={`vital-${id}`} dir="ltr" inputMode="decimal" type="number" step={kind === 'weight' ? '0.1' : '1'} min={1} required value={form[id]} onChange={(e) => set({ [id]: e.target.value })} className={FIELD} />
    </Field>
  );
  const wrong = (send.error as { status?: number } | null)?.status === 422;
  return (
    <Section icon={HeartPulse} title={t.add} testId="add-vital">
      <form onSubmit={save} className="space-y-4">
        <Tabs label={t.what} value={kind} onChange={(k) => { setKind(k); setLast(null); }} items={KINDS.map((id) => ({ id, label: t.kind[id] }))} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {number('value', kind === 'bp' ? t.upper : `${t.value} (${t.unit[kind]})`)}
          {kind === 'bp' ? number('value2', t.lower) : null}
          {kind === 'sugar' ? (
            <Field label={t.sugarWhen}>
              <select value={form.sugar} onChange={(e) => set({ sugar: e.target.value as typeof form.sugar })} className={FIELD}>
                {(['fasting', 'after_meal', 'random'] as const).map((s) => <option key={s} value={s}>{t.sugarTime[s]}</option>)}
              </select>
            </Field>
          ) : null}
          <Field label={t.when}><input type="datetime-local" dir="ltr" max={nowInCairo()} value={form.when} onChange={(e) => set({ when: e.target.value })} className={FIELD} /></Field>
          <Field label={t.note}><input maxLength={200} value={form.note} onChange={(e) => set({ note: e.target.value })} className={FIELD} /></Field>
        </div>
        {wrong ? <p role="alert" className="text-sm font-semibold text-destructive">{t.bad}</p> : send.error ? <ProblemAlert error={send.error} /> : null}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" data-testid="save-vital" className={BTN_PRIMARY} disabled={send.isPending}>{t.save}</button>
          <p role="status" className="flex items-center gap-2 text-sm font-semibold text-success">{last ? <>{t.saved} <bdi className="clinical-num">{reading(last)}</bdi> <Level of={last} /></> : null}</p>
        </div>
        {last?.level === 'urgent' ? (
          <div role="alert" data-testid="vital-urgent" className="space-y-3 rounded-2xl border-2 border-destructive bg-danger-surface p-4">
            <p className="text-sm font-semibold leading-7 text-foreground">{t.urgent}</p>
            <a href="tel:123" className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-destructive px-5 font-bold text-destructive-foreground"><PhoneCall className="h-5 w-5" aria-hidden="true" />{t.call}</a>
          </div>
        ) : null}
      </form>
    </Section>
  );
}

/** Lines and a table. `path` is the patient's own list, or that of a patient who gave the doctor access. */
export function VitalsView({ path = MINE, own = false }: { path?: string; own?: boolean }) {
  const t = useText(HEALTH);
  const { locale } = useLang();
  const [days, setDays] = useState('90');
  const q = useGet<{ data: VitalDto[] }>(`${path}?days=${days}`, { keep: true });
  const remove = useSend({ refresh: [path] });
  const { when } = cairoFormat(locale);
  const rows = q.data?.data ?? [];
  return (
    <Section icon={Activity} title={t.trends} testId="vitals">
      <div className="mb-4"><Tabs label={t.period} value={days} onChange={setDays} items={(['30', '90', '365'] as const).map((id) => ({ id: id as string, label: t.days[id]! }))} /></div>
      {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
      {q.isLoading ? <SkeletonRows rows={2} /> : null}
      {q.data && rows.length === 0 ? <EmptyState title={t.none} {...(own ? { description: t.noneHint } : {})} /> : null}
      <div className={`grid gap-4 lg:grid-cols-2 ${q.isPlaceholderData ? 'opacity-60' : ''}`}>
        {KINDS.map((kind) => {
          const mine = rows.filter((r) => r.kind === kind);
          const latest = mine[0];
          return latest ? (
            <figure key={kind} className="min-w-0 rounded-2xl border border-border bg-background p-4">
              <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-foreground">{t.kind[kind]}</span>
                <span className="flex items-center gap-2"><bdi className="text-lg font-extrabold text-foreground">{reading(latest)}</bdi><span className="text-xs text-muted-foreground">{t.unit[kind]}</span><Level of={latest} /></span>
              </figcaption>
              <TrendChart kind={kind} rows={mine} />
            </figure>
          ) : null;
        })}
      </div>
      {remove.error ? <ProblemAlert error={remove.error} className="mt-4" /> : null}
      {rows.length > 0 ? (
        <details className="mt-4 rounded-2xl border border-border bg-background" data-testid="vitals-table">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-semibold text-foreground">{t.table}</summary>
          <ul className="divide-y divide-border px-4">
            {rows.map((v) => (
              <li key={v.id} data-testid="vital-row" className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                <span className="w-24 font-semibold text-foreground">{t.kind[v.kind]}</span>
                <bdi className="clinical-num font-bold text-foreground">{reading(v)}</bdi>
                <span className="text-xs text-muted-foreground">{t.unit[v.kind]}{v.sugar_time ? ` · ${t.sugarTime[v.sugar_time]}` : ''}</span>
                <Level of={v} />
                <span className="text-xs text-muted-foreground">{when(v.at)}</span>
                {v.note ? <span className="w-full text-xs text-muted-foreground">{v.note}</span> : null}
                {own ? <span className="ms-auto"><AskButton danger reason={false} label={t.remove} question={t.removeAsk} onSend={() => remove.mutate({ path: `${MINE}/${v.id}`, method: 'DELETE' })} /></span> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <p className="mt-4 text-xs leading-6 text-muted-foreground">{t.general}</p>
    </Section>
  );
}
