'use client';

import { Printer } from 'lucide-react';
import { useState, type ReactNode } from 'react';

type Size = 'A4' | 'A5';
const PRINT = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-black px-3 text-xs font-bold';

/** Small text in the second language, under or beside the first. */
export const En = ({ children, block }: { children: ReactNode; block?: boolean }) => (
  <span dir="ltr" lang="en" className={`text-[0.85em] opacity-75 ${block ? 'block text-start' : ''}`}>{children}</span>
);

/** A black and white sheet for the printer, or for “Save as PDF”. A5 is half the paper and enough for most prescriptions. */
export function Paper({ testId, children }: { testId: string; children: ReactNode }) {
  const [size, setSize] = useState<Size>('A5');
  return (
    <main data-testid={testId} data-size={size} dir="rtl" lang="ar" className={`mx-auto my-4 rounded-2xl bg-white p-6 text-black print:my-0 print:max-w-none print:rounded-none print:p-0 ${size === 'A5' ? 'max-w-xl text-[13px]' : 'max-w-3xl text-sm'}`}>
      <style>{`@media print { @page { size: ${size} portrait; margin: ${size === 'A5' ? 9 : 15}mm; } html, body { background: #fff !important; } }`}</style>
      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-black/20 pb-4 print:hidden">
        {(['A5', 'A4'] as const).map((s) => (
          <button key={s} type="button" data-testid={`paper-${s}`} aria-pressed={s === size} onClick={() => setSize(s)} className={`${PRINT} ${s === size ? 'bg-black text-white' : ''}`}>{s}</button>
        ))}
        <button type="button" data-testid="print" onClick={() => window.print()} className={`${PRINT} ms-auto`}><Printer className="h-4 w-4" aria-hidden="true" />طباعة / PDF · <En>Print</En></button>
      </div>
      {children}
    </main>
  );
}
