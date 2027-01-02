'use client';

import type { ClinicQueueResponse, PaymentDto, QueueItem, VisitType } from '@smarthealth/contracts';
import { ArrowDown, ArrowUp, Banknote, BriefcaseMedical, Clock, ListOrdered, Siren, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { AskButton, Chip, Field, Stat, StatGrid, type Tone } from '@/components/care/ui';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { EmptyState } from '@/components/common/EmptyState';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { PayChip } from '@/components/pay/labels';
import { useGet, useSend } from '@/lib/api/hooks';
import { cairoDate, cairoFormat } from '@/lib/cairo';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';
import { cn } from '@/lib/utils';

const TEXT = defineText(
  {
    title: 'دور العيادة', fcfs: 'بالدور (أسبقية الحضور)', time_slot: 'بالمواعيد', next: 'نادي اللي بعده', now: 'مع الدكتور دلوقتي', nobody: 'مفيش حد مع الدكتور', day: 'اليوم', closed: 'العيادة قافلة',
    kind: { new: 'كشف', follow_up: 'استشارة', rep: 'مندوب' }, waiting: 'في الانتظار', expected: 'لسه موصلوش', done: 'خلصوا', ends: 'آخر اليوم حوالي', number: 'رقم', eta: 'دوره حوالي', min: 'دقيقة', urgent: 'مستعجل', move: 'لازم ينقل ميعاده',
    status: { booked: 'محجوز', checked_in: 'وصل', in_consultation: 'مع الدكتور', completed: 'خلص', no_show: 'مجاش', cancelled: 'اتلغى' } as Record<string, string>,
    arrived: 'وصل', enter: 'يدخل', finish: 'خلص', absent: 'مجاش', cancel: 'الغي', makeUrgent: 'خليه مستعجل', urgentQ: 'سبب الاستعجال (بيتسجّل)', notUrgent: 'مش مستعجل', up: 'قدّمه', down: 'أخّره', pay: 'حصّل الكشف', cash: 'استلم كاش', cashQ: 'المبلغ اللي استلمته', amount: 'المبلغ',
    walkIn: 'مريض من غير حجز', rep: 'مندوب شركة', name: 'الاسم', phone: 'الموبايل (اختياري)', at: 'ميعاد محدد (اختياري)', atHint: 'بيتقفل في الحجز أونلاين', urgentWhy: 'حالة مستعجلة؟ اكتب السبب', company: 'الشركة (اختياري)', product: 'الدوا (اختياري)', repHint: 'من غير رسوم. بيدخل بعد عدد المرضى اللي الدكتور محدده.', add: 'ضيف للدور', empty: 'مفيش حد في الدور', past: 'خلصوا أو اتلغوا',
  },
  {
    title: 'Clinic queue', fcfs: 'First come, first served', time_slot: 'By appointment time', next: 'Call the next one', now: 'With the doctor now', nobody: 'Nobody is with the doctor', day: 'Day', closed: 'The clinic is closed',
    kind: { new: 'New visit', follow_up: 'Follow-up', rep: 'Representative' }, waiting: 'Waiting', expected: 'Not here yet', done: 'Finished', ends: 'Day ends at about', number: 'No.', eta: 'Turn at about', min: 'min', urgent: 'Urgent', move: 'Has to move',
    status: { booked: 'Booked', checked_in: 'Arrived', in_consultation: 'With the doctor', completed: 'Finished', no_show: 'Did not come', cancelled: 'Cancelled' } as Record<string, string>,
    arrived: 'Arrived', enter: 'Goes in', finish: 'Finished', absent: 'Did not come', cancel: 'Cancel', makeUrgent: 'Mark urgent', urgentQ: 'Why is it urgent? (it is logged)', notUrgent: 'Not urgent', up: 'Move up', down: 'Move down', pay: 'Take the fee', cash: 'Take cash', cashQ: 'The amount you took', amount: 'Amount',
    walkIn: 'Patient without a booking', rep: 'Medical representative', name: 'Name', phone: 'Mobile (optional)', at: 'Exact time (optional)', atHint: 'It is closed for online booking too', urgentWhy: 'Urgent? Write why', company: 'Company (optional)', product: 'Product (optional)', repHint: 'No fee. Goes in after the number of patients the doctor has set.', add: 'Add to the queue', empty: 'The queue is empty', past: 'Finished or cancelled',
  },
);
const TONE: Record<string, Tone> = { booked: 'quiet', checked_in: 'info', in_consultation: 'good', completed: 'quiet', no_show: 'bad', cancelled: 'quiet' };
const ENDED = new Set(['completed', 'no_show', 'cancelled']);

function AddForm({ kind, today, onSend, busy }: { kind: 'walk-ins' | 'reps'; today: string; onSend: (body: object) => void; busy: boolean }) {
  const t = useText(TEXT);
  const empty = { name: '', phone: '', visit_type: 'new' as VisitType, time: '', priority_reason: '', company: '', product: '' };
  const [f, setF] = useState(empty);
  const set = (patch: Partial<typeof empty>) => setF({ ...f, ...patch });
  const text = (key: 'name' | 'company' | 'product' | 'priority_reason', label: string, more: object = {}) => (
    <Field label={label}><input data-testid={`${kind}-${key}`} maxLength={120} value={f[key]} onChange={(e) => set({ [key]: e.target.value })} className={FIELD} {...more} /></Field>
  );
  return (
    <form
      className="grid gap-3 rounded-2xl border border-border bg-background p-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const { cairoToUtc } = await import('@/lib/cairo');
        const at = f.time ? cairoToUtc(today, f.time) : null;
        onSend(
          kind === 'reps'
            ? { name: f.name.trim(), ...(f.company.trim() ? { company: f.company.trim() } : {}), ...(f.product.trim() ? { product: f.product.trim() } : {}) }
            : { name: f.name.trim(), visit_type: f.visit_type, ...(f.phone.trim() ? { phone: f.phone.trim() } : {}), ...(at ? { starts_at: at.toISOString() } : {}), ...(f.priority_reason.trim() ? { priority_reason: f.priority_reason.trim() } : {}) },
        );
        setF(empty);
      }}
    >
      {text('name', t.name, { required: true, minLength: 2 })}
      {kind === 'reps' ? (
        <>{text('company', t.company)}{text('product', t.product)}<p className="text-xs text-muted-foreground sm:col-span-2">{t.repHint}</p></>
      ) : (
        <>
          <Field label={t.phone}><input type="tel" inputMode="tel" dir="ltr" pattern="(?:\+?20|0)1[0125][0-9]{8}" value={f.phone} onChange={(e) => set({ phone: e.target.value })} className={`${FIELD} clinical-num`} /></Field>
          <div className="flex gap-2 sm:col-span-2">{(['new', 'follow_up'] as const).map((k) => <button key={k} type="button" aria-pressed={f.visit_type === k} className={`${f.visit_type === k ? BTN_PRIMARY : BTN_SECONDARY} flex-1`} onClick={() => set({ visit_type: k })}>{t.kind[k]}</button>)}</div>
          <Field label={t.at} hint={t.atHint}><input type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} className={`${FIELD} clinical-num`} /></Field>
          {text('priority_reason', t.urgentWhy, { minLength: 5 })}
        </>
      )}
      <button type="submit" data-testid={`${kind}-add`} className={`${BTN_PRIMARY} sm:col-span-2`} disabled={busy || f.name.trim().length < 2}>{t.add}</button>
    </form>
  );
}

