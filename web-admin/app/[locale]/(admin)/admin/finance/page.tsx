'use client';

import type { AdminFinanceResponseSchema, PaymentDto } from '@smarthealth/contracts';
import { Download, GitBranch, Landmark, Scale } from 'lucide-react';
import { useState } from 'react';
import type { z } from 'zod';
import { AskButton, Chip, Field, Row, Stat, StatGrid, Tabs } from '@/components/care/ui';
import { BTN_PRIMARY, FIELD } from '@/components/common/controls';
import { EmptyState } from '@/components/common/EmptyState';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { DeskCard } from '@/components/pay/DeskPayments';
import { PayChip } from '@/components/pay/labels';
import { apiFetchBlob } from '@/lib/api/client';
import { useGet, useSend } from '@/lib/api/hooks';
import { addDays, cairoDate, cairoFormat } from '@/lib/cairo';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  {
    title: 'آخر ٧ أيام', net: 'الصافي', cash: 'كاش', instapay: 'إنستاباي', gateway: 'أونلاين', refunds: 'فلوس رجعت', voids: 'كاش اتلغى', credit: 'اتدفع من الرصيد', states: 'العمليات حسب حالتها', failover: 'بدايل الدفع', insta: 'إنستاباي', up: 'شغال', down: 'واقف', stop: 'وقّف إنستاباي', stopQ: 'المرضى هيتعرض عليهم الكاش أو الأونلاين، وطلباتهم وحجوزاتهم هتفضل زي ما هي. اكتب السبب.', start: 'شغّل إنستاباي', switched: 'بدأوا بإنستاباي وكمّلوا بطريقة تانية', unresolved: 'عمليات أونلاين لسه نتيجتها مش معروفة', failed: 'عمليات أونلاين فشلت', provider: 'شركة الدفع', test: 'وضع التجربة', live: 'حقيقي', none: 'مفيش',
    lists: 'عمليات محتاجة نظرة', views: { disputes: 'شكاوى', suspicious: 'إيصالات مشكوك فيها', refunds: 'استرجاعات', recent: 'الأحدث' }, dup: 'رقم عملية أو صورة اتكرروا', empty: 'مفيش حاجة هنا', export: 'سجل الحسابات للمراجعة', exportHint: 'أرقام ومبالغ وحالات وبصمات بس. من غير أسماء ولا أدوية ولا أسباب كشف.', from: 'من', to: 'لحد', get: 'نزّل CSV',
  },
  {
    title: 'The last 7 days', net: 'Net', cash: 'Cash', instapay: 'InstaPay', gateway: 'Online', refunds: 'Money returned', voids: 'Cash taken back', credit: 'Paid from credit', states: 'Payments by state', failover: 'Ways around a failure', insta: 'InstaPay', up: 'Working', down: 'Stopped', stop: 'Stop InstaPay', stopQ: 'Patients are offered cash or online payment, and their orders and bookings stay as they are. Write why.', start: 'Start InstaPay again', switched: 'Began with InstaPay and paid another way', unresolved: 'Online payments with an unknown result', failed: 'Online payments that failed', provider: 'Payment company', test: 'Test mode', live: 'Live', none: 'None',
    lists: 'Payments that need a look', views: { disputes: 'Disputes', suspicious: 'Suspicious receipts', refunds: 'Refunds', recent: 'Latest' }, dup: 'A transfer number or a picture was used twice', empty: 'Nothing here', export: 'Ledger for the auditors', exportHint: 'Only ids, amounts, states and fingerprints. No names, no medicines and no visit reasons.', from: 'From', to: 'To', get: 'Download CSV',
  },
);
type View = 'disputes' | 'suspicious' | 'refunds' | 'recent';

