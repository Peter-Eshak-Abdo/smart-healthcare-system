'use client';

import type { CashUpResponse, PaymentDto } from '@smarthealth/contracts';
import { Banknote, Check, Eye, Hand, History, Scale, Undo2, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AskButton, Chip, Field, Row, StatGrid, Stat, Tabs } from '@/components/care/ui';
import { BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { Drawer } from '@/components/common/Drawer';
import { EmptyState } from '@/components/common/EmptyState';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { useGet, useSend } from '@/lib/api/hooks';
import { addDays, cairoDate, cairoFormat } from '@/lib/cairo';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';
import { CopyValue } from './PaymentView';
import { PayChip, TestNote, useMethodName } from './labels';
import { Ledger } from './Ledger';

const TEXT = defineText(
  {
    title: 'الحسابات', views: 'القوائم', to_verify: 'تحويلات للمراجعة', unpaid: 'لسه مدفعوش', refunds: 'فلوس لازم ترجع', disputes: 'شكاوى', all: 'الكل', cashup: 'تقفيل اليوم', empty: 'مفيش حاجة هنا دلوقتي',
    checkApp: 'افتح تطبيق البنك وتأكد إن المبلغ وصل بنفس رقم العملية قبل ما توافق.', sent: 'العميل بيقول حوّل', ref: 'رقم العملية', late: 'بعد الوقت', view: 'شوف الصورة', noPic: 'من غير صورة', close: 'اقفل', got: 'اللي وصل فعلاً', accept: 'وصل، وافق', reject: 'مرفوض', rejectQ: 'ليه بترفض؟ العميل هيشوف السبب.',
    over: 'وصل زيادة عن المطلوب. الزيادة:', asCredit: 'رصيد للعميل', asRefund: 'ترجع للعميل', less: 'وصل أقل من المطلوب. الباقي هيفضل مطلوب من العميل.', mine: 'هراجعها أنا', claimed: 'بيراجعها', collect: 'استلمت كاش', collectQ: 'المبلغ اللي استلمته', amount: 'المبلغ', void: 'الغي استلام الكاش', voidQ: 'ليه بتلغيه؟ هيفضل مكتوب في السجل.', adjust: 'صحّح المبلغ', adjustQ: 'المبلغ الصح والسبب',
    refundStart: 'رجّع فلوس', refundQ: 'ليه بترجّع الفلوس؟', refundSent: 'بعتّ المبلغ', refundRef: 'رقم عملية الإرجاع', to: 'على', needs: 'مستنيين العميل يختار ترجعله فين', history: 'السجل', receipt: 'الإيصال',
    keep: 'الشكوى مش في محلها', give: 'رجّع المبلغ', take: 'الدفع وصل فعلاً', resolveQ: 'اكتب السبب. العميل هيشوفه.', due: 'المطلوب', paid: 'اتدفع', onlyManager: 'الشكاوى بيقفلها الدكتور أو المدير.',
    from: 'من', until: 'لحد', cash: 'كاش', instapay: 'إنستاباي', gateway: 'شركة الدفع', credit: 'رصيد مستخدم', back: 'مرتجعات', voids: 'ملغي', net: 'الصافي', count: 'عدد الدفعات', byPerson: 'حسب الموظف', byDay: 'حسب اليوم', today: 'النهارده', week: 'آخر ٧ أيام', month: 'آخر ٣٠ يوم', print: 'اطبع',
  },
  {
    title: 'Payments', views: 'Lists', to_verify: 'Transfers to check', unpaid: 'Not paid yet', refunds: 'Money to send back', disputes: 'Disputes', all: 'All', cashup: 'Daily cash-up', empty: 'Nothing here now',
    checkApp: 'Open the bank app and make sure the money arrived with the same transaction number before you accept.', sent: 'The customer says they sent', ref: 'Transaction number', late: 'After the time limit', view: 'See the picture', noPic: 'No picture', close: 'Close', got: 'What really arrived', accept: 'It arrived, accept', reject: 'Refuse', rejectQ: 'Why do you refuse it? The customer sees the reason.',
    over: 'More arrived than is due. The rest becomes:', asCredit: 'credit', asRefund: 'a refund', less: 'Less arrived than is due. The customer still owes the rest.', mine: 'I check this one', claimed: 'Being checked by', collect: 'I took the cash', collectQ: 'The amount you took', amount: 'Amount', void: 'Undo the cash', voidQ: 'Why? It stays in the history.', adjust: 'Correct the amount', adjustQ: 'The right amount and the reason',
    refundStart: 'Give money back', refundQ: 'Why do you give the money back?', refundSent: 'I sent the money', refundRef: 'Transaction number of the refund', to: 'to', needs: 'Waiting for the customer to choose where it goes', history: 'History', receipt: 'Receipt',
    keep: 'The dispute is not justified', give: 'Refund it', take: 'The payment did arrive', resolveQ: 'Write the reason. The customer sees it.', due: 'Due', paid: 'Paid', onlyManager: 'The doctor or the manager closes disputes.',
    from: 'From', until: 'To', cash: 'Cash', instapay: 'InstaPay', gateway: 'Payment company', credit: 'Credit used', back: 'Refunds', voids: 'Undone', net: 'Net', count: 'Payments', byPerson: 'By person', byDay: 'By day', today: 'Today', week: 'Last 7 days', month: 'Last 30 days', print: 'Print',
  },
);
type View = 'to_verify' | 'unpaid' | 'refunds' | 'disputes' | 'all' | 'cashup';

function Proof({ paymentId, transferId, onClose }: { paymentId: string; transferId: string; onClose: () => void }) {
  const t = useText(TEXT);
  const q = useGet<{ image: string }>(`/v1/desk/payments/${paymentId}/proofs/${transferId}`);
  return (
    <Drawer title={t.view} closeLabel={t.close} onClose={onClose} testId="proof-picture">
      {q.error ? <ProblemAlert error={q.error} /> : null}
      {q.data ? <img src={q.data.image} alt={t.view} className="w-full rounded-2xl border border-border" /> : q.isLoading ? <SkeletonRows shape="card" /> : null}
    </Drawer>
  );
}

function Verify({ p, x, send, busy }: { p: PaymentDto; x: PaymentDto['transfers'][number]; send: (path: string, body?: object) => void; busy: boolean }) {
  const t = useText(TEXT);
  const { locale } = useLang();
  const [got, setGot] = useState(x.claimed_egp);
  const [excess, setExcess] = useState<'credit' | 'refund'>('credit');
  const [picture, setPicture] = useState(false);
  const diff = got - p.remaining_egp;
  return (
    <div data-testid="verify" className="space-y-3 rounded-2xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">{t.sent}</span><b className="clinical-num">{money(x.claimed_egp, locale)}</b>
        {x.late ? <Chip tone="warn">{t.late}</Chip> : null}
      </div>
      {x.reference ? <div><p className="text-xs text-muted-foreground">{t.ref}</p><CopyValue value={x.reference} /></div> : null}
      <p className="text-xs font-semibold text-foreground">{t.checkApp}</p>
      <div className="flex flex-wrap items-end gap-2">
        <Field label={t.got} className="w-36"><input type="number" inputMode="decimal" min="0.01" step="0.01" data-testid="received" value={Number.isNaN(got) ? '' : got} onChange={(e) => setGot(e.target.valueAsNumber)} className={`${FIELD} clinical-num`} /></Field>
        {x.has_image ? <button type="button" className={BTN_SECONDARY} onClick={() => setPicture(true)}><Eye className="h-4 w-4" aria-hidden="true" />{t.view}</button> : <span className="pb-3 text-xs text-muted-foreground">{t.noPic}</span>}
      </div>
      {diff > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-sm"><span>{t.over} <b className="clinical-num">{money(diff, locale)}</b></span>
          {(['credit', 'refund'] as const).map((e) => <button key={e} type="button" aria-pressed={excess === e} className={excess === e ? BTN_PRIMARY : BTN_SECONDARY} onClick={() => setExcess(e)}>{e === 'credit' ? t.asCredit : t.asRefund}</button>)}
        </div>
      ) : diff < 0 ? <p className="text-sm font-semibold text-warning">{t.less}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" data-testid="accept-transfer" className={BTN_PRIMARY} disabled={busy || !(got > 0)} onClick={() => send('verify', { transfer_id: x.id, decision: 'accept', received_egp: got, excess, expected_version: p.version })}><Check className="h-4 w-4" aria-hidden="true" />{t.accept}</button>
        <AskButton danger icon={X} label={t.reject} question={t.rejectQ} testId="reject-transfer" disabled={busy} onSend={({ reason }) => send('verify', { transfer_id: x.id, decision: 'reject', reason, expected_version: p.version })} />
      </div>
      {picture ? <Proof paymentId={p.id} transferId={x.id} onClose={() => setPicture(false)} /> : null}
    </div>
  );
}

export function DeskCard({ p, mayResolve, base = '/v1/desk/payments' }: { p: PaymentDto; mayResolve: boolean; base?: string }) {
  const t = useText(TEXT);
  const { locale, prefix } = useLang();
  const fmt = cairoFormat(locale);
  const methodName = useMethodName();
  const act = useSend<PaymentDto>({ refresh: ['/v1/desk', '/v1/clinic', '/v1/pharmacy', '/v1/admin', '/v1/payments'] });
  const [ledger, setLedger] = useState(false);
  const [refundRef, setRefundRef] = useState('');
  const send = (path: string, body: object = {}) => act.mutate({ path: `${base}/${p.id}/${path}`, body });
  const busy = act.isPending;
  const waiting = p.transfers.filter((x) => x.status === 'pending' && x.kind === 'instapay');
  const cash = p.transfers.filter((x) => x.status === 'accepted' && x.kind === 'cash');
  const desk = base.startsWith('/v1/desk');
  return (
    <li data-testid="desk-payment" data-status={p.status} data-reference={p.reference} className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-bold text-foreground">{p.payer_name}</p>
          <p className="text-xs text-muted-foreground"><bdi className="clinical-num">{p.reference}</bdi> · {methodName(p)} · {fmt.when(p.created_at)}{desk ? '' : ` · ${p.payee.name}`}</p>
        </div>
        <TestNote show={p.is_test} /><PayChip status={p.status} />
      </div>
      <div className="flex flex-wrap gap-x-6 text-sm"><span>{t.due}: <b className="clinical-num">{money(p.due_egp, locale)}</b></span>{p.paid_egp > 0 ? <span>{t.paid}: <b className="clinical-num">{money(p.paid_egp, locale)}</b></span> : null}</div>
      {act.error ? <ProblemAlert error={act.error} /> : null}
      {desk && waiting.length ? (
        p.claimed_by ? <p className="text-xs font-semibold text-muted-foreground">{t.claimed} {p.claimed_by.name}</p>
          : <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={() => act.mutate({ path: `${base}/${p.id}/claim` })}><Hand className="h-4 w-4" aria-hidden="true" />{t.mine}</button>
      ) : null}
      {desk ? waiting.map((x) => <Verify key={x.id} p={p} x={x} send={send} busy={busy} />) : null}
      {p.refunds.filter((r) => r.status !== 'done').map((r) => (
        <div key={r.id} data-testid="refund-todo" className="space-y-2 rounded-2xl border border-warning/40 bg-warning-surface p-3 text-sm">
          <p className="flex flex-wrap items-center gap-2 font-semibold text-foreground"><Undo2 className="h-4 w-4" aria-hidden="true" /><span className="clinical-num">{money(r.amount_egp, locale)}</span>{r.status === 'needs_destination' ? t.needs : null}</p>
          {r.ipa ? <CopyValue value={r.ipa} /> : null}
          {desk && r.status === 'pending' && r.destination !== 'gateway' ? (
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); send('refund-done', { refund_id: r.id, ...(refundRef.trim() ? { reference: refundRef.trim() } : {}) }); }}>
              {r.destination === 'ipa' ? <Field label={t.refundRef} className="flex-1"><input dir="ltr" required minLength={6} maxLength={40} data-testid="refund-reference" value={refundRef} onChange={(e) => setRefundRef(e.target.value)} className={`${FIELD} clinical-num`} /></Field> : null}
              <button type="submit" data-testid="refund-done" className={BTN_PRIMARY} disabled={busy}>{t.refundSent}</button>
            </form>
          ) : null}
        </div>
      ))}
      {p.dispute?.status === 'open' ? (
        <div data-testid="dispute-todo" className="space-y-2 rounded-2xl border border-destructive/40 bg-danger-surface p-3 text-sm text-foreground">
          <p className="flex items-start gap-2 font-semibold"><Scale className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{p.dispute.reason}</p>
          {mayResolve ? (
            <div className="flex flex-wrap gap-2">
              {waiting.length || p.transfers.some((x) => x.status === 'rejected') ? <AskButton label={t.take} question={t.resolveQ} disabled={busy} testId="dispute-take" onSend={({ reason }) => act.mutate({ path: `/v1/desk/payments/${p.id}/resolve-dispute`, body: { resolution: 'accept_payment', reason } })} /> : null}
              {p.paid_egp > p.refunded_egp ? <AskButton label={t.give} question={t.resolveQ} amount={{ label: t.amount, value: p.paid_egp - p.refunded_egp }} disabled={busy} testId="dispute-refund" onSend={({ reason, amount }) => act.mutate({ path: `/v1/desk/payments/${p.id}/resolve-dispute`, body: { resolution: 'refund', amount_egp: amount, reason } })} /> : null}
              <AskButton danger label={t.keep} question={t.resolveQ} disabled={busy} testId="dispute-keep" onSend={({ reason }) => act.mutate({ path: `/v1/desk/payments/${p.id}/resolve-dispute`, body: { resolution: 'keep', reason } })} />
            </div>
          ) : <p>{t.onlyManager}</p>}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {desk && p.remaining_egp > 0 && !waiting.length && !p.gateway?.unresolved && !['CANCELLED', 'REFUNDED', 'REFUND_PENDING'].includes(p.status) ? (
          <AskButton icon={Banknote} label={t.collect} question={t.collectQ} reason={false} amount={{ label: t.amount, value: p.remaining_egp }} disabled={busy} testId="collect-cash" onSend={({ amount }) => send('collect', { amount_egp: amount })} />
        ) : null}
        {desk ? cash.slice(-1).map((x) => (
          <span key={x.id} className="contents">
            <AskButton label={t.adjust} question={t.adjustQ} amount={{ label: t.amount, value: x.received_egp ?? x.claimed_egp }} disabled={busy} testId="adjust-cash" onSend={({ reason, amount }) => send('adjust', { transfer_id: x.id, reason, amount_egp: amount })} />
            <AskButton danger label={t.void} question={t.voidQ} disabled={busy} testId="void-cash" onSend={({ reason }) => send('void', { transfer_id: x.id, reason })} />
          </span>
        )) : null}
        {desk && p.paid_egp > p.refunded_egp && p.refunds.every((r) => r.status === 'done') ? <AskButton icon={Undo2} label={t.refundStart} question={t.refundQ} amount={{ label: t.amount, value: p.paid_egp - p.refunded_egp }} disabled={busy} testId="start-refund" onSend={({ reason, amount }) => send('refund', { reason, amount_egp: amount })} /> : null}
        {p.receipt_no ? <Link className={BTN_SECONDARY} href={`${prefix}/print/receipts/${p.id}` as never}>{t.receipt}</Link> : null}
        <button type="button" data-testid="show-ledger" className={BTN_SECONDARY} onClick={() => setLedger(true)}><History className="h-4 w-4" aria-hidden="true" />{t.history}</button>
      </div>
      {ledger ? <Ledger id={p.id} onClose={() => setLedger(false)} /> : null}
    </li>
  );
}