function QueueRow({ i, line, today, canPay, act }: { i: QueueItem; line: QueueItem[]; today: boolean; canPay: boolean; act: ReturnType<typeof useSend<ClinicQueueResponse>> }) {
  const t = useText(TEXT);
  const { locale } = useLang();
  const fmt = cairoFormat(locale);
  const base = `/v1/clinic/queue/${i.source}/${i.id}`;
  const busy = act.isPending;
  const to = (status: string) => act.mutate({ path: `${base}/status`, body: { status } });
  const desk = useSend<PaymentDto>({ refresh: ['/v1/clinic', '/v1/desk'] });
  // One press takes the fee: the payment is opened, then the cash is written on it.
  const takeCash = async (amount: number) => {
    const p = await desk.mutateAsync({ path: '/v1/desk/payments', body: { subject_type: i.source === 'appointment' ? 'appointment' : 'walk_in', subject_id: i.id } }).catch(() => null);
    if (p) desk.mutate({ path: `/v1/desk/payments/${p.id}/collect`, body: { amount_egp: amount } });
  };
  const movable = line.filter((x) => x.status === 'checked_in' && x.kind !== 'rep' && !x.priority);
  const at = movable.findIndex((x) => x.id === i.id);
  const move = (after: QueueItem | undefined) => act.mutate({ path: `${base}/move`, body: { after: after ? { source: after.source, id: after.id } : null } });
  const owes = canPay && i.fee_egp > 0 && !ENDED.has(i.status) && !['CONFIRMED', 'PARTIALLY_REFUNDED', 'AWAITING_VERIFICATION', 'PENDING_RECONCILIATION'].includes(i.payment?.status ?? '');
  return (
    <li data-testid="queue-row" data-status={i.status} data-kind={i.kind} className={cn('rounded-2xl border bg-background p-4', i.priority ? 'border-destructive/50' : i.status === 'in_consultation' ? 'border-success/60' : 'border-border')}>
      <div className="grid grid-cols-[auto_1fr] items-start gap-3 sm:grid-cols-[auto_1fr_auto]">
        <span className="clinical-num flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-base font-extrabold text-primary">{i.queue_number ?? '–'}</span>
        <div className="min-w-0">
          <p className="font-bold text-foreground">{i.name}</p>
          <p className="text-xs text-muted-foreground">{t.kind[i.kind]}{i.company ? ` · ${i.company}` : ''}{i.product ? ` · ${i.product}` : ''}{i.starts_at ? <> · <span className="clinical-num">{fmt.time(i.starts_at)}</span></> : null}{i.fee_egp > 0 ? <> · <span className="clinical-num">{money(i.fee_egp, locale)}</span></> : null}</p>
          {i.eta && i.position ? <p className="mt-1 text-sm font-semibold text-primary">{t.eta} <span className="clinical-num">{fmt.time(i.eta)}</span>{i.wait_minutes ? <span className="text-muted-foreground">{` (${i.wait_minutes} ${t.min})`}</span> : null}</p> : null}
          {i.priority_reason ? <p className="mt-1 text-xs font-semibold text-destructive">{i.priority_reason}</p> : null}
        </div>
        <div className="col-span-2 flex flex-wrap gap-1.5 sm:col-span-1">{i.priority ? <Chip tone="bad"><Siren className="h-3.5 w-3.5" aria-hidden="true" />{t.urgent}</Chip> : null}{i.must_move ? <Chip tone="warn">{t.move}</Chip> : null}{i.payment ? <PayChip status={i.payment.status} /> : null}<Chip tone={TONE[i.status] ?? 'quiet'}>{t.status[i.status]}</Chip></div>
      </div>
      {desk.error ? <ProblemAlert error={desk.error} className="mt-3" /> : null}
      {today && !ENDED.has(i.status) ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {i.status === 'booked' ? <button type="button" data-testid="mark-arrived" className={BTN_PRIMARY} disabled={busy} onClick={() => to('checked_in')}>{t.arrived}</button> : null}
          {i.status === 'checked_in' ? <button type="button" data-testid="go-in" className={BTN_SECONDARY} disabled={busy} onClick={() => to('in_consultation')}>{t.enter}</button> : null}
          {i.status === 'in_consultation' ? <button type="button" data-testid="finish" className={BTN_PRIMARY} disabled={busy} onClick={() => to('completed')}>{t.finish}</button> : null}
          {owes ? <AskButton icon={Banknote} label={t.cash} question={t.cashQ} reason={false} amount={{ label: t.amount, value: i.fee_egp }} disabled={desk.isPending} testId="queue-cash" onSend={({ amount }) => void takeCash(amount)} /> : null}
          {i.kind !== 'rep' && i.status !== 'in_consultation' ? (
            i.priority ? <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={() => act.mutate({ path: `${base}/priority`, body: { urgent: false } })}>{t.notUrgent}</button>
              : <AskButton icon={Siren} label={t.makeUrgent} question={t.urgentQ} disabled={busy} testId="make-urgent" onSend={({ reason }) => act.mutate({ path: `${base}/priority`, body: { urgent: true, reason } })} />
          ) : null}
          {at > 0 ? <button type="button" data-icon-only aria-label={`${t.up} ${i.name}`} className={BTN_SECONDARY} disabled={busy} onClick={() => move(movable[at - 2])}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button> : null}
          {at >= 0 && at < movable.length - 1 ? <button type="button" data-icon-only aria-label={`${t.down} ${i.name}`} className={BTN_SECONDARY} disabled={busy} onClick={() => move(movable[at + 1])}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button> : null}
          {i.status !== 'in_consultation' ? <button type="button" className={BTN_DANGER} disabled={busy} onClick={() => to(i.source === 'entry' && i.status !== 'booked' ? 'cancelled' : 'no_show')}>{i.source === 'entry' ? t.cancel : t.absent}</button> : null}
        </div>
      ) : null}
    </li>
  );
}

