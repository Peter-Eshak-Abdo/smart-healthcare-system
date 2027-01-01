'use client';

import type { LeavesResponseSchema } from '@smarthealth/contracts';
import { BellRing, CalendarOff, Undo2 } from 'lucide-react';
import { useState } from 'react';
import type { z } from 'zod';
import { AskButton, Chip, Field } from '@/components/care/ui';
import { BTN_PRIMARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { useGet, useSend } from '@/lib/api/hooks';
import { addDays, cairoDate, cairoFormat } from '@/lib/cairo';
import { defineText, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  {
    add: 'سجّل إجازة', list: 'الإجازات الجاية', from: 'من يوم', to: 'لحد يوم', part: 'المدة', parts: { full: 'اليوم كله', morning: 'الفترة الصباحية', evening: 'الفترة المسائية', emergency: 'ظرف طارئ، من دلوقتي' }, reason: 'السبب (اختياري، المرضى مش هيشوفوه)', save: 'اقفل الحجز في الأيام دي',
    none: 'مفيش إجازات جاية', affected: 'مريض حاجز في الوقت ده', allOk: 'مفيش حد حاجز', notify: 'ابعتلهم ينقلوا الميعاد', notifyQ: 'هيوصلهم إشعار يختاروا ميعاد تاني أو يلغوا ويرجعلهم المبلغ كامل.', refund: 'الغي ورجّع الفلوس', refundQ: 'كل الحجوزات دي هتتلغي والمبالغ المدفوعة ترجع كاملة.',
    remove: 'الغي الإجازة', removeQ: 'الحجز هيرجع يفتح في الأيام دي.', done: 'اتبعت لـ', refunds: 'استرجاع اتفتح', by: { doctor: 'الدكتور', secretary: 'السكرتارية' } as Record<string, string>,
  },
  {
    add: 'Add days off', list: 'Coming days off', from: 'From', to: 'To', part: 'How long', parts: { full: 'The whole day', morning: 'Morning', evening: 'Evening', emergency: 'Emergency, from now on' }, reason: 'Reason (optional, patients do not see it)', save: 'Close booking on these days',
    none: 'No days off planned', affected: 'patients booked at that time', allOk: 'Nobody is booked', notify: 'Ask them to move', notifyQ: 'They get a message to choose another time, or cancel and get all their money back.', refund: 'Cancel and refund', refundQ: 'All these bookings are cancelled and what was paid goes back in full.',
    remove: 'Undo', removeQ: 'Booking opens again on these days.', done: 'Sent to', refunds: 'refunds opened', by: { doctor: 'the doctor', secretary: 'the secretary' } as Record<string, string>,
  },
);
type Part = 'full' | 'morning' | 'evening' | 'emergency';

export function Leaves() {
  const t = useText(TEXT);
  const { locale } = useLang();
  const fmt = cairoFormat(locale);
  const today = cairoDate();
  const last = addDays(today, 365);
  const [f, setF] = useState({ date_from: today, date_to: today, part: 'full' as Part, reason: '' });
  const q = useGet<z.infer<typeof LeavesResponseSchema>>('/v1/clinic/leaves');
  const refresh = ['/v1/clinic', '/v1/desk'];
  const add = useSend({ refresh, onDone: () => setF({ date_from: today, date_to: today, part: 'full', reason: '' }) });
  const act = useSend<{ handled: number; refunds_opened: number } | undefined>({ refresh });
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Section icon={CalendarOff} title={t.add} testId="add-leave">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); add.mutate({ path: '/v1/clinic/leaves', body: { ...f, date_to: f.part === 'emergency' ? f.date_from : f.date_to, ...(f.reason.trim() ? { reason: f.reason.trim() } : { reason: undefined }) } }); }}>
          <Field label={t.part}><select data-testid="leave-part" value={f.part} onChange={(e) => setF({ ...f, part: e.target.value as Part, ...(e.target.value === 'emergency' ? { date_from: today, date_to: today } : {}) })} className={FIELD}>{(Object.keys(t.parts) as Part[]).map((p) => <option key={p} value={p}>{t.parts[p]}</option>)}</select></Field>
          {f.part !== 'emergency' ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label={t.from}><input type="date" data-testid="leave-from" required min={today} max={last} value={f.date_from} onChange={(e) => setF({ ...f, date_from: e.target.value, date_to: e.target.value > f.date_to ? e.target.value : f.date_to })} className={FIELD} /></Field>
              <Field label={t.to}><input type="date" data-testid="leave-to" required min={f.date_from} max={last} value={f.date_to} onChange={(e) => setF({ ...f, date_to: e.target.value })} className={FIELD} /></Field>
            </div>
          ) : null}
          <Field label={t.reason}><input maxLength={200} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className={FIELD} /></Field>
          {add.error ? <ProblemAlert error={add.error} /> : null}
          <button type="submit" data-testid="save-leave" className={BTN_PRIMARY} disabled={add.isPending}>{t.save}</button>
        </form>
      </Section>
      <Section icon={CalendarOff} title={t.list} testId="leaves">
        {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
        {act.error ? <ProblemAlert error={act.error} className="mb-3" /> : null}
        {act.data ? <p role="status" className="mb-3 text-sm font-semibold text-success">{t.done} <span className="clinical-num">{act.data.handled}</span>{act.data.refunds_opened ? <> · <span className="clinical-num">{act.data.refunds_opened}</span> {t.refunds}</> : null}</p> : null}
        {q.isLoading ? <SkeletonRows rows={2} /> : null}
        {q.data?.data.length === 0 ? <Muted>{t.none}</Muted> : null}
        <ul className="space-y-3" data-guide="list">
          {q.data?.data.map((l) => (
            <li key={l.id} data-testid="leave-row" className="space-y-3 rounded-2xl border border-border bg-background p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 font-bold text-foreground">{fmt.dayOf(l.date_from)}{l.date_to !== l.date_from ? ` ← ${fmt.dayOf(l.date_to)}` : ''}<span className="block text-xs font-normal text-muted-foreground">{t.parts[l.part]}{l.reason ? ` · ${l.reason}` : ''} · {t.by[l.created_by_role] ?? ''}</span></p>
                <Chip tone={l.affected ? 'warn' : 'good'} testId="affected">{l.affected ? <><span className="clinical-num">{l.affected}</span> {t.affected}</> : t.allOk}</Chip>
              </div>
              <div className="flex flex-wrap gap-2">
                {l.affected ? (
                  <>
                    <AskButton icon={BellRing} label={t.notify} question={t.notifyQ} reason={false} disabled={act.isPending} testId="leave-notify" onSend={() => act.mutate({ path: `/v1/clinic/leaves/${l.id}/resolve`, body: { action: 'reschedule' } })} />
                    <AskButton danger icon={Undo2} label={t.refund} question={t.refundQ} reason={false} disabled={act.isPending} testId="leave-refund" onSend={() => act.mutate({ path: `/v1/clinic/leaves/${l.id}/resolve`, body: { action: 'refund' } })} />
                  </>
                ) : null}
                <AskButton label={t.remove} question={t.removeQ} reason={false} disabled={act.isPending} testId="leave-remove" onSend={() => act.mutate({ path: `/v1/clinic/leaves/${l.id}`, method: 'DELETE' })} />
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
