'use client';

import type {
  EmergencyProfileResponseSchema,
  EmergencySessionContactsResponseSchema,
} from '@smarthealth/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Droplets, Phone, ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import type { z } from 'zod';
import { DoseText } from '@/components/clinical/DoseText';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Muted, SkeletonRows } from '@/components/patient/ui';
import { MedicalIdCard3D } from '@/components/three/MedicalIdCard3D';
import { apiFetch } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { WidgetBoundary } from '@/components/common/WidgetBoundary';

type Profile = z.infer<typeof EmergencyProfileResponseSchema>;
type Contacts = z.infer<typeof EmergencySessionContactsResponseSchema>;

function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    <span className={cn('clinical-num inline-flex items-center gap-2 rounded-full px-3 py-1 font-mono text-sm font-bold', left < 300 ? 'bg-destructive/20 text-destructive' : 'bg-muted text-foreground')}>
      <Clock className="h-4 w-4" aria-hidden="true" />
      <bdi>{`${pad(Math.floor(left / 60))}:${pad(left % 60)}`}</bdi>
    </span>
  );
}

function List({ title, items }: { title: string; items: ReactNode[] }) {
  const t = useTranslations('er');
  return (
    <div>
      <h3 className="text-sm font-bold text-muted-foreground">{title}</h3>
      {items.length === 0 ? (
        <Muted>{t('none')}</Muted>
      ) : (
        <ul className="mt-1 space-y-1 text-base font-semibold text-foreground">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function EmergencyProfile({ sessionId, onClosed }: { sessionId: string; onClosed: () => void }) {
  const t = useTranslations('er');
  const tSeverity = useTranslations('patientPortal.severity');
  const [showContacts, setShowContacts] = useState(false);
  const qc = useQueryClient();
  const base = `/v1/emergency/sessions/${sessionId}`;

  const profile = useQuery({ queryKey: ['er-profile', sessionId], queryFn: () => apiFetch<Profile>(`${base}/profile`), staleTime: Infinity });
  const contacts = useQuery({
    queryKey: ['er-contacts', sessionId],
    enabled: showContacts,
    queryFn: () => apiFetch<Contacts>(`${base}/contacts`),
  });
  const extend = useMutation({
    mutationFn: () =>
      apiFetch<{ expires_at: string }>(`${base}/extend`, { method: 'POST', body: { reason: t('extendReason') } }),
    // Only the clock changes. Reading the whole profile again would add a second audit entry for nothing.
    onSuccess: ({ expires_at }) =>
      qc.setQueryData<Profile>(['er-profile', sessionId], (p) => p && { ...p, session: { ...p.session, expires_at } }),
  });
  const close = useMutation({
    mutationFn: () => apiFetch(`${base}/close`, { method: 'POST', body: {} }),
    onSuccess: () => {
      // The session is over, so the patient's data must not stay in this browser either.
      qc.removeQueries({ queryKey: ['er-profile', sessionId] });
      qc.removeQueries({ queryKey: ['er-contacts', sessionId] });
      onClosed();
    },
  });

  const actions = 'min-h-12 rounded-xl px-5 py-2.5 text-sm font-bold disabled:opacity-60';
  const error = profile.error ?? extend.error ?? close.error ?? contacts.error;
  const data = profile.data;

  return (
    <div className="space-y-5" data-testid="er-profile">
      {error ? <ProblemAlert error={error} onRetry={() => void profile.refetch()} /> : null}
      {profile.isLoading ? (
        <div role="status">
          <p className="mb-3 text-sm font-semibold text-foreground">{t('loading')}</p>
          <SkeletonRows />
        </div>
      ) : null}
      {data ? (
        <>
          {data.session.low_confidence ? (
            <p role="alert" className="rounded-xl border-2 border-warning bg-warning-surface p-3 text-base font-extrabold text-foreground">
              {t('lowConfidence')}
            </p>
          ) : null}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* On a phone the clinical data comes first and the card after it. */}
            <div className="order-2 lg:order-1 lg:col-span-5">
              <WidgetBoundary><MedicalIdCard3D
                fullName={data.patient.full_name}
                mrn={`SH-••••${data.patient.mrn_last4}`}
                bloodType={data.blood_type.value}
                allergies={data.allergies.map((a) => `${a.name} (${tSeverity(a.severity)})`)}
                emergencyMode
              /></WidgetBoundary>
            </div>
            <div className="order-1 space-y-5 rounded-2xl border-2 border-destructive bg-card p-5 lg:order-2 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3" data-testid="er-blood">
                  <Droplets className="h-7 w-7 text-destructive" aria-hidden="true" />
                  {data.blood_type.value === 'unknown' ? (
                    <span className="text-lg font-extrabold text-foreground">{t('unknownBlood')}</span>
                  ) : (
                    <>
                      <bdi className="clinical-num text-3xl font-extrabold text-destructive">{data.blood_type.value}</bdi>
                      <span className={cn('rounded-full border px-3 py-1 text-sm font-bold', data.blood_type.verified ? 'border-success/50 bg-success-surface text-success' : 'border-warning/60 bg-warning-surface text-warning')}>
                        {data.blood_type.verified ? t('verified') : t('unverifiedBlood')}
                      </span>
                    </>
                  )}
                </div>
                <Countdown until={data.session.expires_at} />
              </div>
              <div data-testid="er-allergies">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-destructive">
                  <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                  {t('allergies')}
                </h2>
                {data.allergies.length === 0 ? (
                  <p className="mt-2 text-sm font-semibold text-warning">{t('noAllergies')}</p>
                ) : (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {data.allergies.map((a, i) => (
                      <li key={`${a.name}-${i}`} className="rounded-full bg-destructive/20 px-4 py-1.5 text-base font-extrabold text-destructive">
                        <bdi>{a.name}</bdi> · {tSeverity(a.severity)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <List title={t('conditions')} items={data.chronic_conditions.map((c) => <bdi key={c.name}>{c.name}</bdi>)} />
                <List
                  title={t('medications')}
                  items={data.current_medications.map((m) => (
                    <span key={m.name}>
                      <bdi>{m.name}</bdi> · <DoseText value={m.dose_text} />
                    </span>
                  ))}
                />
              </div>
              <p className="text-xs text-muted-foreground">{t('audited')}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            {data.has_shared_contacts ? (
              <button type="button" data-testid="er-contacts" onClick={() => setShowContacts((v) => !v)} className={cn(actions, 'inline-flex items-center gap-2 border border-border bg-card text-foreground')}>
                <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
                {t('contactsTitle')}
              </button>
            ) : null}
            <button type="button" data-testid="er-extend" disabled={extend.isPending || extend.isSuccess} onClick={() => extend.mutate()} className={cn(actions, 'border border-border bg-card text-foreground')}>
              {t('extendSession')}
            </button>
            <button type="button" data-testid="er-close" disabled={close.isPending} onClick={() => close.mutate()} className={cn(actions, 'bg-destructive text-destructive-foreground')}>
              {t('closeSession')}
            </button>
          </div>
          {showContacts && contacts.data ? (
            <ul className="space-y-2 sh-glass rounded-2xl p-4">
              {contacts.data.data.map((c) => (
                <li key={`${c.full_name}-${c.priority}`} className="flex flex-wrap items-center justify-between gap-2 text-sm text-foreground">
                  <span>{c.full_name}</span>
                  <a href={`tel:${c.phone}`} className="clinical-num inline-flex min-h-11 items-center font-mono text-base font-bold text-primary">
                    <bdi dir="ltr">{c.phone}</bdi>
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
      {profile.error ? (
        <button type="button" onClick={onClosed} className={cn(actions, 'border border-border bg-card text-foreground')}>
          {t('closeSession')}
        </button>
      ) : null}
    </div>
  );
}