/** Today's line. The secretary and the doctor see and move the same one. */
export function QueueBoard({ canPay }: { canPay: boolean }) {
  const t = useText(TEXT);
  const { locale } = useLang();
  const fmt = cairoFormat(locale);
  const now = cairoDate();
  const [date, setDate] = useState(now);
  const [adding, setAdding] = useState<'walk-ins' | 'reps' | null>(null);
  const q = useGet<ClinicQueueResponse>(`/v1/clinic/queue?date=${date}`, { every: 20_000 });
  const act = useSend<ClinicQueueResponse>({ refresh: ['/v1/clinic', '/v1/desk'], onDone: () => setAdding(null) });
  const d = q.data;
  const today = date === now;
  const line = (d?.items ?? []).filter((i) => !ENDED.has(i.status));
  const past = (d?.items ?? []).filter((i) => ENDED.has(i.status));
  return (
    <div className="space-y-5" data-testid="queue-board">
      {d ? (
        <StatGrid>
          <Stat icon={Users} label={t.waiting} value={<span data-testid="waiting">{d.counts.waiting}</span>} />
          <Stat icon={UserPlus} label={`${t.kind.new} / ${t.kind.follow_up} / ${t.kind.rep}`} value={<bdi dir={locale === 'ar' ? 'rtl' : 'ltr'}>{`${d.counts.new} / ${d.counts.follow_up} / ${d.counts.rep}`}</bdi>} tone="quiet" />
          <Stat icon={Clock} label={t.expected} value={d.counts.expected} tone="warn" />
          <Stat icon={Clock} label={t.ends} value={d.ends_at ? fmt.time(d.ends_at) : '—'} tone="good" />
        </StatGrid>
      ) : null}
      <Section icon={ListOrdered} title={t.title} testId="queue" action={<input type="date" aria-label={t.day} value={date} onChange={(e) => setDate(e.target.value || now)} className={cn(FIELD, 'w-40')} />}>
        {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
        {act.error ? <ProblemAlert error={act.error} className="mb-3" /> : null}
        {!d && !q.error ? <SkeletonRows /> : null}
        {d ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2"><Chip tone="info">{t[d.mode]}</Chip>{d.closed ? <Chip tone="bad">{t.closed}{d.closed.reason ? `: ${d.closed.reason}` : ''}</Chip> : null}</div>
            {today ? (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-success/40 bg-success/10 p-4">
                <p className="min-w-0 flex-1 text-sm text-foreground"><span className="block text-xs text-muted-foreground">{t.now}</span><b data-testid="now-serving" className="text-base">{d.now_serving ? `${d.now_serving.queue_number ?? ''} · ${d.now_serving.name}` : t.nobody}</b></p>
                <button type="button" data-testid="call-next" data-guide="next" className={BTN_PRIMARY} disabled={act.isPending || d.counts.waiting === 0} onClick={() => act.mutate({ path: '/v1/clinic/queue/next' })}>{t.next}</button>
              </div>
            ) : null}
            {today ? (
              <div className="flex flex-wrap gap-2" data-guide="add">
                <button type="button" data-testid="add-walk-in" aria-pressed={adding === 'walk-ins'} className={BTN_SECONDARY} onClick={() => setAdding(adding === 'walk-ins' ? null : 'walk-ins')}><UserPlus className="h-4 w-4" aria-hidden="true" />{t.walkIn}</button>
                <button type="button" data-testid="add-rep" aria-pressed={adding === 'reps'} className={BTN_SECONDARY} onClick={() => setAdding(adding === 'reps' ? null : 'reps')}><BriefcaseMedical className="h-4 w-4" aria-hidden="true" />{t.rep}</button>
              </div>
            ) : null}
            {adding ? <AddForm key={adding} kind={adding} today={now} busy={act.isPending} onSend={(body) => act.mutate({ path: `/v1/clinic/queue/${adding}`, body })} /> : null}
            {line.length === 0 ? <EmptyState title={t.empty} /> : null}
            <ul className="space-y-3" data-guide="list">{line.map((i) => <QueueRow key={`${i.source}-${i.id}`} i={i} line={line} today={today} canPay={canPay} act={act} />)}</ul>
            {past.length ? <details><summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-muted-foreground">{t.past} ({past.length})</summary><ul className="space-y-3">{past.map((i) => <QueueRow key={`${i.source}-${i.id}`} i={i} line={line} today={false} canPay={false} act={act} />)}</ul></details> : null}
          </div>
        ) : null}
      </Section>
    </div>
  );
}
