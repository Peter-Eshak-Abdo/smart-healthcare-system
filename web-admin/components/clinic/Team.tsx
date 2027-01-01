'use client';

import type { StaffMember, StaffPermission } from '@smarthealth/contracts';
import { UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { Chip, Field, Toggle } from '@/components/care/ui';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { useGet, useSend } from '@/lib/api/hooks';
import { cairoFormat } from '@/lib/cairo';
import { defineText, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  {
    clinic: 'فريق العيادة والسكرتارية', pharmacy: 'فريق الصيدلية', add: 'ضيف حد للفريق', name: 'الاسم بالكامل', email: 'الإيميل', phone: 'الموبايل (اختياري)', password: 'كلمة سر مؤقتة', passwordHint: '٨ حروف على الأقل. اديهالهم، وهما يغيّروها من الإعدادات.', license: 'رقم ترخيص الصيدلي', licenseHint: 'لازم لأي حد بيصرف دوا. إنت مسؤول إنه صيدلي مرخّص.', can: 'يقدر يعمل إيه؟', save: 'اعمل الحساب', none: 'لسه محدش في الفريق',
    active: 'شغال', off: 'موقوف', stop: 'وقّف الحساب', start: 'شغّل الحساب', since: 'من', never: 'السكرتارية مش بتشوف الملف الطبي ولا الروشتات خالص، مهما كانت الصلاحيات.',
    rights: { queue: 'الدور والمواعيد', leave: 'الإجازات', payments: 'الحسابات والكاش', orders: 'طلبات التوصيل', inventory: 'المخزون', cash: 'الكاش والتحويلات', dispense: 'مراجعة الروشتات وصرفها' } satisfies Record<StaffPermission, string>,
  },
  {
    clinic: 'Clinic team and secretaries', pharmacy: 'Pharmacy team', add: 'Add someone', name: 'Full name', email: 'Email', phone: 'Mobile (optional)', password: 'Temporary password', passwordHint: 'At least 8 characters. Hand it over; they change it in the settings.', license: 'Pharmacist licence number', licenseHint: 'Needed for everybody who dispenses. You confirm that this person is a licensed pharmacist.', can: 'What may they do?', save: 'Create the account', none: 'Nobody in the team yet',
    active: 'Active', off: 'Stopped', stop: 'Stop the account', start: 'Start the account', since: 'since', never: 'Secretaries never see medical records or prescriptions, whatever rights they have.',
    rights: { queue: 'Queue and appointments', leave: 'Days off', payments: 'Payments and cash', orders: 'Delivery orders', inventory: 'Stock', cash: 'Cash and transfers', dispense: 'Check and dispense prescriptions' },
  },
);
const RIGHTS = { clinic: ['queue', 'leave', 'payments'], pharmacy: ['orders', 'inventory', 'cash', 'dispense'] } as const satisfies Record<string, readonly StaffPermission[]>;

/** Accounts of the people who work for a doctor or a pharmacy. */
export function Team({ of }: { of: 'clinic' | 'pharmacy' }) {
  const t = useText(TEXT);
  const { locale } = useLang();
  const fmt = cairoFormat(locale);
  const path = `/v1/${of}/team`;
  const all: readonly StaffPermission[] = RIGHTS[of];
  const empty = { full_name: '', email: '', phone: '', password: '', license_number: '', permissions: all.filter((p) => p !== 'dispense') as StaffPermission[] };
  const [f, setF] = useState(empty);
  const q = useGet<{ data: StaffMember[] }>(path);
  const add = useSend({ refresh: [`/v1/${of}`], onDone: () => setF(empty) });
  const change = useSend({ refresh: [`/v1/${of}`] });
  const flip = (list: StaffPermission[], p: StaffPermission) => (list.includes(p) ? list.filter((x) => x !== p) : [...list, p]);
  const licensed = f.permissions.includes('dispense');
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[2fr_3fr]">
      <Section icon={UserPlus} title={t.add} testId="add-staff">
        <form className="space-y-4" data-guide="form" onSubmit={(e) => { e.preventDefault(); add.mutate({ path, body: { full_name: f.full_name.trim(), email: f.email.trim(), password: f.password, permissions: f.permissions, ...(f.phone.trim() ? { phone: f.phone.trim() } : {}), ...(licensed ? { license_number: f.license_number.trim() } : {}) } }); }}>
          <Field label={t.name}><input required data-testid="staff-name" minLength={3} maxLength={120} autoComplete="off" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} className={FIELD} /></Field>
          <Field label={t.email}><input required type="email" data-testid="staff-email" dir="ltr" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={FIELD} /></Field>
          <Field label={t.phone}><input type="tel" dir="ltr" pattern="(?:\+?20|0)1[0125][0-9]{8}" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className={`${FIELD} clinical-num`} /></Field>
          <Field label={t.password} hint={t.passwordHint}><input required type="password" data-testid="staff-password" dir="ltr" minLength={8} maxLength={128} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} className={FIELD} /></Field>
          <fieldset><legend className="text-sm font-semibold text-foreground">{t.can}</legend>{all.map((p) => <Toggle key={p} testId={`right-${p}`} checked={f.permissions.includes(p)} onChange={() => setF({ ...f, permissions: flip(f.permissions, p) })} label={t.rights[p]} />)}</fieldset>
          {licensed ? <Field label={t.license} hint={t.licenseHint}><input required data-testid="staff-license" minLength={3} maxLength={64} dir="ltr" value={f.license_number} onChange={(e) => setF({ ...f, license_number: e.target.value })} className={FIELD} /></Field> : null}
          {of === 'clinic' ? <p className="text-xs text-muted-foreground">{t.never}</p> : null}
          {add.error ? <ProblemAlert error={add.error} /> : null}
          <button type="submit" data-testid="staff-save" className={BTN_PRIMARY} disabled={add.isPending || f.permissions.length === 0}>{t.save}</button>
        </form>
      </Section>
      <Section icon={Users} title={t[of]} testId="team">
        {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
        {change.error ? <ProblemAlert error={change.error} className="mb-3" /> : null}
        {q.isLoading ? <SkeletonRows rows={2} /> : null}
        {q.data?.data.length === 0 ? <Muted>{t.none}</Muted> : null}
        <ul className="space-y-3" data-guide="list">
          {q.data?.data.map((m) => (
            <li key={m.id} data-testid="staff-row" data-active={m.active} className="space-y-3 rounded-2xl border border-border bg-background p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 font-bold text-foreground">{m.full_name}<span className="block break-all text-xs font-normal text-muted-foreground"><bdi>{m.email}</bdi> · {t.since} {fmt.dayOf(m.created_at.slice(0, 10))}{m.license_number ? <> · <bdi className="clinical-num">{m.license_number}</bdi></> : null}</span></p>
                <Chip tone={m.active ? 'good' : 'bad'}>{m.active ? t.active : t.off}</Chip>
              </div>
              <div className="flex flex-wrap gap-2">
                {all.filter((p) => p !== 'dispense' || m.license_number).map((p) => {
                  const on = m.permissions.includes(p);
                  return <button key={p} type="button" aria-pressed={on} disabled={change.isPending || (on && m.permissions.length === 1)} onClick={() => change.mutate({ path: `${path}/${m.id}`, method: 'PATCH', body: { permissions: flip(m.permissions, p) } })} className={`inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-semibold ${on ? 'border-primary bg-primary/12 text-primary' : 'border-border text-muted-foreground line-through'}`}>{t.rights[p]}</button>;
                })}
                <button type="button" data-testid="staff-toggle" className={m.active ? BTN_DANGER : BTN_SECONDARY} disabled={change.isPending} onClick={() => change.mutate({ path: `${path}/${m.id}`, method: 'PATCH', body: { active: !m.active } })}>{m.active ? t.stop : t.start}</button>
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
