'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronDown, FileText, Loader2, Pill, QrCode, Store, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import QRCode from 'qrcode';
import { useState } from 'react';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { useStepUp } from '@/components/patient/StepUpProvider';
import { type RxDetail, type RxSummary, useFormat } from '@/components/patient/patient-api';
import { Muted, RxStatusChip, Section, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';
import { StepUpCancelledError } from '@/lib/auth/step-up';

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
        {list.isLoading ? <SkeletonRows rows={3} /> : null}
        {list.data && list.data.data.length === 0 ? <Muted>{t('empty')}</Muted> : null}
        <ul className="space-y-3">
          {(list.data?.data ?? []).map((rx) => (
            <RxRow key={rx.id} rx={rx} />
          ))}
        </ul>
      </Section>
    </div>
  );
}

function RxRow({ rx }: { rx: RxSummary }) {
  const t = useTranslations('patientPortal');
  const f = useFormat();
  const stepUp = useStepUp();
  const [open, setOpen] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const collectable = rx.status === 'pending' || rx.status === 'partially_dispensed';

  const detail = useQuery({
    queryKey: ['my-prescription', rx.id],
    queryFn: () => apiFetch<RxDetail>(`/v1/patients/me/prescriptions/${rx.id}`),
    enabled: open,
  });

  const showPickup = async () => {
    setBusy(true);
    setError(null);
    try {
      const token = await stepUp();
      const res = await apiFetch<{ qr_payload: string }>(`/v1/patients/me/prescriptions/${rx.id}/pickup-tokens`, {
        method: 'POST',
        headers: { 'X-Step-Up-Token': token },
      });
      setQr(await QRCode.toDataURL(res.qr_payload, { width: 280, margin: 1, errorCorrectionLevel: 'M' }));
    } catch (e) {
      if (!(e instanceof StepUpCancelledError)) setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="rounded-2xl border border-border bg-background p-4" data-testid={`rx-${rx.rx_number}`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <bdi className="font-mono text-sm font-bold text-foreground">{rx.rx_number}</bdi>
          <p className="text-xs text-muted-foreground">
            {t('rx.by')} {rx.doctor.name} · {f.date(rx.issued_at)}
            {collectable && rx.remaining_item_count > 0 ? ` · ${rx.remaining_item_count} ${t('rx.itemsLeft')}` : ''}
          </p>
        </div>
        <RxStatusChip status={rx.status} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
        >
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          {open ? t('rx.hide') : t('rx.details')}
        </button>
        {collectable ? (
          <button
            type="button"
            data-testid="pickup-button"
            onClick={() => void showPickup()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <QrCode className="h-3.5 w-3.5" aria-hidden="true" />}
            {t('rx.pickup')}
          </button>
        ) : null}
      </div>

      {error ? <ProblemAlert error={error} onRetry={() => void showPickup()} className="mt-3" /> : null}

      {open ? (
        <div className="mt-4 space-y-3" data-testid="rx-details">
          {detail.error ? <ProblemAlert error={detail.error} onRetry={() => void detail.refetch()} /> : null}
          {detail.isLoading ? <SkeletonRows rows={2} /> : null}
          {detail.data ? (
            <>
              <p className="text-xs text-muted-foreground">
                {detail.data.prescriber.name}
                {detail.data.prescriber.facility ? ` · ${detail.data.prescriber.facility}` : ''}
              </p>
              {detail.data.items.map((it) => {
                const pct = it.quantity_prescribed ? Math.round((it.quantity_dispensed / it.quantity_prescribed) * 100) : 0;
                return (
                  <div key={it.id} className="rounded-xl border border-border p-3">
                    <div className="flex items-center gap-2">
                      <Pill className="h-4 w-4 text-primary" aria-hidden="true" />
                      <bdi className="flex-1 text-sm font-semibold text-foreground">
                        {it.drug.brand_name} — {it.drug.generic_name}
                      </bdi>
                      <RxStatusChip status={it.status === 'active' ? 'pending' : it.status} />
                    </div>
                    <p className="mt-1 text-sm text-foreground">
                      {it.dose} · {t.has(`frequency.${it.frequency}` as never) ? t(`frequency.${it.frequency}` as never) : it.frequency} ·{' '}
                      {it.duration_days} {t('rx.days')}
                    </p>
                    {it.instructions ? <p className="text-sm text-primary">{it.instructions}</p> : null}
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      <div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t('rx.dispensed')}: {it.quantity_dispensed} / {it.quantity_prescribed} {it.quantity_unit} · {t('rx.remaining')}:{' '}
                      {it.quantity_remaining}
                    </p>
                  </div>
                );
              })}
              {detail.data.dispensations.map((d) => (
                <p key={d.id} className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Store className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  {t('rx.dispensedAt')} {d.pharmacy.name} · {f.dateTime(d.dispensed_at)}
                </p>
              ))}
            </>
          ) : null}
        </div>
      ) : null}

      {qr ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="presentation" onClick={() => setQr(null)}>
          <div
            role="dialog"
            aria-modal="true"
            data-testid="pickup-qr"
            onClick={(e) => e.stopPropagation()}
            className="sh-pop-in w-full max-w-sm rounded-3xl bg-card p-6 text-center shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-foreground">{t('rx.pickupTitle')}</h3>
              <button type="button" onClick={() => setQr(null)} aria-label={t('rx.close')} className="rounded-lg p-1 hover:bg-muted">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <bdi className="mt-1 block font-mono text-sm text-muted-foreground">{rx.rx_number}</bdi>
            <img src={qr} alt={t('rx.pickupTitle')} className="mx-auto mt-4 h-64 w-64 rounded-2xl bg-white p-2" />
            <p className="mt-3 text-sm text-muted-foreground">{t('rx.pickupHint')}</p>
          </div>
        </div>
      ) : null}
    </li>
  );
}
