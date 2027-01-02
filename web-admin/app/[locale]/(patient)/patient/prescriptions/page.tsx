'use client';

import { Beat } from '@/components/skeletons/HoloSkeleton';
import { Overlay } from '@/components/common/Overlay';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronDown,
  Clock,
  FileText,
  Pill,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { BTN_SECONDARY } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { useStepUp } from '@/components/patient/StepUpProvider';
import { type RxDetail, type RxSummary, useFormat } from '@/components/patient/patient-api';
import { Muted, RxStatusChip, Section, SkeletonRows } from '@/components/patient/ui';
import { CountdownRing } from '@/components/three/CountdownRing';
import { RxAuthenticitySeal, type RxSealState } from '@/components/three/RxAuthenticitySeal';
import { apiFetch } from '@/lib/api/client';
import { StepUpCancelledError } from '@/lib/auth/step-up';

interface RxExplanation {
  prescription_id: string;
  overall_summary: string;
  items: Array<{
    drug_name: string;
    purpose: string;
    timing_and_food: string;
    simple_schedule: string;
    warnings: string[];
  }>;
  general_tips: string[];
  provider: string;
}

const PICKUP_TTL_SECONDS = 600;

function sealStateForStatus(status: RxSummary['status']): RxSealState {
  if (status === 'cancelled') return 'failed';
  if (status === 'expired') return 'grey';
  return 'authentic';
}

export default function PatientPrescriptionsPage() {
  const t = useTranslations('patientPortal.rx');
  const list = useQuery({
    queryKey: ['my-prescriptions'],
    queryFn: () => apiFetch<{ data: RxSummary[] }>('/v1/patients/me/prescriptions?limit=50'),
  });

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Section icon={FileText} title={t('title')} testId="rx-page">
        {list.error ? <ProblemAlert error={list.error} onRetry={() => void list.refetch()} /> : null}
        {list.isLoading ? <SkeletonRows shape="rx" rows={3} /> : null}
        {list.data && list.data.data.length === 0 ? <Muted>{t('empty')}</Muted> : null}
        <ul className="space-y-4">
          {(list.data?.data ?? []).map((rx, idx) => (
            <RxRow key={rx.id} rx={rx} index={idx} />
          ))}
        </ul>
      </Section>
    </div>
  );
}

