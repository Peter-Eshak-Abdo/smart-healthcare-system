'use client';

import type { EmergencyIdentifyResponseSchema } from '@smarthealth/contracts';
import { EGYPT_GOVERNORATES, normalizeNationalId, parseEgyptianNationalId } from '@smarthealth/contracts/egyptian-id';
import { useMutation } from '@tanstack/react-query';
import { Camera, IdCard, QrCode, SearchX } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { z } from 'zod';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { FaceMeshScanner } from '@/components/three/FaceMeshScanner';
import { apiFetch } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { WidgetBoundary } from '@/components/common/WidgetBoundary';

type IdentifyResult = z.infer<typeof EmergencyIdentifyResponseSchema>;
const MODES = [
  { id: 'face', icon: Camera, label: 'modeFace' },
  { id: 'card', icon: QrCode, label: 'modeCard' },
  { id: 'national_id', icon: IdCard, label: 'modeNationalId' },
] as const;
type Mode = (typeof MODES)[number]['id'];

const SUBMIT = 'min-h-12 w-full rounded-xl bg-destructive px-5 py-3 text-sm font-bold text-destructive-foreground disabled:opacity-60 sm:w-auto';
const FIELD = 'clinical-num w-full rounded-xl sh-field sh-field-focus px-3 py-3 font-mono text-base';

/** What the typed number says about its owner, so a typo is noticed before searching. */
function NationalIdFeedback({ value }: { value: string }) {
  const t = useTranslations('er');
  const locale = useLocale() === 'en' ? 'en' : 'ar';
  if (normalizeNationalId(value).length < 14) return null;
  const parsed = parseEgyptianNationalId(value);
  return parsed.ok ? (
    <p data-testid="nid-reads" className="text-sm font-semibold text-foreground">
      {t('idReads', {
        sex: t(`sex.${parsed.sex}`),
        dob: parsed.date_of_birth,
        governorate: EGYPT_GOVERNORATES[parsed.governorate_code]![locale],
      })}
    </p>
  ) : (
    <p role="alert" data-testid="nid-error" className="text-sm font-semibold text-destructive">
      {t(`idError.${parsed.error}`)}
    </p>
  );
}

export function IdentifyPanel({ reason, onSession }: { reason: string; onSession: (id: string) => void }) {
  const t = useTranslations('er');
  const [mode, setMode] = useState<Mode>('face');
  const [cardPayload, setCardPayload] = useState('');
  const [idType, setIdType] = useState<'national_id' | 'passport'>('national_id');
  const [idNumber, setIdNumber] = useState('');

  const identify = useMutation({
    mutationFn: (request: () => Promise<IdentifyResult>) => request(),
    onSuccess: (result) => {
      if (result.result === 'match') onSession(result.session.id);
    },
  });
  const post = (path: string, body: object) =>
    identify.mutate(() => apiFetch<IdentifyResult>(`/v1/emergency/identify/${path}`, { method: 'POST', body: { ...body, reason_code: reason } }));

  const identifyFace = (blob: Blob) => {
    const formData = new FormData();
    formData.append('frames', blob, 'face.jpg');
    formData.append('reason_code', reason);
    identify.mutate(() =>
      apiFetch<IdentifyResult>('/v1/emergency/identify', {
        method: 'POST',
        formData,
        idempotencyKey: crypto.randomUUID(),
      }),
    );
  };

  const switchTo = (next: Mode) => {
    identify.reset();
    setMode(next);
  };
  const candidates = identify.data?.result === 'possible_match' ? identify.data.candidates : [];
  const invalidId = idType === 'national_id' && !parseEgyptianNationalId(idNumber).ok;

  return (
    <div className="space-y-5 sh-glass rounded-2xl p-4 sm:p-6">
      <div className="grid gap-2 sm:grid-cols-3" role="tablist">
        {MODES.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            data-testid={`er-mode-${id}`}
            onClick={() => switchTo(id)}
            className={cn(
              'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold',
              mode === id ? 'bg-destructive text-destructive-foreground' : 'border border-border text-foreground',
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{t(label)}</span>
          </button>
        ))}
      </div>

      {identify.error ? <ProblemAlert error={identify.error} /> : null}
      {identify.data?.result === 'no_match' ? (
        <div role="alert" data-testid="er-no-match" className="flex gap-3 rounded-xl border-2 border-warning bg-warning-surface p-4">
          <SearchX className="h-6 w-6 shrink-0 text-warning" aria-hidden="true" />
          <div>
            <p className="font-extrabold text-foreground">{t('noMatchTitle')}</p>
            <p className="mt-1 text-sm text-foreground">{t('noMatchBody')}</p>
          </div>
        </div>
      ) : null}
      {candidates.length > 0 ? (
        <div className="rounded-xl border-2 border-warning bg-warning-surface p-4">
          <p className="text-sm font-bold text-foreground">{t('candidatesTitle')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {candidates.map((c) => (
              <button
                key={c.candidate_token}
                type="button"
                disabled={identify.isPending}
                onClick={() => post('confirm', { candidate_token: c.candidate_token })}
                className="min-h-12 rounded-xl border border-border bg-card px-4 py-2 text-sm font-bold text-foreground hover:border-destructive"
              >
                {t(`sex.${c.sex === 'male' || c.sex === 'female' ? c.sex : 'unknown'}`)} ·{' '}
                <bdi className="clinical-num">{c.age_band}</bdi> {t('years')}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {mode === 'face' ? (
        <WidgetBoundary><FaceMeshScanner
          emergency
          facing="environment"
          hint={identify.isPending ? t('analysing') : t('cameraHint')}
          busy={identify.isPending}
          phase={identify.isPending ? 'capturing' : 'searching'}
          onCaptureFrame={identifyFace}
        /></WidgetBoundary>
      ) : null}

      {mode === 'card' ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            post('card', { card_qr_payload: cardPayload.trim() });
          }}
        >
          <label htmlFor="er-card" className="text-sm font-semibold text-foreground">{t('cardPayloadLabel')}</label>
          <textarea id="er-card" rows={3} required dir="ltr" value={cardPayload} onChange={(e) => setCardPayload(e.target.value)} placeholder="SHEC1.eyJ..." className={FIELD} />
          <button type="submit" disabled={identify.isPending} className={SUBMIT}>{t('openSession')}</button>
        </form>
      ) : null}

      {mode === 'national_id' ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            post('manual', {
              id_document_type: idType,
              id_document_number: idType === 'national_id' ? normalizeNationalId(idNumber) : idNumber.trim(),
            });
          }}
        >
          <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
            <select aria-label={t('idLabel')} value={idType} onChange={(e) => setIdType(e.target.value as typeof idType)} className="min-h-12 rounded-xl sh-field sh-field-focus px-3 py-2 text-sm">
              <option value="national_id">{t('modeNationalId')}</option>
              <option value="passport">{t('passport')}</option>
            </select>
            <input
              required
              data-testid="er-id-number"
              aria-label={t('idLabel')}
              inputMode={idType === 'national_id' ? 'numeric' : 'text'}
              autoComplete="off"
              dir="ltr"
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value)}
              placeholder={idType === 'national_id' ? '2 YYMMDD GG SSSS K' : 'A12345678'}
              className={FIELD}
            />
          </div>
          {idType === 'national_id' ? <NationalIdFeedback value={idNumber} /> : null}
          <button type="submit" data-testid="er-id-submit" disabled={identify.isPending || invalidId} className={SUBMIT}>{t('openSession')}</button>
        </form>
      ) : null}
    </div>
  );
}
