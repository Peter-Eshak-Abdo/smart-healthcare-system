'use client';

import type { ClinicSettings, ClinicSettingsResponseSchema } from '@smarthealth/contracts';
import { Settings2 } from 'lucide-react';
import { useState } from 'react';
import type { z } from 'zod';
import { Field, Toggle } from '@/components/care/ui';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { AddressFields, EMPTY_ADDRESS } from '@/components/map/AddressFields';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { localPhone } from '@/components/profile/ProfilePage';
import { useGet, useSend } from '@/lib/api/hooks';
import { defineText, useText } from '@/lib/i18n/text';

type Answer = z.infer<typeof ClinicSettingsResponseSchema>;
const TEXT = defineText(
  {
    queue: 'نظام الدور', fcfs: 'بالدور (أسبقية الحضور)', time_slot: 'بالمواعيد', times: 'مدة كل زيارة بالدقايق', new: 'الكشف', follow_up: 'الاستشارة', rep: 'المندوب', repEvery: 'مندوب واحد بعد كل كام مريض؟', money: 'الأسعار والدفع', fee: 'سعر الكشف بتحدده في صفحة المواعيد.', followFee: 'سعر الاستشارة (ج.م)', followDays: 'الاستشارة صالحة لكام يوم بعد الكشف؟ (3 إلى 30)', followLimit: 'كام استشارة لكل كشف؟ (0 يعني من غير استشارات)',
    ipa: 'عنوان إنستاباي بتاع العيادة', ipaHint: 'المرضى بيحوّلوا عليه. من غيره الدفع بإنستاباي مش هيظهر لهم.', ipaLink: 'لينك الدفع من تطبيق إنستاباي (اختياري)', ipaLinkHint: 'من التطبيق: شارك اللينك بتاعك. بيبدأ بـ https://ipn.eg/', ipaPhone: 'موبايل إنستاباي (اختياري)', prepay: 'لازم يدفع مقدم', prepayHint: 'لو اختار إنستاباي ومدفعش في الوقت، الميعاد بيرجع يتفتح لغيره.', place: 'العيادة', name: 'اسم العيادة', addAddress: 'ضيف مكان العيادة على الخريطة', clear: 'شيل العنوان', save: 'احفظ', saved: 'اتحفظ',
  },
  {
    queue: 'How the queue works', fcfs: 'First come, first served', time_slot: 'By appointment time', times: 'Minutes for each visit', new: 'New visit', follow_up: 'Follow-up', rep: 'Representative', repEvery: 'One representative after how many patients?', money: 'Prices and payment', fee: 'You set the price of a new visit on the hours page.', followFee: 'Price of a follow-up (EGP)', followDays: 'For how many days after a visit is a follow-up possible? (3 to 30)', followLimit: 'Follow-ups for each visit (0 for none)',
    ipa: 'InstaPay address of the clinic', ipaHint: 'Patients send money here. Without it they are not offered InstaPay.', ipaLink: 'Payment link from the InstaPay app (optional)', ipaLinkHint: 'In the app, share your link. It begins with https://ipn.eg/', ipaPhone: 'InstaPay mobile (optional)', prepay: 'Payment in advance', prepayHint: 'Someone who chooses InstaPay and does not pay in time loses the appointment.', place: 'The clinic', name: 'Name of the clinic', addAddress: 'Put the clinic on the map', clear: 'Remove the address', save: 'Save', saved: 'Saved',
  },
);

