'use client';

import type { Shift, ShiftsResponseSchema, StaffMember } from '@smarthealth/contracts';
import { CalendarPlus, Timer } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { z } from 'zod';
import { Chip, Field, Row } from '@/components/care/ui';
import { BTN_PRIMARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { useGet, useSend } from '@/lib/api/hooks';
import { useRights } from '@/lib/auth/current-role';
import { cairoDate, cairoFormat } from '@/lib/cairo';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  {
    mine: 'الشيفت بتاعي', start: 'ابدأ الشيفت', which: 'الشيفت', names: { morning: 'الصبح', evening: 'المسا', night: 'الليل' }, opening: 'الكاش في الدرج دلوقتي', handover: 'من الشيفت اللي قبلك', waiting: 'تحويلات مستنية مراجعة', see: 'راجعها', since: 'بدأ', open0: 'أول المدة', cashIn: 'كاش دخل', insta: 'إنستاباي', expected: 'المفروض في الدرج', counted: 'الكاش اللي عدّيته', notes: 'ملاحظات للشيفت اللي بعدك', close: 'سلّم الشيفت واقفل', diff: 'الفرق', exact: 'مظبوط',
    plan: 'وزّع الشيفتات', who: 'مين', day: 'اليوم', assign: 'ضيف للجدول', list: 'الشيفتات', none: 'مفيش شيفتات مسجلة', status: { planned: 'في الجدول', open: 'شغال دلوقتي', closed: 'اتقفل' }, me: 'أنا',
  },
  {
    mine: 'My shift', start: 'Start the shift', which: 'Shift', names: { morning: 'Morning', evening: 'Evening', night: 'Night' }, opening: 'Cash in the drawer now', handover: 'From the shift before you', waiting: 'transfers are waiting for a check', see: 'Check them', since: 'Started', open0: 'At the start', cashIn: 'Cash in', insta: 'InstaPay', expected: 'Should be in the drawer', counted: 'Cash you counted', notes: 'Notes for the next shift', close: 'Hand over and close', diff: 'Difference', exact: 'Correct',
    plan: 'Plan the shifts', who: 'Who', day: 'Day', assign: 'Add to the plan', list: 'Shifts', none: 'No shifts yet', status: { planned: 'Planned', open: 'Working now', closed: 'Closed' }, me: 'Me',
  },
);
const NAMES = ['morning', 'evening', 'night'] as const;

export function CashLines({ s }: { s: Shift }) {
  const t = useText(TEXT);
  const { locale } = useLang();
  return (
    <div>
      <Row label={t.open0}>{money(s.opening_cash_egp, locale)}</Row><Row label={t.cashIn}>{money(s.cash_in_egp, locale)}</Row><Row label={t.insta}>{money(s.instapay_in_egp, locale)}</Row><Row strong label={t.expected}>{money(s.expected_cash_egp, locale)}</Row>
      {s.counted_cash_egp !== null ? <Row label={t.counted}>{money(s.counted_cash_egp, locale)}</Row> : null}
      {s.difference_egp !== null ? <Row label={t.diff}>{s.difference_egp === 0 ? <span className="text-success">{t.exact}</span> : <span className="text-destructive">{money(s.difference_egp, locale)}</span>}</Row> : null}
    </div>
  );
}

