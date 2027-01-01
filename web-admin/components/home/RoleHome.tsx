'use client';

import type { AdminFinanceResponseSchema, ClinicDashboardResponseSchema, ClinicQueueResponse, PharmacyDashboardResponseSchema } from '@smarthealth/contracts';
import {
  AlertTriangle, Banknote, Bike, Boxes, CalendarOff, CheckCircle2, ClipboardList, Landmark, ListOrdered, PackageCheck, Plug, Receipt, Scale, ScrollText, Star, Timer, Undo2, UserRound, Users, Wallet,
} from 'lucide-react';
import Link from 'next/link';
import type { z } from 'zod';
import { Chip, Meter, Stat, StatGrid } from '@/components/care/ui';
import { BTN_PRIMARY } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { useGet } from '@/lib/api/hooks';
import { cairoFormat } from '@/lib/cairo';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  {
    today: 'عيادة النهارده', queue: 'افتح الدور', waiting: 'مستنيين', now: 'مع الدكتور', nobody: 'محدش', verify: 'تحويلات للمراجعة', refunds: 'فلوس لازم ترجع', disputes: 'شكاوى مفتوحة', visits: 'زيارات النهارده', kinds: { new: 'كشف', follow_up: 'استشارة', rep: 'مندوب' }, income: 'دخل النهارده', week: 'دخل آخر ٧ أيام', cash: 'كاش', instapay: 'إنستاباي', gateway: 'أونلاين', leaves: 'الإجازات الجاية', noLeaves: 'مفيش إجازات', secretaries: 'سكرتارية شغالة', list: 'أدوية في ليستتك',
    pharmacy: 'الصيدلية النهارده', placed: 'طلبات جديدة', preparing: 'بيتجهّزوا', delivering: 'في الطريق', delivered: 'اتسلّموا النهارده', stock: 'المخزون', low: 'قرب يخلص', expiring: 'قرب ينتهي', expired: 'منتهي', shift: 'الشيفت', on: 'شيفتك شغال من', off: 'مفيش شيفت مفتوح', start: 'ابدأ الشيفت', drawer: 'المفروض في الدرج', pos: 'الربط مع برنامج الصيدلية', connected: 'شغال', apart: 'من غير ربط', seen: 'آخر اتصال', failed: 'رسايل مظبطتش', staff: 'في الفريق', activity: 'آخر اللي حصل', quiet: 'لسه محصلش حاجة النهارده', all: 'كله',
    finance: 'الفلوس والشكاوى', net: 'صافي آخر ٧ أيام', dup: 'أرقام عمليات متكررة', insta: 'إنستاباي', up: 'شغال', down: 'واقف',
    actions: { SHIFT_STARTED: 'بدأ شيفت', SHIFT_CLOSED: 'قفل شيفت', STOCK_UPDATED: 'عدّل المخزون', STOCK_IMPORTED: 'استورد مخزون', PHARMACY_ORDER_CHANGED: 'حرّك طلب', PHARMACY_SETTINGS_UPDATED: 'عدّل إعدادات الصيدلية', PAYMENT_PROOF_DECIDED: 'راجع تحويل', PAYMENT_CASH_VOIDED: 'لغى استلام كاش', PAYMENT_CASH_ADJUSTED: 'صحّح مبلغ كاش', PAYMENT_REFUND_OPENED: 'فتح استرجاع', PAYMENT_REFUND_SENT: 'رجّع فلوس', PAYMENT_DISPUTE_RESOLVED: 'حل شكوى', POS_KEY_CREATED: 'عمل مفتاح ربط', POS_KEY_REVOKED: 'لغى مفتاح ربط', POS_SETTINGS_UPDATED: 'عدّل إعدادات الربط', POS_SECRET_CHANGED: 'غيّر كلمة التوقيع', RX_DISPENSED: 'صرف روشتة', RX_VERIFIED: 'راجع روشتة', RX_FRAUD_REPORTED: 'بلّغ عن روشتة', USER_PROFILE_UPDATED: 'عدّل بياناته' } as Record<string, string>,
  },
  {
    today: 'The clinic today', queue: 'Open the queue', waiting: 'Waiting', now: 'With the doctor', nobody: 'Nobody', verify: 'Transfers to check', refunds: 'Refunds to send', disputes: 'Open disputes', visits: 'Visits today', kinds: { new: 'New', follow_up: 'Follow-up', rep: 'Reps' }, income: 'Income today', week: 'Income of the last 7 days', cash: 'Cash', instapay: 'InstaPay', gateway: 'Online', leaves: 'Coming days off', noLeaves: 'None planned', secretaries: 'Active secretaries', list: 'Medicines on your list',
    pharmacy: 'The pharmacy today', placed: 'New orders', preparing: 'Being packed', delivering: 'On the way', delivered: 'Delivered today', stock: 'Stock', low: 'Running low', expiring: 'Expiring soon', expired: 'Expired', shift: 'Shift', on: 'Your shift runs since', off: 'No open shift', start: 'Start the shift', drawer: 'Should be in the drawer', pos: 'Connection to your software', connected: 'On', apart: 'Not connected', seen: 'Last contact', failed: 'Failed messages', staff: 'In the team', activity: 'What happened last', quiet: 'Nothing yet', all: 'All',
    finance: 'Money and disputes', net: 'Net of the last 7 days', dup: 'Repeated transfer numbers', insta: 'InstaPay', up: 'Working', down: 'Stopped',
    actions: { SHIFT_STARTED: 'Started a shift', SHIFT_CLOSED: 'Closed a shift', STOCK_UPDATED: 'Changed the stock', STOCK_IMPORTED: 'Imported stock', PHARMACY_ORDER_CHANGED: 'Moved an order on', PHARMACY_SETTINGS_UPDATED: 'Changed the pharmacy settings', PAYMENT_PROOF_DECIDED: 'Checked a transfer', PAYMENT_CASH_VOIDED: 'Took back a cash entry', PAYMENT_CASH_ADJUSTED: 'Corrected a cash amount', PAYMENT_REFUND_OPENED: 'Opened a refund', PAYMENT_REFUND_SENT: 'Sent money back', PAYMENT_DISPUTE_RESOLVED: 'Solved a dispute', POS_KEY_CREATED: 'Created a connection key', POS_KEY_REVOKED: 'Revoked a connection key', POS_SETTINGS_UPDATED: 'Changed the connection', POS_SECRET_CHANGED: 'Changed the signing secret', RX_DISPENSED: 'Dispensed a prescription', RX_VERIFIED: 'Checked a prescription', RX_FRAUD_REPORTED: 'Reported a prescription', USER_PROFILE_UPDATED: 'Changed the profile' } as Record<string, string>,
  },
);

