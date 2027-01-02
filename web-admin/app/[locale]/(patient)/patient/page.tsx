'use client';

import { Beat } from '@/components/skeletons/HoloSkeleton';
import type { MeResponse } from '@smarthealth/contracts';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  Copy,
  Droplets,
  HeartPulse,
  Pill,
  QrCode,
  Stethoscope,
} from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { DoseText } from '@/components/clinical/DoseText';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { ComingUp } from '@/components/home/ComingUp';
import { MyOrders } from '@/components/home/MyOrders';
import { QuickActions } from '@/components/home/QuickActions';
import { AddAllergy } from '@/components/patient/AddAllergy';
import { useStepUp } from '@/components/patient/StepUpProvider';
import {
  type AccessLogEntry,
  type CriticalInfo,
  type Grant,
  type RxSummary,
  useFormat,
} from '@/components/patient/patient-api';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';
import { StepUpCancelledError } from '@/lib/auth/step-up';
import { cn } from '@/lib/utils';

const SEVERITY_TONE: Record<string, string> = {
  mild: 'border-warning/30 bg-warning/10 text-warning',
  moderate: 'border-warning/40 bg-warning/15 text-warning',
  severe: 'border-destructive/35 bg-destructive/10 text-destructive',
  anaphylaxis: 'border-destructive/50 bg-destructive/15 text-destructive',
};

