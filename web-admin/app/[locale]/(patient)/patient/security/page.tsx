'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fingerprint, ScanFace, Sparkles, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { FaceEnrolment } from '@/components/patient/FaceEnrolment';
import { useFormat } from '@/components/patient/patient-api';
import { useConfirmPassword, useStepUp } from '@/components/patient/StepUpProvider';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { SignIns } from '@/components/profile/SignIns';
import { apiFetch } from '@/lib/api/client';
import { ApiRequestError } from '@/lib/api/errors';
import { addPasskey, listPasskeys, passkeysAvailable, removePasskey } from '@/lib/auth/passkeys';
import { StepUpCancelledError } from '@/lib/auth/step-up';

interface FaceStatus {
  enrolled: boolean;
  enrolled_at: string | null;
  needs_reenrolment: boolean;
}

const PRIMARY =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60';
const DANGER =
  'inline-flex min-h-11 items-center gap-2 rounded-xl border border-destructive/50 px-4 py-2 text-sm font-semibold text-destructive hover:bg-danger-surface disabled:opacity-60';

/** Dismissing a prompt is a choice, not an error to show. */
const isCancelled = (e: unknown) =>
  e instanceof StepUpCancelledError || (e instanceof Error && e.name === 'NotAllowedError');

function Passkeys() {
  const t = useTranslations('patientPortal.security');
  const { date } = useFormat();
  const qc = useQueryClient();
  const confirmPassword = useConfirmPassword();
  const supported = useQuery({ queryKey: ['passkey-support'], queryFn: passkeysAvailable });
  const passkeys = useQuery({ queryKey: ['passkeys'], queryFn: listPasskeys });
  const refresh = () => qc.invalidateQueries({ queryKey: ['passkeys'] });

  const add = useMutation({
    mutationFn: async () => {
      try {
        return await addPasskey(t('passkeyLabel'));
      } catch (e) {
        // Adding a way to sign needs a recent sign-in: ask for the password once, then retry.
        if (!(e instanceof ApiRequestError) || e.problem.code !== 'AUTH_STEP_UP_REQUIRED') throw e;
        await confirmPassword();
        return addPasskey(t('passkeyLabel'));
      }
    },
    onSuccess: refresh,
  });
  const remove = useMutation({ mutationFn: removePasskey, onSuccess: refresh });
  const error = [add.error, remove.error, passkeys.error].find((e) => e && !isCancelled(e));

  return (
    <Section icon={Fingerprint} title={t('passkeys')} testId="passkeys">
      <p className="mb-4 text-sm leading-7 text-muted-foreground">{t('passkeysHint')}</p>
      {error ? <ProblemAlert error={error} className="mb-4" /> : null}
      {passkeys.isLoading ? <SkeletonRows rows={1} /> : null}
      {passkeys.data?.length === 0 ? <Muted>{t('noPasskeys')}</Muted> : null}
      <ul className="space-y-2">
        {passkeys.data?.map((p) => (
          <li key={p.id} data-testid="passkey" className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-background p-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-foreground">{p.label}</p>
              <p className="text-xs text-muted-foreground">
                {p.last_used_at
                  ? t('lastUsed', { date: date(p.last_used_at) })
                  : t('addedOn', { date: date(p.created_at) })}
              </p>
            </div>
            <button type="button" className={DANGER} disabled={remove.isPending} onClick={() => remove.mutate(p.id)}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t('remove')}
            </button>
          </li>
        ))}
      </ul>
      {supported.data === false ? (
        <p className="mt-4 text-sm text-warning">{t('unsupported')}</p>
      ) : (
        <button type="button" data-testid="passkey-add" className={`${PRIMARY} mt-4`} disabled={add.isPending || !supported.data} onClick={() => add.mutate()}>
          <Fingerprint className="h-4 w-4" aria-hidden="true" />
          {t('addPasskey')}
        </button>
      )}
      <p role="status" className="mt-3 min-h-5 text-sm font-semibold text-success">
        {add.isSuccess ? t('passkeyAdded') : null}
      </p>
    </Section>
  );
}

