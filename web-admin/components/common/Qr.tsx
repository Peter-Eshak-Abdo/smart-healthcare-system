'use client';

import { useEffect, useState } from 'react';

/** A QR code on white. The library that draws it is loaded only where a code is shown. */
export function Qr({ value, size, label, testId }: { value: string; size: number; label: string; testId?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let here = true;
    void import('qrcode').then(({ default: q }) => q.toDataURL(value, { margin: 1, width: size * 2 })).then((url) => here && setSrc(url));
    return () => {
      here = false;
    };
  }, [value, size]);
  return src ? <img data-testid={testId} src={src} width={size} height={size} alt={label} className="rounded-lg bg-white" /> : <span style={{ width: size, height: size }} className="inline-block rounded-lg bg-muted" />;
}