export function Shifts() {
  const t = useText(TEXT);
  const { locale, prefix } = useLang();
  const fmt = cairoFormat(locale);
  const boss = useRights().includes('pharmacy:manage');
  const q = useGet<z.infer<typeof ShiftsResponseSchema>>('/v1/pharmacy/shifts', { every: 60_000 });
  const team = useGet<{ data: StaffMember[] }>(boss ? '/v1/pharmacy/team' : null);
  const act = useSend({ refresh: ['/v1/pharmacy'] });
  const plan = useSend({ refresh: ['/v1/pharmacy/shifts'] });
  const hour = new Date().getHours();
  const [name, setName] = useState<Shift['name']>(hour < 15 ? 'morning' : hour < 23 ? 'evening' : 'night');
  const [cash, setCash] = useState('');
  const [notes, setNotes] = useState('');
  const [p, setP] = useState({ staff_id: '', date: cairoDate(), name: 'morning' as Shift['name'] });
  const now = q.data?.current;
  const shift = (value: Shift['name'], onChange: (v: Shift['name']) => void) => <Field label={t.which}><select value={value} onChange={(e) => onChange(e.target.value as Shift['name'])} className={FIELD}>{NAMES.map((n) => <option key={n} value={n}>{t.names[n]}</option>)}</select></Field>;
  const drawer = (label: string) => <Field label={label}><input required type="number" inputMode="decimal" min={0} step="0.01" data-testid="drawer" value={cash} onChange={(e) => setCash(e.target.value)} className={`${FIELD} clinical-num`} /></Field>;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Section icon={Timer} title={t.mine} testId="my-shift">
        {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
        {q.isLoading ? <SkeletonRows rows={2} /> : null}
        {q.data ? (
          <div className="space-y-4">
            {q.data.handover_note ? <p data-testid="handover" className="rounded-xl border border-warning/40 bg-warning-surface p-3 text-sm text-foreground"><b className="block text-xs text-warning">{t.handover}</b>{q.data.handover_note}</p> : null}
            {q.data.waiting_payments ? <p className="text-sm font-semibold text-foreground"><span className="clinical-num">{q.data.waiting_payments}</span> {t.waiting}. <Link href={`${prefix}/pharmacy/payments` as never} className="text-primary underline">{t.see}</Link></p> : null}
            {act.error ? <ProblemAlert error={act.error} /> : null}
            {now ? (
              <form className="space-y-4" data-testid="clock-out-form" onSubmit={(e) => { e.preventDefault(); act.mutate({ path: '/v1/pharmacy/shifts/clock-out', body: { counted_cash_egp: Number(cash), notes: notes.trim() } }, { onSuccess: () => { setCash(''); setNotes(''); } }); }}>
                <p className="flex items-center gap-2"><Chip tone="good">{t.names[now.name]}</Chip><span className="text-xs text-muted-foreground">{t.since} <span className="clinical-num">{now.started_at ? fmt.time(now.started_at) : ''}</span></span></p>
                <CashLines s={now} />
                {drawer(t.counted)}
                <Field label={t.notes}><textarea rows={3} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} className={FIELD} /></Field>
                <button type="submit" data-testid="clock-out" data-guide="clock" className={BTN_PRIMARY} disabled={act.isPending || cash === ''}>{t.close}</button>
              </form>
            ) : (
              <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); act.mutate({ path: '/v1/pharmacy/shifts/clock-in', body: { name, opening_cash_egp: Number(cash) } }, { onSuccess: () => setCash('') }); }}>
                {shift(name, setName)}{drawer(t.opening)}
                <button type="submit" data-testid="clock-in" data-guide="clock" className={BTN_PRIMARY} disabled={act.isPending || cash === ''}>{t.start}</button>
              </form>
            )}
          </div>
        ) : null}
      </Section>
      {boss ? (
        <Section icon={CalendarPlus} title={t.plan} testId="plan-shift">
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); plan.mutate({ path: '/v1/pharmacy/shifts', body: p }); }}>
            <Field label={t.who}><select required data-testid="plan-who" value={p.staff_id} onChange={(e) => setP({ ...p, staff_id: e.target.value })} className={FIELD}><option value="">—</option>{team.data?.data.filter((m) => m.active).map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select></Field>
            <div className="grid grid-cols-2 gap-3"><Field label={t.day}><input required type="date" min={cairoDate()} value={p.date} onChange={(e) => setP({ ...p, date: e.target.value })} className={FIELD} /></Field>{shift(p.name, (v) => setP({ ...p, name: v }))}</div>
            {plan.error ? <ProblemAlert error={plan.error} /> : null}
            <button type="submit" data-testid="plan-save" className={BTN_PRIMARY} disabled={plan.isPending}>{t.assign}</button>
          </form>
        </Section>
      ) : null}
      <Section icon={Timer} title={t.list} testId="shifts" className="lg:col-span-2">
        {q.data?.data.length === 0 ? <Muted>{t.none}</Muted> : null}
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-guide="list">
          {q.data?.data.map((s) => (
            <li key={s.id} data-testid="shift-row" className="rounded-2xl border border-border bg-background p-4">
              <p className="mb-2 flex flex-wrap items-center gap-2 text-sm"><b className="min-w-0 flex-1 text-foreground">{s.staff.name}<span className="block text-xs font-normal text-muted-foreground">{fmt.dayOf(s.date)} · {t.names[s.name]}</span></b><Chip tone={s.status === 'open' ? 'good' : s.status === 'planned' ? 'info' : 'quiet'}>{t.status[s.status]}</Chip></p>
              {s.status !== 'planned' ? <CashLines s={s} /> : null}
              {s.notes ? <p className="mt-2 text-xs text-muted-foreground">{s.notes}</p> : null}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