/** Cash, transfers and online payments side by side; the numbers stand beside the bars. */
function Income({ cash, instapay, gateway }: { cash: number; instapay: number; gateway: number }) {
  const t = useText(TEXT);
  const { locale } = useLang();
  const all = cash + instapay + gateway;
  return (
    <ul className="space-y-3" data-testid="income">
      {([['cash', cash, 'good'], ['instapay', instapay, 'info'], ['gateway', gateway, 'warn']] as const).map(([k, v, tone]) => (
        <li key={k}><p className="mb-1 flex justify-between text-sm"><span className="text-muted-foreground">{t[k]}</span><b className="clinical-num">{money(v, locale)}</b></p><Meter value={v} max={all} tone={tone} label={`${t[k]} ${money(v, locale)}`} /></li>
      ))}
    </ul>
  );
}

/** The doctor's numbers of the day, above the patients. */
export function ClinicBoard() {
  const t = useText(TEXT);
  const { locale, prefix } = useLang();
  const fmt = cairoFormat(locale);
  const q = useGet<z.infer<typeof ClinicDashboardResponseSchema>>('/v1/clinic/dashboard', { every: 60_000 });
  const d = q.data;
  if (q.error) return <ProblemAlert error={q.error} onRetry={() => void q.refetch()} />;
  if (!d) return <SkeletonRows shape="stats" />;
  const r = d.revenue.totals;
  return (
    <div className="space-y-5" data-testid="clinic-board">
      <StatGrid>
        <Stat icon={Users} label={t.waiting} value={d.counts.waiting} href="/doctor/clinic/queue" />
        <Stat icon={Banknote} label={t.verify} value={d.to_verify} tone={d.to_verify ? 'warn' : 'quiet'} href="/doctor/payments" />
        <Stat icon={Undo2} label={t.refunds} value={d.refunds_to_send} tone={d.refunds_to_send ? 'warn' : 'quiet'} href="/doctor/payments" />
        <Stat icon={Scale} label={t.disputes} value={d.open_disputes} tone={d.open_disputes ? 'bad' : 'quiet'} href="/doctor/payments" />
      </StatGrid>
      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Section icon={ListOrdered} title={t.visits}>
          <ul className="grid grid-cols-3 gap-2 text-center">{(['new', 'follow_up', 'rep'] as const).map((k) => <li key={k} className="rounded-xl bg-muted p-3"><b className="clinical-num block text-xl text-foreground">{d.counts[k]}</b><span className="text-xs text-muted-foreground">{t.kinds[k]}</span></li>)}</ul>
          <Link href={`${prefix}/doctor/clinic/queue` as never} className={`${BTN_PRIMARY} mt-3 w-full`}>{t.queue}</Link>
        </Section>
        <Section icon={Wallet} title={t.income}><Income cash={r.cash_egp} instapay={r.instapay_egp} gateway={r.gateway_egp} /></Section>
        <Section icon={CalendarOff} title={t.leaves}>
          {d.upcoming_leaves.length === 0 ? <Muted>{t.noLeaves}</Muted> : <ul className="space-y-1.5 text-sm">{d.upcoming_leaves.slice(0, 3).map((l) => <li key={l.id} className="flex justify-between gap-2"><span>{fmt.dayOf(l.date_from)}{l.date_to !== l.date_from ? ` ← ${fmt.dayOf(l.date_to)}` : ''}</span>{l.affected ? <Chip tone="warn">{l.affected}</Chip> : null}</li>)}</ul>}
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground"><Link href={`${prefix}/doctor/clinic/team` as never} className="inline-flex min-h-11 items-center gap-1"><UserRound className="h-4 w-4" aria-hidden="true" /><b className="clinical-num text-foreground">{d.secretaries}</b> {t.secretaries}</Link><Link href={`${prefix}/doctor/formulary` as never} className="inline-flex min-h-11 items-center gap-1"><Star className="h-4 w-4" aria-hidden="true" /><b className="clinical-num text-foreground">{d.formulary_items}</b> {t.list}</Link></p>
        </Section>
      </div>
    </div>
  );
}