function EmergencyFace() {
  const t = useTranslations('patientPortal.security');
  const { date } = useFormat();
  const qc = useQueryClient();
  const stepUp = useStepUp();
  const [agreed, setAgreed] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const status = useQuery({
    queryKey: ['face-status'],
    queryFn: () => apiFetch<FaceStatus>('/v1/patients/me/biometrics/face'),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['face-status'] });

  const consent = useMutation({
    mutationFn: () =>
      apiFetch('/v1/patients/me/consents', {
        method: 'POST',
        body: { type: 'biometric_face', version: '1.0', granted: true },
      }),
    onSuccess: () => {
      setMessage(null);
      setCapturing(true);
    },
  });
  const erase = useMutation({
    mutationFn: async () =>
      apiFetch('/v1/patients/me/biometrics/face', {
        method: 'DELETE',
        headers: { 'X-Step-Up-Token': await stepUp('biometric_delete') },
      }),
    onSuccess: () => {
      setAgreed(false);
      setMessage(t('deleted'));
      void refresh();
    },
  });
  const error = [consent.error, erase.error, status.error].find((e) => e && !isCancelled(e));
  const enrolled = status.data?.enrolled ?? false;

  return (
    <Section icon={ScanFace} title={t('face')} testId="emergency-face">
      <p className="mb-4 text-sm leading-7 text-muted-foreground">{t('faceHint')}</p>
      {error ? <ProblemAlert error={error} className="mb-4" /> : null}
      {status.isLoading ? <SkeletonRows rows={1} /> : null}
      {status.data ? (
        <p data-testid="face-status" data-enrolled={enrolled} className={`mb-4 text-sm font-bold ${enrolled ? 'text-success' : 'text-foreground'}`}>
          {enrolled
            ? t('enrolled', { date: date(status.data.enrolled_at) })
            : status.data.needs_reenrolment
              ? t('reenrol')
              : t('notEnrolled')}
        </p>
      ) : null}
      {capturing ? (
        <FaceEnrolment
          onDone={() => {
            setCapturing(false);
            setMessage(t('done'));
            void refresh();
          }}
        />
      ) : (
        <div className="space-y-4">
          <label className="flex items-start gap-3 text-sm leading-7 text-foreground">
            <input type="checkbox" data-testid="face-consent" className="mt-1.5 h-5 w-5 shrink-0" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            {t('consent')}
          </label>
          <div className="flex flex-wrap gap-3">
            <button type="button" data-testid="face-setup" className={PRIMARY} disabled={!agreed || consent.isPending} onClick={() => consent.mutate()}>
              {t(enrolled ? 'again' : 'start')}
            </button>
            {enrolled || status.data?.needs_reenrolment ? (
              <button type="button" data-testid="face-delete" className={DANGER} disabled={erase.isPending} onClick={() => erase.mutate()}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {t('deleteFace')}
              </button>
            ) : null}
          </div>
        </div>
      )}
      <p role="status" className="mt-3 min-h-5 text-sm font-semibold text-success">{message}</p>
    </Section>
  );
}

/** Withdrawing has to be as easy as agreeing, so one button takes back both AI consents. */
function AiConsent() {
  const t = useTranslations('patientPortal.security');
  const stop = useMutation({
    mutationFn: () =>
      Promise.all(
        ['ai_assistant', 'ai_vision'].map((type) =>
          apiFetch('/v1/patients/me/consents', { method: 'POST', body: { type, version: '1.0', granted: false } }),
        ),
      ),
  });
  return (
    <Section icon={Sparkles} title={t('ai')} testId="ai-consent">
      <p className="mb-4 text-sm leading-7 text-muted-foreground">{t('aiHint')}</p>
      {stop.error ? <ProblemAlert error={stop.error} className="mb-4" /> : null}
      <button type="button" data-testid="ai-stop" className={DANGER} disabled={stop.isPending} onClick={() => stop.mutate()}>
        {t('aiStop')}
      </button>
      <p role="status" className="mt-3 min-h-5 text-sm font-semibold text-success">{stop.isSuccess ? t('aiStopped') : null}</p>
    </Section>
  );
}

export default function PatientSecurityPage() {
  return (
    <div className="mx-auto grid max-w-5xl items-start gap-5 lg:grid-cols-2">
      <EmergencyFace />
      <Passkeys />
      <AiConsent />
      <SignIns />
    </div>
  );
}