export function CashUp() {
  const t = useText(TEXT);
  const { locale } = useLang();
  const fmt = cairoFormat(locale);
  const today = cairoDate();
  const [days, setDays] = useState(0);
  const from = addDays(today, -days);
  const q = useGet<CashUpResponse>(`/v1/desk/cash-up?from=${from}&to=${today}`);
  const c = q.data;
  const top = Math.max(1, ...(c?.by_day ?? []).map((d) => d.cash_egp + d.instapay_egp + d.gateway_egp));
  return (
    <div className="space-y-4" data-testid="cash-up">
      <div className="flex flex-wrap gap-2">
        {([[0, t.today], [6, t.week], [29, t.month]] as const).map(([n, label]) => <button key={n} type="button" aria-pressed={days === n} className={days === n ? BTN_PRIMARY : BTN_SECONDARY} onClick={() => setDays(n)}>{label}</button>)}
        <button type="button" className={`${BTN_SECONDARY} no-print`} onClick={() => window.print()}>{t.print}</button>
      </div>
      {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
      {!c ? <SkeletonRows shape="stats" /> : (
        <>
          <StatGrid>
            <Stat icon={Banknote} label={t.net} value={<span data-testid="net">{money(c.totals.net_egp, locale)}</span>} tone="good" />
            <Stat icon={Banknote} label={t.cash} value={money(c.totals.cash_egp, locale)} />
            <Stat icon={Banknote} label={t.instapay} value={money(c.totals.instapay_egp, locale)} />
            <Stat icon={Banknote} label={t.gateway} value={money(c.totals.gateway_egp, locale)} />
          </StatGrid>
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-4">
              <Row label={t.credit}>{money(c.totals.credit_used_egp, locale)}</Row>
              <Row label={t.back}>{money(c.totals.refunds_egp, locale)}</Row>
              <Row label={t.voids}>{money(c.totals.voids_egp, locale)}</Row>
              <Row label={t.count}>{c.totals.payments}</Row>
            </div>
            {c.by_person.length ? (
              <div className="rounded-2xl border border-border bg-card p-4">
                <h3 className="mb-1 text-sm font-bold text-foreground">{t.byPerson}</h3>
                {c.by_person.map((x) => <Row key={x.id} label={<PersonName id={x.id} role={x.role} />}>{t.cash} {money(x.cash_egp, locale)} · {t.instapay} {money(x.instapay_egp, locale)}</Row>)}
              </div>
            ) : null}
          </div>
          {days > 0 && c.by_day.length ? (
            <div className="rounded-2xl border border-border bg-card p-4">
              <h3 className="mb-3 text-sm font-bold text-foreground">{t.byDay}</h3>
              <ul className="space-y-2">
                {c.by_day.map((d) => {
                  const all = d.cash_egp + d.instapay_egp + d.gateway_egp;
                  return (
                    <li key={d.date} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 text-xs">
                      <span className="text-muted-foreground">{fmt.dayOf(d.date)}</span>
                      <span className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted">
                        <span className="bg-success" style={{ width: `${(d.cash_egp / top) * 100}%` }} /><span className="bg-primary" style={{ width: `${(d.instapay_egp / top) * 100}%` }} /><span className="bg-ai" style={{ width: `${(d.gateway_egp / top) * 100}%` }} />
                      </span>
                      <b className="clinical-num">{money(all, locale)}</b>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">{([['bg-success', t.cash], ['bg-primary', t.instapay], ['bg-ai', t.gateway]] as const).map(([c2, n]) => <span key={n} className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${c2}`} />{n}</span>)}</p>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

const ROLE = defineText(
  { doctor: 'الدكتور', secretary: 'السكرتارية', pharmacist: 'الصيدلي', pharmacy_manager: 'المدير', pharmacy_staff: 'موظف', system: 'النظام', patient: 'العميل', admin: 'الإدارة' },
  { doctor: 'Doctor', secretary: 'Secretary', pharmacist: 'Pharmacist', pharmacy_manager: 'Manager', pharmacy_staff: 'Staff', system: 'System', patient: 'Customer', admin: 'Administration' },
);
export function PersonName({ id, role }: { id: string; role: string }) {
  const r = useText(ROLE) as Record<string, string>;
  return <>{r[role] ?? role}{id && role !== 'system' ? <bdi className="clinical-num ms-1 text-xs opacity-70">#{id.slice(0, 4)}</bdi> : null}</>;
}

/** The money desk of a clinic or a pharmacy. */
export function DeskPayments({ mayResolve }: { mayResolve: boolean }) {
  const t = useText(TEXT);
  const [view, setView] = useState<View>('to_verify');
  const q = useGet<{ data: PaymentDto[] }>(view === 'cashup' ? null : `/v1/desk/payments?view=${view}`, { every: 30_000 });
  return (
    <Section icon={Banknote} title={t.title} testId="desk-payments">
      <div className="space-y-4">
        <Tabs label={t.views} value={view} onChange={setView} items={(['to_verify', 'unpaid', 'refunds', 'disputes', 'all', 'cashup'] as const).map((id) => ({ id, label: t[id] }))} />
        {view === 'cashup' ? <CashUp /> : (
          <>
            {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
            {q.isLoading ? <SkeletonRows /> : null}
            {q.data?.data.length === 0 ? <EmptyState title={t.empty} /> : null}
            <ul className="space-y-3" data-guide="list">{q.data?.data.map((p) => <DeskCard key={p.id} p={p} mayResolve={mayResolve} />)}</ul>
          </>
        )}
      </div>
    </Section>
  );
}