export default function PatientOverviewPage() {
  const t = useTranslations('patientPortal');
  const tLegacy = useTranslations('patient');
  const f = useFormat();
  const locale = useLocale();
  const prefix = locale === 'en' ? '/en' : '';

  const me = useQuery({ queryKey: ['me'], queryFn: () => apiFetch<MeResponse>('/v1/me') });
  const critical = useQuery({
    queryKey: ['critical-info'],
    queryFn: () => apiFetch<CriticalInfo>('/v1/patients/me/critical-info'),
  });
  const rx = useQuery({
    queryKey: ['my-prescriptions'],
    queryFn: () => apiFetch<{ data: RxSummary[] }>('/v1/patients/me/prescriptions?limit=50'),
  });
  const grants = useQuery({
    queryKey: ['my-grants'],
    queryFn: () => apiFetch<{ data: Grant[] }>('/v1/patients/me/access-grants'),
  });
  const log = useQuery({
    queryKey: ['my-access-log'],
    queryFn: () => apiFetch<{ data: AccessLogEntry[] }>('/v1/patients/me/access-log'),
  });

  const firstError = [me, critical].find((q) => q.error)?.error;
  const c = critical.data;
  const collectable = (rx.data?.data ?? []).filter((r) => r.status === 'pending' || r.status === 'partially_dispensed');
  const lastAccess = (log.data?.data ?? []).find((e) => e.actor_role !== 'patient' && e.actor_role !== 'system');

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* header */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-primary/80 p-6 text-primary-foreground shadow-lg">
        <HeartPulse className="absolute -end-6 -top-6 h-36 w-36 opacity-10" aria-hidden="true" />
        <p className="text-sm opacity-90">{tLegacy('welcome')}</p>
        <h1 className="mt-1 text-2xl font-bold" data-testid="patient-name">
          {me.data?.full_name ?? '…'}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span>
            {tLegacy('mrn')}:{' '}
            <bdi className="clinical-num font-mono font-semibold" data-testid="patient-mrn">
              {me.data?.patient?.mrn ?? ''}
            </bdi>
          </span>
          <span className="inline-flex items-center gap-1.5" data-testid="blood-type">
            <Droplets className="h-4 w-4" aria-hidden="true" />
            {t('overview.bloodType')}:{' '}
            <bdi className="font-bold">
              {c?.blood_type.value && c.blood_type.value !== 'unknown' ? c.blood_type.value : t('overview.unknownBlood')}
            </bdi>
            {c?.blood_type.value && c.blood_type.value !== 'unknown' && c.blood_type.source !== 'clinician_confirmed' ? (
              <span className="rounded-full border border-warning/60 bg-warning-surface px-2 py-0.5 text-[11px] font-semibold text-warning">
                {t.has('overview.unverifiedBlood') ? t('overview.unverifiedBlood') : 'من كلام المريض — غير مؤكدة'}
              </span>
            ) : null}
          </span>
        </div>
      </section>

      {firstError ? <ProblemAlert error={firstError} onRetry={() => void Promise.all([me.refetch(), critical.refetch()])} /> : null}

      <ComingUp />
      <MyOrders collectable={collectable.length} />
      <QuickActions actions={['book', 'medicines', 'health', 'ask', 'pickup', 'scan', 'offline']} />

      <div className="grid gap-5 lg:grid-cols-5">
        {/* key medical info */}
        <Section icon={HeartPulse} title={t('overview.critical')} className="lg:col-span-3" testId="critical-info">
          {critical.isLoading ? (
            <SkeletonRows rows={3} />
          ) : c ? (
            <div className="space-y-5">
              <div>
                <h3 className="mb-2 text-sm font-semibold text-foreground">{t('overview.allergies')}</h3>
                {c.allergies.length === 0 ? <Muted>{t('overview.noAllergies')}</Muted> : null}
                <ul className="flex flex-wrap gap-2" data-testid="allergy-list">
                  {c.allergies.map((a) => (
                    <li
                      key={a.id}
                      title={a.reaction ?? undefined}
                      className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium', SEVERITY_TONE[a.severity])}
                    >
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      {f.name(a.allergen?.name) || a.free_text}
                      <span className="opacity-80">· {t(`severity.${a.severity}` as never)}</span>
                    </li>
                  ))}
                </ul>
                <AddAllergy endpoint="/v1/patients/me/allergies" onAdded={() => void critical.refetch()} />
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-foreground">{t('overview.chronic')}</h3>
                {c.chronic_conditions.length === 0 ? <Muted>{t('overview.noChronic')}</Muted> : null}
                <ul className="space-y-1.5">
                  {c.chronic_conditions.map((cc) => (
                    <li key={cc.id} className="flex items-center gap-2 text-sm text-foreground">
                      <Stethoscope className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span className="flex-1">{f.name(cc.name)}</span>
                      <bdi className="font-mono text-xs text-muted-foreground">{cc.icd10_code}</bdi>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-foreground">{t('overview.meds')}</h3>
                {c.current_medications.length === 0 ? <Muted>{t('overview.noMeds')}</Muted> : null}
                <ul className="divide-y divide-border rounded-2xl border border-border" data-testid="current-meds">
                  {c.current_medications.map((m, i) => (
                      <li key={`${m.drug.id}-${i}`} className="flex items-start gap-3 p-3">
                        <Pill className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <bdi className="block font-semibold text-foreground">{m.drug.display}</bdi>
                          <p className="text-xs text-muted-foreground">
                            <DoseText value={m.dose_text} />
                            {m.until ? ` · ${t('overview.until')} ${f.date(m.until)}` : ''}
                          </p>
                        </div>
                      </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </Section>

        <div className="space-y-5 lg:col-span-2">
          <ShareCodeCard />

          <Section icon={QrCode} title={t('overview.quick')}>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href={`${prefix}/patient/prescriptions` as never} className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2.5 hover:bg-muted">
                  <span>{t('overview.activeRx')}</span>
                  <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground" data-testid="collectable-count">
                    {collectable.length}
                  </span>
                </Link>
              </li>
              <li>
                <Link href={`${prefix}/patient/access` as never} className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2.5 hover:bg-muted">
                  <span>{t('overview.doctors')}</span>
                  <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
                    {grants.data?.data.length ?? 0}
                  </span>
                </Link>
              </li>
              {lastAccess ? (
                <li className="rounded-xl bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">
                  {t('overview.lastAccess')}: <span className="font-medium text-foreground">{lastAccess.actor_name}</span> ·{' '}
                  {f.dateTime(lastAccess.occurred_at)}
                </li>
              ) : null}
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}

function ShareCodeCard() {
  const t = useTranslations('patientPortal.share');
  const stepUp = useStepUp();
  const [code, setCode] = useState<{ code: string; expires_at: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [days, setDays] = useState(30);
  const [scope, setScope] = useState<'read_only' | 'read_write'>('read_write');
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!code) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [code]);

  const left = code ? Math.max(0, new Date(code.expires_at).getTime() - now) : 0;
  const expired = code !== null && left === 0;

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const token = await stepUp();
      const res = await apiFetch<{ code: string; expires_at: string }>('/v1/patients/me/share-codes', {
        method: 'POST',
        body: { grant_duration_days: days, scope },
        headers: { 'X-Step-Up-Token': token },
      });
      setCode(res);
      setCopied(false);
    } catch (e) {
      if (!(e instanceof StepUpCancelledError)) setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section icon={QrCode} title={t('title')} testId="share-card">
      <p className="text-sm text-muted-foreground">{t('body')}</p>
      {error ? <ProblemAlert error={error} onRetry={() => void generate()} className="mt-3" /> : null}
      {code && !expired ? (
        <div className="mt-4 rounded-2xl bg-primary/8 p-4 text-center" data-testid="share-code-box">
          <p className="text-xs text-muted-foreground">{t('yourCode')}</p>
          <bdi dir="ltr" className="mt-1 block font-mono text-4xl font-black tracking-[0.35em] text-primary" data-testid="share-code">
            {code.code}
          </bdi>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('expiresIn')}{' '}
            <bdi dir="ltr" className="font-mono">
              {Math.floor(left / 60000)}:{String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}
            </bdi>
          </p>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(code.code).then(() => setCopied(true));
            }}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
          >
            {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            {copied ? t('copied') : t('copy')}
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {expired ? <p className="text-sm text-warning">{t('expired')}</p> : null}
          <div className="grid grid-cols-2 gap-2 text-sm">
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">{t('duration')}</span>
              <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-full rounded-xl border border-input bg-background px-2 py-2">
                {[7, 30, 90, 180].map((d) => (
                  <option key={d} value={d}>
                    {d} {t('days')}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-muted-foreground">{t('scope')}</span>
              <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} className="w-full rounded-xl border border-input bg-background px-2 py-2">
                <option value="read_write">{t('scopeReadWrite')}</option>
                <option value="read_only">{t('scopeRead')}</option>
              </select>
            </label>
          </div>
          <button
            type="button"
            data-testid="generate-share-code"
            onClick={() => void generate()}
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {busy ? <Beat className="h-4 w-4" /> : <QrCode className="h-4 w-4" aria-hidden="true" />}
            {t('generate')}
          </button>
        </div>
      )}
    </Section>
  );
}