/** The start page of the manager and the staff, and a short strip for a pharmacist. */
export function PharmacyBoard({ short = false }: { short?: boolean }) {
  const t = useText(TEXT);
  const { locale, prefix } = useLang();
  const fmt = cairoFormat(locale);
  const q = useGet<z.infer<typeof PharmacyDashboardResponseSchema>>('/v1/pharmacy/dashboard', { every: 60_000 });
  const d = q.data;
  if (q.error) return <ProblemAlert error={q.error} onRetry={() => void q.refetch()} />;
  if (!d) return <SkeletonRows shape="stats" />;
  return (
    <div className="space-y-5" data-testid="pharmacy-board">
      <div data-testid="shift-banner" className={`flex flex-wrap items-center gap-3 rounded-2xl border p-4 ${d.shift ? 'border-success/40 bg-success/10' : 'border-warning/50 bg-warning-surface'}`}>
        <Timer className="h-6 w-6 shrink-0 text-foreground" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm font-bold text-foreground">{d.shift ? <>{t.on} <span className="clinical-num">{d.shift.started_at ? fmt.time(d.shift.started_at) : ''}</span><span className="block text-xs font-normal text-muted-foreground">{t.drawer} <span className="clinical-num">{money(d.shift.expected_cash_egp, locale)}</span></span></> : t.off}</p>
        <Link href={`${prefix}/pharmacy/shifts` as never} className={BTN_PRIMARY}>{d.shift ? t.shift : t.start}</Link>
      </div>
      <StatGrid>
        <Stat icon={ClipboardList} label={t.placed} value={d.orders.placed} tone={d.orders.placed ? 'warn' : 'quiet'} href="/pharmacy/orders" />
        <Stat icon={PackageCheck} label={t.preparing} value={d.orders.preparing} href="/pharmacy/orders" />
        <Stat icon={Bike} label={t.delivering} value={d.orders.delivering} href="/pharmacy/orders" />
        <Stat icon={CheckCircle2} label={t.delivered} value={d.orders.delivered_today} tone="good" href="/pharmacy/orders" />
      </StatGrid>
      {short ? null : (
        <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
          {d.revenue ? <Section icon={Wallet} title={t.week}><Income cash={d.revenue.totals.cash_egp} instapay={d.revenue.totals.instapay_egp} gateway={d.revenue.totals.gateway_egp} /></Section> : null}
          <Section icon={Banknote} title={t.finance}>
            <ul className="space-y-2 text-sm">{([[t.verify, d.to_verify, 'warn'], [t.refunds, d.refunds_to_send, 'warn'], [t.disputes, d.open_disputes, 'bad']] as const).map(([label, n, tone]) => <li key={label} className="flex items-center justify-between"><Link href={`${prefix}/pharmacy/payments` as never} className="flex min-h-11 flex-1 items-center">{label}</Link><Chip tone={n ? tone : 'quiet'}>{n}</Chip></li>)}</ul>
          </Section>
          <Section icon={Boxes} title={t.stock}>
            <ul className="space-y-2 text-sm">{([[t.low, d.stock.low, 'warn'], [t.expiring, d.stock.expiring, 'warn'], [t.expired, d.stock.expired, 'bad']] as const).map(([label, n, tone]) => <li key={label} className="flex items-center justify-between"><Link href={`${prefix}/pharmacy/stock` as never} className="flex min-h-11 flex-1 items-center">{label}</Link><Chip tone={n ? tone : 'quiet'}>{n}</Chip></li>)}</ul>
          </Section>
          {d.revenue ? (
            <Section icon={Plug} title={t.pos}>
              <p className="flex items-center gap-2 text-sm"><Chip testId="pos-health" tone={!d.pos.connected ? 'quiet' : d.pos.failed_deliveries ? 'bad' : 'good'}>{d.pos.connected ? t.connected : t.apart}</Chip>{d.pos.last_seen_at ? <span className="text-xs text-muted-foreground">{t.seen} <span className="clinical-num">{fmt.when(d.pos.last_seen_at)}</span></span> : null}</p>
              {d.pos.failed_deliveries ? <p className="mt-2 text-sm text-destructive"><AlertTriangle className="me-1 inline h-4 w-4" aria-hidden="true" />{t.failed}: <b className="clinical-num">{d.pos.failed_deliveries}</b></p> : null}
              <p className="mt-2 text-xs text-muted-foreground"><b className="clinical-num text-foreground">{d.staff}</b> {t.staff}</p>
            </Section>
          ) : null}
          <Section icon={ScrollText} title={t.activity} className="md:col-span-2">
            {d.activity.length === 0 ? <Muted>{t.quiet}</Muted> : null}
            <ul className="divide-y divide-border text-sm">{d.activity.slice(0, 8).map((a, i) => <li key={i} className="flex items-center gap-3 py-2"><span className="min-w-0 flex-1 truncate">{t.actions[a.action] ?? <bdi>{a.action.toLowerCase().replaceAll('_', ' ')}</bdi>}{a.by ? <span className="text-xs text-muted-foreground"> · {a.by}</span> : null}</span><span className="clinical-num text-xs text-muted-foreground">{fmt.when(a.at)}</span></li>)}</ul>
          </Section>
        </div>
      )}
    </div>
  );
}

