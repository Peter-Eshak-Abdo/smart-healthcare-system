'use client';

import type { PrescriptionDetailSchema } from '@smarthealth/contracts';
import { useParams, useSearchParams } from 'next/navigation';
import type { z } from 'zod';
import { LogoMark } from '@/components/brand/Logo';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Qr } from '@/components/common/Qr';
import { En, Paper } from '@/components/print/Paper';
import { HoloLoader } from '@/components/skeletons/HoloSkeleton';
import { useGet } from '@/lib/api/hooks';
import { formatCairoDateTime } from '@/lib/format/date';
import WORDS from '@/lib/print/rx-words.json';

type Detail = z.infer<typeof PrescriptionDetailSchema>;
type Pair = readonly [string, string];
/** A code of the record in both languages; something unknown is printed as it is. */
const words = (kind: keyof typeof WORDS, code: string): Pair => {
  const found = (WORDS[kind] as Record<string, string[]>)[code];
  return found ? [found[0]!, found[1]!] : [code, code];
};
const Both = ({ of }: { of: Pair }) => <>{of[0]}{of[0] === of[1] ? null : <En block>{of[1]}</En>}</>;

/** Both languages on one sheet: the patient reads one, and a pharmacist or a doctor abroad may read the other. */
export default function PrintPrescriptionPage() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const paperCode = params.get('code');
  const q = useGet<Detail>(params.get('mine') ? `/v1/patients/me/prescriptions/${id}` : `/v1/prescriptions/${id}`);
  if (q.error) return <main className="mx-auto max-w-3xl p-8"><ProblemAlert error={q.error} onRetry={() => void q.refetch()} /></main>;
  if (!q.data) return <main className="mx-auto max-w-3xl p-8"><HoloLoader shape="rx" /></main>;
  const rx = q.data;
  const fact = (label: Pair, value: string, more?: string) => (
    <div className="min-w-0">
      <p className="text-[0.85em] opacity-75">{label[0]} · <En>{label[1]}</En></p>
      <p className="font-bold"><bdi>{value}</bdi></p>
      {more ? <p className="text-[0.85em]"><bdi>{more}</bdi></p> : null}
    </div>
  );
  return (
    <Paper testId="rx-paper">
      <header className="flex items-start justify-between gap-3 border-b-2 border-black pb-3">
        <div className="min-w-0">
          <h1 className="text-[1.4em] font-extrabold leading-snug">{rx.prescriber.name}</h1>
          {rx.prescriber.specialty ? <p>{[...new Set(words('specialty', rx.prescriber.specialty))].join(' · ')}</p> : null}
          <p className="text-[0.9em]">ترخيص · <En>Licence</En> <bdi className="clinical-num font-bold" data-testid="licence">{rx.prescriber.license_number}</bdi></p>
        </div>
        <div className="flex items-center gap-2 text-end">
          <div><p className="font-bold">{rx.prescriber.facility}</p><p className="text-[0.85em]">سمارت هيلث · <En>SmartHealth</En></p></div>
          <LogoMark size={40} variant="light" />
        </div>
      </header>
      <section className="grid grid-cols-2 gap-x-4 gap-y-2 border-b border-black/30 py-3">
        {fact(['المريض', 'Patient'], rx.patient.full_name, `${rx.patient.mrn} · ${rx.patient.age} · ${words('sex', rx.patient.sex).join(' / ')}`)}
        {fact(['رقم الروشتة', 'Prescription no.'], rx.rx_number)}
        {fact(['تاريخ الإصدار', 'Issued'], formatCairoDateTime(rx.issued_at, 'en'))}
        {fact(['صالحة حتى', 'Valid until'], formatCairoDateTime(rx.expires_at, 'en'))}
        {paperCode ? fact(['كود الصرف', 'Code for the pharmacy'], paperCode) : null}
      </section>
      <table className="my-3 w-full border-separate border-spacing-0 [&_td]:pe-3 [&_th]:pe-3">
        <thead>
          <tr className="text-start text-[0.85em] [&>th]:border-b-2 [&>th]:border-black">
            {([['الدواء', 'Medicine'], ['الجرعة', 'Dose'], ['كام مرة', 'How often'], ['المدة', 'Days'], ['الكمية', 'Quantity']] as const).map((h) => <th key={h[1]} className="py-1.5 text-start align-bottom"><Both of={h} /></th>)}
          </tr>
        </thead>
        <tbody>
          {rx.items.map((i) => (
            <tr key={i.id} className="break-inside-avoid align-top [&>td]:border-b [&>td]:border-black/20">
              <td className="py-2">
                <p dir="ltr" className="text-start font-bold">{i.drug.brand_name} {i.drug.strength}</p>
                <p dir="ltr" className="text-start text-[0.85em]">{i.drug.generic_name} · {i.drug.dosage_form}</p>
                {i.instructions ? <p className="mt-1" dir="auto">{i.instructions}</p> : null}
              </td>
              <td className="py-2"><bdi>{i.dose}</bdi><p className="text-[0.85em]"><Both of={words('route', i.route)} /></p></td>
              <td className="py-2"><Both of={words('frequency', i.frequency)} /></td>
              <td className="py-2"><bdi>{i.duration_days}</bdi></td>
              <td className="py-2"><bdi>{i.quantity_prescribed} {i.quantity_unit}</bdi></td>
            </tr>
          ))}
        </tbody>
      </table>
      {rx.notes_to_pharmacist ? <section className="mb-3 rounded border border-black/40 p-2"><p className="text-[0.85em] font-bold">ملاحظات للصيدلي · <En>Notes for the pharmacist</En></p><p dir="auto">{rx.notes_to_pharmacist}</p></section> : null}
      <footer className="flex break-inside-avoid items-end justify-between gap-4 border-t-2 border-black pt-3">
        <div className="min-w-0 text-[0.85em] leading-relaxed">
          <p className="font-bold">موقّعة رقمياً من الدكتور (Ed25519) · <En>Digitally signed by the doctor</En></p>
          {rx.verify_url ? <p>صوّر الكود بالموبايل للتأكد إنها حقيقية وإنها لسه ما اتصرفتش.<En block>Scan the code to check that it is genuine and not yet dispensed.</En></p> : null}
          <p className="mt-1">ما توقفش الدوا من غير ما تسأل دكتورك. للطوارئ اتصل 123.<En block>Do not stop a medicine without asking your doctor. In an emergency call 123.</En></p>
        </div>
        {rx.verify_url ? <div className="shrink-0"><Qr testId="rx-qr" value={rx.verify_url} size={112} label={rx.verify_url} /></div> : null}
      </footer>
    </Paper>
  );
}
