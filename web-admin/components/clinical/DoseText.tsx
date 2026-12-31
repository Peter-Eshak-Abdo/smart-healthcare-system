'use client';
import { useTranslations } from 'next-intl';

/** "500 mg · twice_daily" as the API stores it, with the frequency in the reader's language. */
export function DoseText({ value }: { value: string }) {
  const t = useTranslations('patientPortal.frequency');
  const [dose, ...rest] = value.split(' · ');
  return (
    <>
      <bdi>{dose}</bdi>
      {rest.map((part) => ` · ${t.has(part as never) ? t(part as never) : part}`)}
    </>
  );
}
