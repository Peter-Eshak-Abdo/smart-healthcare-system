'use client';

import type { PublicRxResponseSchema } from '@smarthealth/contracts';
import { BadgeCheck, ShieldAlert, ShieldX } from 'lucide-react';
import { useParams } from 'next/navigation';
import type { ReactNode } from 'react';
import type { z } from 'zod';
import { LogoMark } from '@/components/brand/Logo';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { RxStatusChip, SkeletonRows } from '@/components/patient/ui';
import { ApiRequestError } from '@/lib/api/errors';
import { useGet } from '@/lib/api/hooks';
import { formatCairoDateTime } from '@/lib/format/date';
import { defineText, useLang, useText } from '@/lib/i18n/text';
import WORDS from '@/lib/print/rx-words.json';

type Check = z.infer<typeof PublicRxResponseSchema>;
const TEXT = defineText(
  {
    title: 'التأكد من روشتة', good: 'الروشتة دي حقيقية وموقّعة رقمياً', changed: 'الروشتة صادرة من عندنا، بس بياناتها اتغيّرت بعد التوقيع. ما تصرفهاش وكلّم الدكتور.', bad: 'الروشتة دي مش صادرة من سمارت هيلث',
    no: 'رقم الروشتة', doctor: 'الدكتور', specialty: 'التخصص', licence: 'رقم الترخيص', place: 'المكان', issued: 'تاريخ الإصدار', until: 'صالحة حتى', items: 'عدد الأدوية', state: 'حالة الصرف', signature: 'التوقيع الرقمي', intact: 'سليم (Ed25519)', broken: 'مش مطابق',
    privacy: 'اسم المريض والأدوية مش بيظهروا هنا. الصيدلي بيشوفهم من حسابه بكود الروشتة.',
  },
  {
    title: 'Check a prescription', good: 'This prescription is genuine and digitally signed', changed: 'We issued this prescription, but it was changed after it was signed. Do not dispense it, and call the doctor.', bad: 'This prescription was not issued by SmartHealth',
    no: 'Prescription number', doctor: 'Doctor', specialty: 'Specialty', licence: 'Licence number', place: 'Place', issued: 'Issued', until: 'Valid until', items: 'Medicines', state: 'Dispensing', signature: 'Digital signature', intact: 'Intact (Ed25519)', broken: 'Does not match',
    privacy: 'The name of the patient and the medicines are not shown here. A pharmacist sees them in their own account with the code of the prescription.',
  },
);

/** Names of places can be long, so the value may take a second line. */
const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-4 py-1 text-sm"><dt className="shrink-0 text-muted-foreground">{label}</dt><dd className="min-w-0 text-end font-semibold text-foreground">{children}</dd></div>
);

/** Opened by anybody who scans the QR code of a printed prescription; no sign-in. */
export default function VerifyPrescriptionPage() {
  const t = useText(TEXT);
  const { locale } = useLang();
  const { code } = useParams<{ code: string }>();
  const q = useGet<Check>(`/v1/public/prescriptions/${encodeURIComponent(code)}`);
  // An address that is no code at all gets the same answer as a false one.
  const noCode = q.error instanceof ApiRequestError && q.error.status === 422;
  const r = q.data;
  const state = r?.valid ? (r.signature_intact ? 'genuine' : 'changed') : 'false';
  const look = { genuine: ['text-success', BadgeCheck, t.good], changed: ['text-warning', ShieldAlert, t.changed], false: ['text-destructive', ShieldX, t.bad] } as const;
  const [tone, Icon, text] = look[state];
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-5 py-10">
      <div className="flex items-center gap-3"><LogoMark size={44} /><h1 className="text-lg font-extrabold text-foreground">{t.title}</h1></div>
      {q.isLoading ? <SkeletonRows shape="card" /> : null}
      {q.error && !noCode ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
      {r || noCode ? (
        <section data-testid="rx-check" data-state={state} className="rounded-3xl border border-border bg-card p-6">
          <p role="status" className={`flex items-center gap-3 text-base font-extrabold leading-7 ${tone}`}><Icon className="h-9 w-9 shrink-0" aria-hidden="true" />{text}</p>
          {r?.valid ? (
            <dl className="mt-4">
              <Row label={t.state}><RxStatusChip status={r.status!} /></Row>
              <Row label={t.no}><bdi className="clinical-num">{r.rx_number}</bdi></Row>
              <Row label={t.doctor}>{r.doctor_name}</Row>
              {r.specialty ? <Row label={t.specialty}>{(WORDS.specialty as Record<string, string[]>)[r.specialty]?.[locale === 'en' ? 1 : 0] ?? r.specialty}</Row> : null}
              <Row label={t.licence}><bdi>{r.licence_number}</bdi></Row>
              {r.facility ? <Row label={t.place}>{r.facility}</Row> : null}
              <Row label={t.issued}>{formatCairoDateTime(r.issued_at!, locale)}</Row>
              <Row label={t.until}>{formatCairoDateTime(r.expires_at!, locale)}</Row>
              <Row label={t.items}><span className="clinical-num">{r.medicines}</span></Row>
              <Row label={t.signature}>{r.signature_intact ? t.intact : t.broken}</Row>
            </dl>
          ) : null}
          {r?.valid ? <p className="pt-3 text-xs leading-6 text-muted-foreground">{t.privacy}</p> : null}
        </section>
      ) : null}
    </main>
  );
}
