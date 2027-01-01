'use client';

import { Beat } from '@/components/skeletons/HoloSkeleton';
import { Camera, CameraOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { FaceMeshOverlay, type ScanPhase } from '@/components/three/FaceMeshOverlay';
import { useCamera } from '@/lib/vision/camera';
import { cn } from '@/lib/utils';

/** Camera preview with one capture button. `facing` is the back camera when photographing someone else. */
export function FaceMeshScanner({
  hint,
  onCaptureFrame,
  phase = 'searching',
  emergency = false,
  facing = 'user',
  busy = false,
}: {
  hint: string;
  onCaptureFrame: (blob: Blob) => void;
  phase?: ScanPhase;
  emergency?: boolean;
  facing?: 'user' | 'environment';
  busy?: boolean;
}) {
  const t = useTranslations('camera');
  const { videoRef, status, capture } = useCamera(facing);
  const unavailable = status === 'unavailable';

  const shoot = async () => {
    const blob = await capture();
    if (blob) onCaptureFrame(blob);
  };

  return (
    <div className="relative flex flex-col items-center gap-3 sh-glass rounded-2xl p-4">
      <div className="relative h-56 w-56 overflow-hidden rounded-full border-2 border-primary bg-muted">
        {unavailable ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted-foreground" role="status">
            <CameraOff className="h-6 w-6" aria-hidden="true" />
            <span>{t('unavailable')}</span>
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={cn('h-full w-full object-cover', facing === 'user' && '-scale-x-100')}
          />
        )}
        <FaceMeshOverlay phase={unavailable ? 'failed' : phase} size={224} emergency={emergency} />
      </div>
      <p className="text-center text-sm font-medium text-foreground">{hint}</p>
      {!unavailable ? (
        <button
          type="button"
          data-testid="face-capture"
          onClick={() => void shoot()}
          disabled={busy || status !== 'ready'}
          className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          {busy ? (
            <Beat className="h-4 w-4" />
          ) : (
            <Camera className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{t('capture')}</span>
        </button>
      ) : null}
    </div>
  );
}