function RxRow({ rx, index }: { rx: RxSummary; index: number }) {
  const locale = useLocale() as 'ar' | 'en';
  const isAr = locale !== 'en';
  const t = useTranslations('patientPortal');
  const f = useFormat();
  const stepUp = useStepUp();
  const [open, setOpen] = useState(false);
  const [showExplain, setShowExplain] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [qrVersion, setQrVersion] = useState(0);
  const [qrExpired, setQrExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const collectable = rx.status === 'pending' || rx.status === 'partially_dispensed';

  const detail = useQuery({
    queryKey: ['my-prescription', rx.id],
    queryFn: () => apiFetch<RxDetail>(`/v1/patients/me/prescriptions/${rx.id}`),
    enabled: open,
  });

  const explain = useQuery({
    queryKey: ['my-prescription-explain', rx.id, locale],
    queryFn: () =>
      apiFetch<RxExplanation>(`/v1/patients/me/prescriptions/${rx.id}/explain?locale=${locale}`),
    enabled: showExplain,
    staleTime: 10 * 60_000,
  });

  const showPickup = async () => {
    setBusy(true);
    setError(null);
    setQrExpired(false);
    try {
      const token = await stepUp();
      const res = await apiFetch<{ qr_payload: string }>(`/v1/patients/me/prescriptions/${rx.id}/pickup-tokens`, {
        method: 'POST',
        headers: { 'X-Step-Up-Token': token },
      });
      const { toDataURL } = await import('qrcode');
      setQr(await toDataURL(res.qr_payload, { width: 320, margin: 1, errorCorrectionLevel: 'M' }));
      setQrVersion((v) => v + 1);
    } catch (e) {
      if (!(e instanceof StepUpCancelledError)) setError(e);
    } finally {
      setBusy(false);
    }
  };

  const sealState = sealStateForStatus(rx.status);
  const sealCaption =
    rx.status === 'cancelled'
      ? t('rx.sealCancelled')
      : rx.status === 'expired'
        ? t('rx.sealExpired')
        : t('rx.sealVerified');

  return (
    <li
      data-testid={`rx-${rx.rx_number}`}
      style={{ animationDelay: `${Math.min(index * 50, 250)}ms` }}
      className="sh-glass sh-bento-enter rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center gap-4">
        <div className="shrink-0">
          <RxAuthenticitySeal state={sealState} size={62} arabic={isAr} />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <bdi className="clinical-num font-mono text-sm font-bold text-foreground">{rx.rx_number}</bdi>
            <RxStatusChip status={rx.status} />
          </div>
          <p className="text-xs text-muted-foreground">
            {t('rx.by')} {rx.doctor.name} · {f.date(rx.issued_at)}
            {collectable && rx.remaining_item_count > 0 ? ` · ${rx.remaining_item_count} ${t('rx.itemsLeft')}` : ''}
          </p>
          <p className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
            <span>{sealCaption}</span>
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background/70 px-3.5 py-2 text-xs font-semibold text-foreground transition hover:bg-muted"
        >
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          {open ? t('rx.hide') : t('rx.details')}
        </button>
        <button
          type="button"
          data-testid="explain-rx-button"
          onClick={() => {
            setShowExplain((v) => !v);
            if (!open) setOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-ai/40 bg-ai-surface px-3.5 py-2 text-xs font-semibold text-ai transition hover:opacity-90"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {showExplain ? t('rx.explainHide') : t('rx.explainBtn')}
        </button>
        {collectable ? (
          <button
            type="button"
            data-testid="pickup-button"
            onClick={() => void showPickup()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:opacity-60"
          >
            {busy ? <Beat className="h-3.5 w-3.5" /> : <QrCode className="h-3.5 w-3.5" aria-hidden="true" />}
            {t('rx.pickup')}
          </button>
        ) : null}
      </div>

      {error ? <ProblemAlert error={error} onRetry={() => void showPickup()} className="mt-3" /> : null}

      {showExplain ? (
        <div
          data-testid="rx-ai-explainer"
          className="mt-4 space-y-3 rounded-2xl border border-ai/35 bg-ai-surface/80 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="inline-flex items-center gap-2 text-sm font-bold text-ai">
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t('rx.explainTitle')}</span>
            </h4>
            <span className="rounded-full border border-ai/30 bg-background/70 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              {t('rx.explainBadge')}
            </span>
          </div>

          {explain.isLoading ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Beat className="h-4 w-4 text-ai" />
              <span>{t('rx.explainLoading')}</span>
            </div>
          ) : null}

          {explain.error ? (
            <ProblemAlert error={explain.error} onRetry={() => void explain.refetch()} />
          ) : null}

          {explain.data ? (
            <div className="space-y-3 text-xs leading-relaxed text-foreground">
              <p className="rounded-xl bg-background/70 p-3 font-medium">{explain.data.overall_summary}</p>
              <div className="space-y-2">
                {explain.data.items.map((item, idx) => (
                  <div key={`${item.drug_name}-${idx}`} className="rounded-xl border border-border/70 bg-background/80 p-3 space-y-1.5">
                    <p className="text-sm font-bold text-foreground">
                      <bdi>{item.drug_name}</bdi>
                    </p>
                    <p className="text-muted-foreground">{item.purpose}</p>
                    <p className="flex items-start gap-1.5 text-foreground">
                      <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                      <span>
                        <strong>{t('rx.explainTiming')}</strong> {item.timing_and_food}
                      </span>
                    </p>
                    <p className="text-primary font-semibold">
                      {t('rx.explainSchedule')} {item.simple_schedule}
                    </p>
                    {item.warnings.length > 0 ? (
                      <ul className="space-y-1 pt-1 text-warning">
                        {item.warnings.map((w, wi) => (
                          <li key={wi} className="flex items-start gap-1.5">
                            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              <strong>{t('rx.explainWarnings')}</strong> {w}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ))}
              </div>
              {explain.data.general_tips.length > 0 ? (
                <div className="rounded-xl bg-background/70 p-3">
                  <p className="mb-1.5 font-bold text-foreground">{t('rx.explainTips')}</p>
                  <ul className="list-disc space-y-1 ps-5 text-muted-foreground">
                    {explain.data.general_tips.map((tip, ti) => (
                      <li key={ti}>{tip}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {open ? (
        <div className="mt-4 space-y-3" data-testid="rx-details">
          {detail.error ? <ProblemAlert error={detail.error} onRetry={() => void detail.refetch()} /> : null}
          {detail.isLoading ? <SkeletonRows shape="rx" rows={2} /> : null}
          {detail.data ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-background/60 px-3 py-2 text-xs text-muted-foreground">
                <span>
                  {detail.data.prescriber.name}
                  {detail.data.prescriber.specialty ? ` · ${detail.data.prescriber.specialty}` : ''}
                  {detail.data.prescriber.facility ? ` · ${detail.data.prescriber.facility}` : ''}
                </span>
                <span className="clinical-num font-mono">
                  {f.date(detail.data.issued_at)} → {f.date(detail.data.expires_at)}
                </span>
              </div>
              {detail.data.items.map((it) => {
                const pct = it.quantity_prescribed ? Math.round((it.quantity_dispensed / it.quantity_prescribed) * 100) : 0;
                return (
                  <div key={it.id} className="rounded-xl border border-border bg-background/70 p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <bdi className="min-w-0 flex-1 text-sm font-semibold text-foreground">
                        {it.drug.brand_name} — {it.drug.generic_name}
                      </bdi>
                      <RxStatusChip status={it.status === 'active' ? 'pending' : it.status} />
                    </div>
                    <p className="mt-1.5 text-sm text-foreground">
                      {it.dose} · {t.has(`frequency.${it.frequency}` as never) ? t(`frequency.${it.frequency}` as never) : it.frequency} ·{' '}
                      {it.duration_days} {t('rx.days')}
                    </p>
                    {it.instructions ? <p className="mt-1 text-sm text-primary">{it.instructions}</p> : null}
                    <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      <div className="h-full rounded-full bg-success transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t('rx.dispensed')}: {it.quantity_dispensed} / {it.quantity_prescribed} {it.quantity_unit} · {t('rx.remaining')}:{' '}
                      {it.quantity_remaining}
                    </p>
                  </div>
                );
              })}
              <a href={`${isAr ? '' : '/en'}/print/prescriptions/${rx.id}?mine=1`} target="_blank" rel="noopener" data-testid="print-rx" className={BTN_SECONDARY}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                {isAr ? 'اطبع أو احفظ PDF' : 'Print or save as PDF'}
              </a>
              {detail.data.dispensations.map((d) => (
                <p key={d.id} className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Store className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                  {t('rx.dispensedAt')} {d.pharmacy.name} · {f.dateTime(d.dispensed_at)}
                </p>
              ))}
            </>
          ) : null}
        </div>
      ) : null}

      {qr ? (
        <Overlay>
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          role="presentation"
          onClick={() => setQr(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            data-testid="pickup-qr"
            onClick={(e) => e.stopPropagation()}
            className="sh-pop-in w-full max-w-sm space-y-4 rounded-3xl border border-border bg-card p-6 text-center shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-start">
                <h3 className="text-lg font-bold text-foreground">{t('rx.pickupTitle')}</h3>
                <bdi className="clinical-num block font-mono text-xs text-muted-foreground">{rx.rx_number}</bdi>
              </div>
              <button
                type="button"
                onClick={() => setQr(null)}
                aria-label={t('rx.close')}
                className="rounded-xl p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-4">
              <RxAuthenticitySeal state={qrExpired ? 'grey' : 'authentic'} size={64} arabic={isAr} />
              <CountdownRing
                key={qrVersion}
                totalSeconds={PICKUP_TTL_SECONDS}
                size={84}
                label={t('rx.pickupTimerLabel')}
                onExpired={() => setQrExpired(true)}
              />
            </div>

            <div className="relative mx-auto w-fit overflow-hidden rounded-2xl border border-border bg-white p-2.5 shadow-inner">
              <img
                src={qr}
                alt={t('rx.pickupTitle')}
                className={`h-60 w-60 rounded-xl transition-all duration-300 ${qrExpired ? 'scale-95 opacity-40 blur-md' : ''}`}
              />
              {qrExpired ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/75 p-4 text-center backdrop-blur-xs">
                  <p className="text-xs font-bold text-destructive">{t('rx.pickupExpired')}</p>
                  <button
                    type="button"
                    onClick={() => void showPickup()}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow-sm"
                  >
                    {busy ? <Beat className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    {t('rx.pickupRegenerate')}
                  </button>
                </div>
              ) : null}
            </div>

            <p className="text-xs leading-relaxed text-muted-foreground">{t('rx.pickupHint')}</p>
          </div>
        </div>
        </Overlay>
      ) : null}
    </li>
  );
}