function Form({ data }: { data: Answer }) {
  const t = useText(TEXT);
  const [f, setF] = useState<ClinicSettings>({ ...data.settings, instapay_phone: localPhone(data.settings.instapay_phone) });
  const save = useSend<Answer>({ refresh: ['/v1/clinic'] });
  const set = (patch: Partial<ClinicSettings>) => setF({ ...f, ...patch });
  const num = (label: string, value: number, onChange: (n: number) => void, min: number, max: number, testId?: string) => (
    <Field label={label}><input type="number" inputMode="numeric" required data-testid={testId} min={min} max={max} value={Number.isNaN(value) ? '' : value} onChange={(e) => onChange(e.target.valueAsNumber)} className={`${FIELD} clinical-num`} /></Field>
  );
  return (
    <form
      className="grid items-start gap-5 lg:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ path: '/v1/clinic/settings', method: 'PUT', body: { ...f, instapay_ipa: f.instapay_ipa?.trim() || null, instapay_phone: f.instapay_phone?.trim() || null, instapay_link: f.instapay_link?.trim() || null, clinic_name: f.clinic_name?.trim() || null } });
      }}
    >
      <Section icon={Settings2} title={t.queue}>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2" data-guide="mode">{(['fcfs', 'time_slot'] as const).map((m) => <button key={m} type="button" data-testid={`mode-${m}`} aria-pressed={f.queue_mode === m} className={`${f.queue_mode === m ? BTN_PRIMARY : BTN_SECONDARY} flex-1`} onClick={() => set({ queue_mode: m })}>{t[m]}</button>)}</div>
          <p className="text-sm font-semibold text-foreground">{t.times}</p>
          <div className="grid grid-cols-3 gap-3">
            {num(t.new, f.minutes.new, (n) => set({ minutes: { ...f.minutes, new: n } }), 5, 90)}
            {num(t.follow_up, f.minutes.follow_up, (n) => set({ minutes: { ...f.minutes, follow_up: n } }), 5, 60)}
            {num(t.rep, f.minutes.rep, (n) => set({ minutes: { ...f.minutes, rep: n } }), 2, 30)}
          </div>
          {num(t.repEvery, f.rep_every, (n) => set({ rep_every: n }), 1, 20, 'rep-every')}
        </div>
      </Section>
      <Section icon={Settings2} title={t.money}>
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">{t.fee}</p>
          <div className="grid items-end gap-3 sm:grid-cols-3">{num(t.followFee, f.follow_up_fee_egp, (n) => set({ follow_up_fee_egp: n }), 0, 10000, 'follow-fee')}{num(t.followDays, f.follow_up_days, (n) => set({ follow_up_days: n }), 3, 30, 'follow-days')}{num(t.followLimit, f.follow_up_limit, (n) => set({ follow_up_limit: n }), 0, 5, 'follow-limit')}</div>
          <Field label={t.ipa} hint={t.ipaHint}><input dir="ltr" data-testid="clinic-ipa" maxLength={80} placeholder="name@instapay" value={f.instapay_ipa ?? ''} onChange={(e) => set({ instapay_ipa: e.target.value })} className={FIELD} /></Field>
          <Field label={t.ipaPhone}><input type="tel" dir="ltr" pattern="(?:\+?20|0)1[0125][0-9]{8}" value={f.instapay_phone ?? ''} onChange={(e) => set({ instapay_phone: e.target.value })} className={`${FIELD} clinical-num`} /></Field>
          <Field label={t.ipaLink} hint={t.ipaLinkHint}><input type="url" dir="ltr" data-testid="ipa-link" maxLength={200} pattern="https://ipn\.eg/[A-Za-z0-9\/._~%\-]+" placeholder="https://ipn.eg/…" value={f.instapay_link ?? ''} onChange={(e) => set({ instapay_link: e.target.value })} className={FIELD} /></Field>
          <Toggle checked={f.prepay_required} onChange={(prepay_required) => set({ prepay_required })} label={t.prepay} hint={t.prepayHint} />
        </div>
      </Section>
      <Section icon={Settings2} title={t.place} className="lg:col-span-2">
        <div className="space-y-4">
          <Field label={t.name}><input maxLength={120} value={f.clinic_name ?? ''} onChange={(e) => set({ clinic_name: e.target.value })} className={FIELD} /></Field>
          {f.clinic_address ? <><AddressFields value={f.clinic_address} onChange={(clinic_address) => set({ clinic_address })} /><button type="button" className={BTN_DANGER} onClick={() => set({ clinic_address: null })}>{t.clear}</button></> : <button type="button" className={BTN_SECONDARY} onClick={() => set({ clinic_address: EMPTY_ADDRESS })}>{t.addAddress}</button>}
        </div>
      </Section>
      <div className="space-y-3 lg:col-span-2">
        {save.error ? <ProblemAlert error={save.error} /> : null}
        <div className="flex items-center gap-3"><button type="submit" data-testid="save-clinic" data-guide="save" className={BTN_PRIMARY} disabled={save.isPending}>{t.save}</button><p role="status" className="text-sm font-semibold text-success">{save.isSuccess ? t.saved : null}</p></div>
      </div>
    </form>
  );
}

export function ClinicSettingsPage() {
  const q = useGet<Answer>('/v1/clinic/settings');
  if (q.error && !q.data) return <ProblemAlert error={q.error} onRetry={() => void q.refetch()} />;
  return q.data ? <Form data={q.data} /> : <SkeletonRows shape="form" />;
}