/** For the administration: the money of the last week and what needs a look. */
export function FinanceStrip() {
  const t = useText(TEXT);
  const { locale } = useLang();
  const q = useGet<z.infer<typeof AdminFinanceResponseSchema>>('/v1/admin/finance');
  const d = q.data;
  if (!d) return q.error ? null : <SkeletonRows shape="stats" />;
  return (
    <Section icon={Landmark} title={t.finance} testId="finance-strip">
      <StatGrid>
        <Stat icon={Wallet} label={t.net} value={money(d.last_7_days.net_egp, locale)} tone="good" href="/admin/finance" />
        <Stat icon={Scale} label={t.disputes} value={d.open_disputes} tone={d.open_disputes ? 'bad' : 'quiet'} href="/admin/finance" />
        <Stat icon={Receipt} label={t.dup} value={d.duplicate_references.length} tone={d.duplicate_references.length ? 'warn' : 'quiet'} href="/admin/finance" />
        <Stat icon={Banknote} label={t.insta} value={d.instapay.available ? t.up : t.down} tone={d.instapay.available ? 'good' : 'bad'} href="/admin/finance" />
      </StatGrid>
    </Section>
  );
}

/** Two numbers above the queue for the secretary. */
export function DeskStrip() {
  const t = useText(TEXT);
  const pay = useGet<{ data: unknown[] }>('/v1/desk/payments?view=to_verify', { every: 60_000 });
  const back = useGet<{ data: unknown[] }>('/v1/desk/payments?view=refunds');
  const queue = useGet<ClinicQueueResponse>('/v1/clinic/queue', { every: 60_000 });
  const leaves = useGet<{ data: unknown[] }>('/v1/clinic/leaves');
  const count = (q: typeof pay) => q.data?.data.length ?? '—';
  return (
    <div className="mb-5" data-testid="desk-strip">
      <StatGrid>
        <Stat icon={Banknote} label={t.verify} value={count(pay)} tone={pay.data?.data.length ? 'warn' : 'quiet'} href="/desk/payments" />
        <Stat icon={Undo2} label={t.refunds} value={count(back)} tone={back.data?.data.length ? 'warn' : 'quiet'} href="/desk/payments" />
        <Stat icon={UserRound} label={t.now} value={queue.data?.now_serving?.name ?? t.nobody} tone="good" />
        <Stat icon={CalendarOff} label={t.leaves} value={count(leaves)} tone="quiet" href="/desk/leaves" />
      </StatGrid>
    </div>
  );
}
