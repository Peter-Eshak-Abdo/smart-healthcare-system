'use client';

import type { MeResponse, PostalAddress, ProfileInput, ProfileResponse } from '@smarthealth/contracts';
import { Camera, IdCard, MapPin, Phone, Stethoscope, Trash2, Users, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Chip, Field, Meter } from '@/components/care/ui';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { AddressFields, EMPTY_ADDRESS } from '@/components/map/AddressFields';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { useGet, useSend } from '@/lib/api/hooks';
import { defineText, useLang, useText } from '@/lib/i18n/text';
import { smallDataUrl } from '@/lib/vision/data-url';
import { Avatar } from './Avatar';
import { SignIns } from './SignIns';

const TEXT = defineText(
  {
    complete: 'ملفك مكتمل بنسبة', photo: 'الصورة', change: 'غيّر الصورة', remove: 'امسح الصورة', photoHint: 'الصورة بتتصغّر على جهازك قبل ما تتبعت.', badPhoto: 'الملف ده مش صورة. جرّب JPEG أو PNG.',
    identity: 'الاسم والهوية', ar: 'الاسم بالكامل بالعربي', en: 'الاسم بالكامل بالإنجليزي', nid: 'الرقم القومي', nidSaved: 'محفوظ. مش بنعرض غير آخر ٤ أرقام.', nidHint: '١٤ رقم. بيتحفظ مشفّر.', nidBad: 'الرقم القومي ١٤ رقم',
    phones: 'التليفونات', phone: 'الموبايل الأساسي', second: 'موبايل تاني (اختياري)', phoneHint: '010 أو 011 أو 012 أو 015',
    backup: 'حد نكلمه لو معرفناش نوصلك', backupOn: 'ضيف شخص للطوارئ', backupName: 'اسمه', relation: 'صلته بيك', backupPhone: 'موبايله', clear: 'امسح',
    address: 'العنوان', addAddress: 'ضيف عنواني', money: 'حساب استرجاع الفلوس', ipa: 'عنوان إنستاباي بتاعك', ipaHint: 'لو في مبلغ راجعلك بيتبعت هنا. مثال: name@instapay',
    save: 'احفظ', saved: 'اتحفظ', work: 'بيانات الشغل', license: 'رقم الترخيص', specialty: 'التخصص', place: 'مكان الشغل', clinic: 'العيادة: الاسم والمكان والأسعار وإنستاباي', hours: 'المواعيد وأيام الإجازة', pharmacy: 'الصيدلية: المكان والتوصيل وإنستاباي', rights: 'صلاحياتك',
  },
  {
    complete: 'Your profile is complete by', photo: 'Picture', change: 'Change picture', remove: 'Remove picture', photoHint: 'The picture is made smaller on your device before it is sent.', badPhoto: 'This file is not a picture. Try a JPEG or PNG.',
    identity: 'Name and identity', ar: 'Full name in Arabic', en: 'Full name in English', nid: 'National ID', nidSaved: 'Saved. Only the last 4 digits are ever shown.', nidHint: '14 digits. Stored encrypted.', nidBad: 'The National ID has 14 digits',
    phones: 'Phones', phone: 'Main mobile', second: 'Second mobile (optional)', phoneHint: '010, 011, 012 or 015',
    backup: 'Who to call when you cannot be reached', backupOn: 'Add an emergency person', backupName: 'Name', relation: 'Relationship', backupPhone: 'Mobile', clear: 'Remove',
    address: 'Address', addAddress: 'Add my address', money: 'Where refunds go', ipa: 'Your InstaPay address', ipaHint: 'Money that comes back to you is sent here. Example: name@instapay',
    save: 'Save', saved: 'Saved', work: 'Work details', license: 'Licence number', specialty: 'Specialty', place: 'Workplace', clinic: 'Clinic: name, place, prices and InstaPay', hours: 'Working hours and days off', pharmacy: 'Pharmacy: place, delivery and InstaPay', rights: 'What you may do',
  },
);
const RELATIONS = ['spouse', 'mother', 'father', 'parent', 'sibling', 'child', 'relative', 'friend', 'guardian', 'other'] as const;
export const localPhone = (p: string | null | undefined): string => (p ? p.replace(/^\+20/, '0') : '');

