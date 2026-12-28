'use client';

import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { FaceMeshOverlay } from '@/components/three/FaceMeshOverlay';
import { apiFetch } from '@/lib/api/client';
import { ApiRequestError } from '@/lib/api/errors';
import { useCamera } from '@/lib/vision/camera';

type Pose = 'look_straight' | 'turn_left' | 'turn_right';
const SECONDS_PER_POSE = 3;
const HINTS = ['move_closer', 'more_light', 'less_light', 'hold_still', 'look_straight'] as const;

/**
 * Takes one photo per requested pose. A countdown fires the shutter, because nobody can press a button
 * while looking away from the screen.
 */
export function FaceEnrolment({ onDone }: { onDone: () => void }) {
  const t = useTranslations('patientPortal.security');
  const tCamera = useTranslations('camera');
  const { videoRef, status, capture } = useCamera('user');
  const [challenge, setChallenge] = useState<{ id: string; poses: Pose[] } | null>(null);
  const [step, setStep] = useState(0);
  const [left, setLeft] = useState(SECONDS_PER_POSE);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const frames = useRef<Blob[]>([]);

  const begin = async () => {
    setError(null);
    try {
      const res = await apiFetch<{ challenge_id: string; sequence: Pose[] }>('/v1/biometric/challenge?purpose=enroll');
      frames.current = [];
      setStep(0);
      setLeft(SECONDS_PER_POSE);
      setChallenge({ id: res.challenge_id, poses: res.sequence });
    } catch (e) {
      setError(e);
    }
  };

  const send = useCallback(
    async (challengeId: string) => {
      setSending(true);
      const formData = new FormData();
      formData.append('challenge_id', challengeId);
      frames.current.forEach((blob, i) => formData.append('frames', blob, `pose-${i}.jpg`));
      try {
        await apiFetch('/v1/patients/me/biometrics/face', {
          method: 'POST',
          formData,
          idempotencyKey: crypto.randomUUID(),
        });
        onDone();
      } catch (e) {
        setError(e);
      } finally {
        frames.current = [];
        setChallenge(null);
        setSending(false);
      }
    },
    [onDone],
  );

  useEffect(() => {
    if (!challenge || sending) return;
    const timer = window.setTimeout(async () => {
      if (left > 1) {
        setLeft(left - 1);
        return;
      }
      const blob = await capture();
      if (blob) frames.current.push(blob);
      if (step + 1 < challenge.poses.length) {
        setStep(step + 1);
        setLeft(SECONDS_PER_POSE);
      } else {
        await send(challenge.id);
      }
    }, 1000);
    return () => window.clearTimeout(timer);
    // `capture` reads refs only, so it does not need to restart the countdown.
  }, [challenge, step, left, sending, send]);

  const pose = challenge?.poses[step];
  const detail = error instanceof ApiRequestError ? error.problem.detail : undefined;
  const hint = HINTS.find((h) => h === detail);

  if (status === 'unavailable') {
    return <p role="alert" className="text-sm text-warning">{tCamera('unavailable')}</p>;
  }
  return (
    <div className="flex flex-col items-center gap-4" data-testid="face-enrolment">
      <div className="relative h-56 w-56 overflow-hidden rounded-full border-2 border-primary bg-muted">
        <video ref={videoRef} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" />
        <FaceMeshOverlay phase={sending ? 'capturing' : pose ? 'challenge' : 'searching'} size={224} />
      </div>
      <div aria-live="assertive" className="min-h-16 text-center">
        {sending ? (
          <p className="inline-flex items-center gap-2 text-base font-bold text-foreground">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            {t('checking')}
          </p>
        ) : pose ? (
          <>
            <p className="text-lg font-extrabold text-foreground">{t(`pose.${pose}`)}</p>
            <p className="clinical-num text-sm text-muted-foreground">
              {t('step', { n: step + 1 })} · {left}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{t('getReady')}</p>
        )}
      </div>
      {hint ? (
        <p role="alert" className="text-sm font-semibold text-warning">{t(`hint.${hint}`)}</p>
      ) : error ? (
        <ProblemAlert error={error} className="w-full" />
      ) : null}
      {!challenge && !sending ? (
        <button
          type="button"
          data-testid="face-enrol-start"
          disabled={status !== 'ready'}
          onClick={() => void begin()}
          className="min-h-12 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
        >
          {t('start')}
        </button>
      ) : null}
    </div>
  );
}
