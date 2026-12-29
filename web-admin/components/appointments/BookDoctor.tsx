'use client';

import type { DoctorListing, DoctorSearchResponseSchema } from '@smarthealth/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { SlotPicker } from '@/components/appointments/SlotPicker';
import { BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { useFormat } from '@/components/patient/patient-api';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';

type SearchResult = z.infer<typeof DoctorSearchResponseSchema>;

export function BookDoctor({ onBooked }: { onBooked: () => void }) {
  const t = useTranslations('patientPortal.appointments');
  const { name } = useFormat();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [governorate, setGovernorate] = useState('');
  const [doctor, setDoctor] = useState<DoctorListing | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [share, setShare] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setQuery(text.trim()), 300);
    return () => window.clearTimeout(id);
  }, [text]);

  const params = new URLSearchParams({
    ...(query.length >= 2 ? { query } : {}),
    ...(specialty ? { specialty } : {}),
    ...(governorate ? { governorate } : {}),
  });
  const doctors = useQuery({
    queryKey: ['doctors', params.toString()],
    queryFn: () => apiFetch<SearchResult>(`/v1/doctors?${params.toString()}`),
    placeholderData: (previous) => previous,
  });

  const book = useMutation({
    mutationFn: () =>
      apiFetch('/v1/appointments', {
        method: 'POST',
        body: { doctor_id: doctor!.id, starts_at: slot, share_record: share, ...(reason.trim() ? { reason: reason.trim() } : {}) },
        idempotencyKey: crypto.randomUUID(),
      }),
    onSuccess: () => {
      setDoctor(null);
      setSlot(null);
      setReason('');
      setShare(false);
      onBooked();
    },
    onError: () => {
      // Most refusals mean the slot went to someone else: show what is still free.
      setSlot(null);
      void qc.invalidateQueries({ queryKey: ['slots'] });
    },
  });

  if (doctor) {
    return (
      <Section icon={Search} title={doctor.full_name} testId="book-slot">
        <p className="mb-4 text-sm text-muted-foreground">
          {[name(doctor.specialty?.name), doctor.facility.name, t('fee', { fee: doctor.fee_egp })].filter(Boolean).join(' · ')}
        </p>
        <SlotPicker doctorId={doctor.id} value={slot} onPick={setSlot} />
        <form
          className="mt-5 space-y-4 border-t border-border pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            book.mutate();
          }}
        >
          <label className="block text-sm font-semibold text-foreground">
            {t('reason')}
            <textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className={`${FIELD} mt-2`} />
          </label>
          <label className="flex items-start gap-3 text-sm leading-7 text-foreground">
            <input type="checkbox" data-testid="share-record" className="mt-1.5 h-5 w-5 shrink-0" checked={share} onChange={(e) => setShare(e.target.checked)} />
            {t('share')}
          </label>
          {book.error ? <ProblemAlert error={book.error} /> : null}
          <div className="flex flex-wrap gap-3">
            <button type="submit" data-testid="confirm-booking" disabled={!slot || book.isPending} className={BTN_PRIMARY}>
              {t('confirm')}
            </button>
            <button
              type="button"
              className={BTN_SECONDARY}
              onClick={() => {
                setDoctor(null);
                setSlot(null);
                book.reset();
              }}
            >
              {t('back')}
            </button>
          </div>
        </form>
      </Section>
    );
  }

  return (
    <Section icon={Search} title={t('book')} testId="doctor-search">
      <div className="mb-4 grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <input type="search" data-testid="doctor-query" aria-label={t('search')} placeholder={t('search')} value={text} onChange={(e) => setText(e.target.value)} className={FIELD} />
        <select aria-label={t('specialty')} value={specialty} onChange={(e) => setSpecialty(e.target.value)} className={FIELD}>
          <option value="">{`${t('specialty')}: ${t('all')}`}</option>
          {doctors.data?.facets.specialties.map((s) => (
            <option key={s.code} value={s.code}>
              {name(s.name)}
            </option>
          ))}
        </select>
        <select aria-label={t('governorate')} value={governorate} onChange={(e) => setGovernorate(e.target.value)} className={FIELD}>
          <option value="">{`${t('governorate')}: ${t('all')}`}</option>
          {doctors.data?.facets.governorates.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>
      {doctors.error ? <ProblemAlert error={doctors.error} onRetry={() => void doctors.refetch()} /> : null}
      {doctors.isLoading ? <SkeletonRows /> : null}
      {doctors.data?.data.length === 0 ? <Muted>{t('noDoctors')}</Muted> : null}
      <ul className="grid gap-3 md:grid-cols-2">
        {doctors.data?.data.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              data-testid="doctor-result"
              onClick={() => setDoctor(d)}
              className="flex h-full w-full flex-col items-start gap-1 rounded-2xl border border-border bg-background p-4 text-start hover:border-primary"
            >
              <span className="font-bold text-foreground">{d.full_name}</span>
              <span className="text-sm text-primary">{name(d.specialty?.name)}</span>
              <span className="flex items-start gap-1.5 text-sm text-muted-foreground">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {[d.facility.name, d.governorate].filter(Boolean).join(' · ')}
              </span>
              <span className="clinical-num text-sm font-semibold text-foreground">{t('fee', { fee: d.fee_egp })}</span>
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}