function Photo({ profile }: { profile: ProfileResponse }) {
  const t = useText(TEXT);
  const file = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const saved = useGet<{ image: string | null }>(profile.has_photo ? `/v1/me/photo?v=${profile.photo_version ?? ''}` : null);
  const send = useSend({ refresh: ['/v1/me/profile', '/v1/me/photo'] });
  const choose = async (picked: File) => {
    setBad(false);
    try {
      const image = await smallDataUrl(picked, 320, 0.8);
      setPreview(image);
      send.mutate({ path: '/v1/me/photo', method: 'PUT', body: { image } }, { onError: () => setPreview(null) });
    } catch {
      setBad(true);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-4" data-guide="photo">
      <Avatar name={profile.full_name} photo={preview ?? (profile.has_photo ? saved.data?.image : null)} />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={BTN_SECONDARY} disabled={send.isPending} onClick={() => file.current?.click()}><Camera className="h-4 w-4" aria-hidden="true" />{t.change}</button>
          {profile.has_photo || preview ? (
            <button type="button" className={BTN_DANGER} disabled={send.isPending} onClick={() => { setPreview(null); send.mutate({ path: '/v1/me/photo', method: 'DELETE' }); }}><Trash2 className="h-4 w-4" aria-hidden="true" />{t.remove}</button>
          ) : null}
        </div>
        <input ref={file} type="file" data-testid="photo-file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={t.photo} tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void choose(f); }} />
        <p className="text-xs text-muted-foreground">{t.photoHint}</p>
        {bad ? <p role="alert" className="text-sm font-semibold text-destructive">{t.badPhoto}</p> : null}
        {send.error ? <ProblemAlert error={send.error} /> : null}
      </div>
    </div>
  );
}

function Work() {
  const t = useText(TEXT);
  const { pick, prefix } = useLang();
  const me = useGet<MeResponse>('/v1/me').data;
  const links = me?.role === 'doctor' ? [['/doctor/clinic/settings', t.clinic], ['/doctor/clinic', t.hours]] : me?.role === 'pharmacy_manager' ? [['/pharmacy/settings', t.pharmacy]] : [];
  if (!me || (!me.practitioner && !me.employment)) return null;
  return (
    <Section icon={Stethoscope} title={t.work} testId="profile-work">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {me.practitioner ? <div><dt className="text-muted-foreground">{t.license}</dt><dd className="clinical-num font-bold"><bdi>{me.practitioner.license_number}</bdi></dd></div> : null}
        {me.practitioner?.specialty ? <div><dt className="text-muted-foreground">{t.specialty}</dt><dd className="font-bold">{pick(me.practitioner.specialty.name)}</dd></div> : null}
        <div><dt className="text-muted-foreground">{t.place}</dt><dd className="font-bold">{me.employment?.employer_name ?? me.practitioner?.facilities.map((f) => f.name).join(' · ')}</dd></div>
      </dl>
      {links.length ? <div className="mt-4 flex flex-wrap gap-2">{links.map(([path, label]) => <Link key={path} href={`${prefix}${path}` as never} className={BTN_SECONDARY}>{label}</Link>)}</div> : null}
    </Section>
  );
}

interface Form {
  full_name_ar: string;
  full_name_en: string;
  national_id: string;
  phone: string;
  phone_secondary: string;
  refund_ipa: string;
  backup: { name: string; relationship: (typeof RELATIONS)[number]; phone: string } | null;
  address: PostalAddress | null;
}
const formOf = (p: ProfileResponse): Form => ({
  full_name_ar: p.full_name_ar ?? '',
  full_name_en: p.full_name_en ?? '',
  national_id: '',
  phone: localPhone(p.phone),
  phone_secondary: localPhone(p.phone_secondary),
  refund_ipa: p.refund_ipa ?? '',
  backup: p.backup_contact ? { ...p.backup_contact, phone: localPhone(p.backup_contact.phone) } : null,
  address: p.address,
});

function ProfileForm({ profile }: { profile: ProfileResponse }) {
  const t = useText(TEXT);
  const tRel = useTranslations('patientPortal.contacts.rel');
  const [form, setForm] = useState(() => formOf(profile));
  const [nidBad, setNidBad] = useState(false);
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const save = useSend<ProfileResponse>({ refresh: ['/v1/me'], onDone: (p) => setForm(formOf(p)) });
  // A picture or another tab may have changed the profile; what is being typed here stays.
  const submit = () => {
    const nid = form.national_id.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\s/g, '');
    const wrong = nid !== '' && !/^[23]\d{13}$/.test(nid);
    setNidBad(wrong);
    if (wrong) return;
    const body: ProfileInput = {
      full_name_ar: form.full_name_ar.trim() || null,
      full_name_en: form.full_name_en.trim() || null,
      ...(nid ? { national_id: nid } : {}),
      phone: form.phone.trim() || null,
      phone_secondary: form.phone_secondary.trim() || null,
      backup_contact: form.backup,
      address: form.address,
      refund_ipa: form.refund_ipa.trim() || null,
    };
    save.mutate({ path: '/v1/me/profile', method: 'PUT', body });
  };
  const phone = (label: string, value: string, onChange: (v: string) => void, testId: string, required = false) => (
    <Field label={label} hint={t.phoneHint}>
      <input type="tel" inputMode="tel" dir="ltr" data-testid={testId} required={required} maxLength={20} pattern="(?:\+?20|0)1[0125][0-9]{8}" value={value} onChange={(e) => onChange(e.target.value)} className={`${FIELD} clinical-num text-start`} />
    </Field>
  );
  return (
    <form className="space-y-5" data-testid="profile-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <Section icon={IdCard} title={t.identity}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.ar}><input dir="rtl" lang="ar" data-testid="name-ar" minLength={3} maxLength={120} value={form.full_name_ar} onChange={(e) => set({ full_name_ar: e.target.value })} className={FIELD} /></Field>
          <Field label={t.en}><input dir="ltr" lang="en" data-testid="name-en" minLength={3} maxLength={120} value={form.full_name_en} onChange={(e) => set({ full_name_en: e.target.value })} className={FIELD} /></Field>
          <Field label={t.nid} hint={profile.national_id_masked ? t.nidSaved : t.nidHint}>
            <input inputMode="numeric" dir="ltr" autoComplete="off" data-testid="nid" aria-invalid={nidBad} placeholder={profile.national_id_masked ?? ''} maxLength={20} value={form.national_id} onChange={(e) => set({ national_id: e.target.value })} className={`${FIELD} clinical-num`} />
          </Field>
        </div>
        {nidBad ? <p role="alert" className="mt-2 text-sm font-semibold text-destructive">{t.nidBad}</p> : null}
      </Section>
      <Section icon={Phone} title={t.phones}>
        <div className="grid gap-4 sm:grid-cols-2">
          {phone(t.phone, form.phone, (v) => set({ phone: v }), 'phone')}
          {phone(t.second, form.phone_secondary, (v) => set({ phone_secondary: v }), 'phone-2')}
        </div>
      </Section>
      <Section icon={Users} title={t.backup}>
        {form.backup ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t.backupName}><input required data-testid="backup-name" minLength={2} maxLength={120} value={form.backup.name} onChange={(e) => set({ backup: { ...form.backup!, name: e.target.value } })} className={FIELD} /></Field>
            <Field label={t.relation}>
              <select value={form.backup.relationship} onChange={(e) => set({ backup: { ...form.backup!, relationship: e.target.value as (typeof RELATIONS)[number] } })} className={FIELD}>
                {RELATIONS.map((r) => <option key={r} value={r}>{tRel(r as never)}</option>)}
              </select>
            </Field>
            {phone(t.backupPhone, form.backup.phone, (v) => set({ backup: { ...form.backup!, phone: v } }), 'backup-phone', true)}
            <div className="flex items-end"><button type="button" className={BTN_DANGER} onClick={() => set({ backup: null })}>{t.clear}</button></div>
          </div>
        ) : <button type="button" data-testid="add-backup" className={BTN_SECONDARY} onClick={() => set({ backup: { name: '', relationship: 'spouse', phone: '' } })}>{t.backupOn}</button>}
      </Section>
      <Section icon={MapPin} title={t.address}>
        {form.address ? <AddressFields value={form.address} locateAtStart={!profile.address} onChange={(address) => set({ address })} />
          : <button type="button" data-testid="add-address" className={BTN_SECONDARY} onClick={() => set({ address: EMPTY_ADDRESS })}>{t.addAddress}</button>}
      </Section>
      <Section icon={Wallet} title={t.money}>
        <Field label={t.ipa} hint={t.ipaHint}><input dir="ltr" data-testid="refund-ipa" maxLength={80} autoComplete="off" value={form.refund_ipa} onChange={(e) => set({ refund_ipa: e.target.value })} className={FIELD} /></Field>
      </Section>
      {save.error ? <ProblemAlert error={save.error} /> : null}
      <div className="flex items-center gap-3">
        <button type="submit" data-testid="save-profile" data-guide="save" className={BTN_PRIMARY} disabled={save.isPending}>{t.save}</button>
        <p role="status" className="text-sm font-semibold text-success">{save.isSuccess ? t.saved : null}</p>
      </div>
    </form>
  );
}

/** The same page in every portal. What belongs to a clinic or a pharmacy has its own page, linked from here. */
export function ProfilePage() {
  const t = useText(TEXT);
  const tRole = useTranslations('auth.roles');
  const q = useGet<ProfileResponse>('/v1/me/profile');
  const me = useGet<MeResponse>('/v1/me');
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (q.error && !q.data) return <ProblemAlert error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data || !ready) return <SkeletonRows shape="form" />;
  const p = q.data;
  return (
    <div className="mx-auto max-w-4xl space-y-5" data-testid="profile-page">
      <section className="space-y-4 rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-extrabold text-foreground">{p.full_name}</h1>
          {me.data ? <Chip tone="info">{tRole(me.data.role)}</Chip> : null}
        </div>
        <Photo profile={p} />
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-foreground">{t.complete} <span className="clinical-num" data-testid="completeness">{p.completeness}%</span></p>
          <Meter value={p.completeness} max={100} tone={p.completeness >= 80 ? 'good' : 'warn'} label={`${p.completeness}%`} />
        </div>
      </section>
      <Work />
      <ProfileForm profile={p} />
      {me.data && me.data.role !== 'patient' ? <SignIns /> : null}
    </div>
  );
}
