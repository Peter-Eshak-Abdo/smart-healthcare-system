'use client';

import { AlertTriangle, Camera, ImageUp, Loader2 } from 'lucide-react';
import { useLocale } from 'next-intl';
import { useRef, useState } from 'react';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { SmartVisionScanner, type VisionMode } from '@/components/three/SmartVisionScanner';
import { apiFetch } from '@/lib/api/client';
import { compressImage } from '@/lib/vision/compress';
import { VisionResult } from './VisionResult';

const ENDPOINT: Record<VisionMode, string> = {
  lab: '/v1/ai/vision/lab-report',
  paperRx: '/v1/ai/vision/prescription-ocr',
  medicineBox: '/v1/ai/vision/medicine-box',
};

export default function PatientScannerPage() {
  const ar = useLocale() !== 'en';
  const [mode, setMode] = useState<VisionMode>('lab');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const hint =
    mode === 'lab'
      ? ar ? 'حطّ ورقة التحليل جوّه الإطار وخلّي الإضاءة كويسة.' : 'Place the lab report inside the frame in good light.'
      : mode === 'paperRx'
        ? ar ? 'صوّر الروشتة كلها من فوق من غير ظل.' : 'Capture the whole prescription from above, no shadows.'
        : ar ? 'وجّه الكاميرا على اسم الدواء والتركيز على العلبة.' : 'Point at the medicine name and strength on the box.';

  async function onFile(file: File | undefined) {
    if (!file || busy) return;
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      // Max 1024 px / quality 0.72 on the device — the API caps uploads at 1.5 MB.
      const blob = await compressImage(file, 1024, 0.72);
      const form = new FormData();
      form.set('locale', ar ? 'ar' : 'en');
      form.set('image', blob, 'scan.jpg');
      const out = await apiFetch<Record<string, unknown>>(ENDPOINT[mode], {
        method: 'POST',
        formData: form,
        idempotencyKey: `vision-${crypto.randomUUID()}`,
      });
      setResult(out);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      if (cameraRef.current) cameraRef.current.value = '';
      if (galleryRef.current) galleryRef.current.value = '';
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">{ar ? 'الماسح الذكي' : 'Smart scanner'}</h1>
      <SmartVisionScanner
        mode={mode}
        arabic={ar}
        onModeChange={(m) => {
          if (busy) return;
          setMode(m);
          setResult(null);
          setError(null);
        }}
      >
        {busy ? (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3" role="status">
            <Loader2 className="h-10 w-10 animate-spin text-primary" aria-hidden="true" />
            <span className="font-semibold">{ar ? 'بنحلّل الصورة…' : 'Analysing the photo…'}</span>
          </div>
        ) : null}
      </SmartVisionScanner>
      <p className="text-base">{hint}</p>

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        data-testid="vision-camera-input"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        data-testid="vision-gallery-input"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      <div className="grid gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => cameraRef.current?.click()}
          className="inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-primary px-4 font-bold text-primary-foreground disabled:opacity-60"
        >
          <Camera className="h-5 w-5" aria-hidden="true" />
          {ar ? 'صوّر' : 'Capture'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => galleryRef.current?.click()}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border px-4 font-semibold disabled:opacity-60"
        >
          <ImageUp className="h-5 w-5" aria-hidden="true" />
          {ar ? 'اختار من المعرض' : 'Choose from gallery'}
        </button>
      </div>

      {error ? <ProblemAlert error={error} onRetry={() => setError(null)} /> : null}
      {result ? <VisionResult mode={mode} data={result} arabic={ar} /> : null}

      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {ar
          ? 'النتيجة للاستئناس فقط ومش بديل عن رأي الدكتور أو الصيدلي.'
          : 'Results are informational only, not a substitute for your doctor or pharmacist.'}
      </p>
    </div>
  );
}