export default function AdminFinancePage() {
  const t = useText(TEXT);
  const { locale } = useLang();
  const fmt = cairoFormat(locale);
  const today = cairoDate();
  const [view, setView] = useState<View>('disputes');
  const [range, setRange] = useState({ from: addDays(today, -29), to: today });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<unknown>(null);
  const q = useGet<z.infer<typeof AdminFinanceResponseSchema>>('/v1/admin/finance');
  const list = useGet<{ data: PaymentDto[] }>(`/v1/admin/payments?view=${view}`);
  const act = useSend({ refresh: ['/v1/admin/finance'] });
  const d = q.data;
  const download = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const { blob, filename } = await apiFetchBlob(`/v1/admin/finance/export?from=${range.from}&to=${range.to}`);
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement('a'), { href: url, download: filename ?? 'smarthealth-ledger.csv' }).click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setExportError(e);
    } finally {
      setExporting(false);
    }
  };
  return (
    <div className="space-y-5">
      {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
      {q.isLoading ? <SkeletonRows shape="stats" /> : null}
      {d ? (
        <>
          <StatGrid>
            <Stat icon={Landmark} label={`${t.net} · ${t.title}`} value={money(d.last_7_days.net_egp, locale)} tone="good" />
            <Stat icon={Landmark} label={t.cash} value={money(d.last_7_days.cash_egp, locale)} />
            <Stat icon={Landmark} label={t.instapay} value={money(d.last_7_days.instapay_egp, locale)} />
            <Stat icon={Landmark} label={t.gateway} value={money(d.last_7_days.gateway_egp, locale)} />
          </StatGrid>
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <Section icon={GitBranch} title={t.failover} testId="failover">
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">{t.insta}: <Chip testId="instapay-state" value={d.instapay.available ? 'up' : 'down'} tone={d.instapay.available ? 'good' : 'bad'}>{d.instapay.available ? t.up : t.down}</Chip>{d.instapay.note ? <span className="text-xs font-normal text-muted-foreground">{d.instapay.note}</span> : null}</div>
              <div className="my-3"><Row label={t.switched}>{d.failover.switched}</Row><Row label={t.unresolved}>{d.failover.gateway_unresolved}</Row><Row label={t.failed}>{d.failover.gateway_failed}</Row><Row label={t.provider}>{d.gateway.enabled ? <><bdi>{d.gateway.provider}</bdi> · {d.gateway.is_test ? t.test : t.live}</> : t.none}</Row></div>
              {act.error ? <ProblemAlert error={act.error} className="mb-3" /> : null}
              {d.instapay.available
                ? <AskButton danger label={t.stop} question={t.stopQ} disabled={act.isPending} testId="instapay-stop" onSend={({ reason }) => act.mutate({ path: '/v1/admin/finance/instapay', method: 'PUT', body: { available: false, note: reason } })} />
                : <button type="button" data-testid="instapay-start" className={BTN_PRIMARY} disabled={act.isPending} onClick={() => act.mutate({ path: '/v1/admin/finance/instapay', method: 'PUT', body: { available: true } })}>{t.start}</button>}
            </Section>
            <Section icon={Landmark} title={t.states}>
              <ul className="space-y-2">{Object.entries(d.by_status).sort(([, a], [, b]) => b - a).map(([s, n]) => <li key={s} className="flex items-center justify-between"><PayChip status={s as PaymentDto['status']} /><b className="clinical-num">{n}</b></li>)}</ul>
              <div className="mt-3 border-t border-border pt-2"><Row label={t.refunds}>{money(d.last_7_days.refunds_egp, locale)}</Row><Row label={t.voids}>{money(d.last_7_days.voids_egp, locale)}</Row><Row label={t.credit}>{money(d.last_7_days.credit_used_egp, locale)}</Row></div>
            </Section>
          </div>
          {d.duplicate_references.length ? (
            <Section icon={Scale} title={t.dup} testId="duplicates"><ul className="space-y-1 text-sm">{d.duplicate_references.map((x) => <li key={x.id} className="flex justify-between gap-3"><bdi className="clinical-num truncate">{x.payment_id}</bdi><span className="clinical-num text-xs text-muted-foreground">{fmt.when(x.at)}</span></li>)}</ul></Section>
          ) : null}
        </>
      ) : null}
      <Section icon={Scale} title={t.lists} testId="admin-payments">
        <div className="space-y-4">
          <Tabs label={t.lists} value={view} onChange={setView} items={(['disputes', 'suspicious', 'refunds', 'recent'] as const).map((id) => ({ id, label: t.views[id] }))} />
          {list.error ? <ProblemAlert error={list.error} onRetry={() => void list.refetch()} /> : null}
          {list.isLoading ? <SkeletonRows /> : null}
          {list.data?.data.length === 0 ? <EmptyState title={t.empty} /> : null}
          <ul className="space-y-3" data-guide="list">{list.data?.data.map((p) => <DeskCard key={p.id} p={p} mayResolve base="/v1/admin/payments" />)}</ul>
        </div>
      </Section>
      <Section icon={Download} title={t.export} testId="finance-export">
        <p className="mb-3 text-sm text-muted-foreground">{t.exportHint}</p>
        <div className="flex flex-wrap items-end gap-3" data-guide="export">
          <Field label={t.from}><input type="date" max={range.to} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} className={FIELD} /></Field>
          <Field label={t.to}><input type="date" min={range.from} max={today} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} className={FIELD} /></Field>
          <button type="button" data-testid="export-ledger" className={BTN_PRIMARY} disabled={exporting || !range.from || !range.to} onClick={() => void download()}><Download className="h-4 w-4" aria-hidden="true" />{t.get}</button>
        </div>
        {exportError ? <ProblemAlert error={exportError} className="mt-3" /> : null}
      </Section>
    </div>
  );
}
