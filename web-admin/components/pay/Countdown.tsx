'use client';

import { Timer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Chip } from '@/components/care/ui';
import { defineText, useText } from '@/lib/i18n/text';

const TEXT = defineText({ left: 'فاضل', over: 'الوقت خلص' }, { left: 'Time left', over: 'Time is over' });

/** Time left until `until`. Read out to a screen reader once, not every second. */
export function Countdown({ until, onOver }: { until: string; onOver?: () => void }) {
  const t = useText(TEXT);
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.floor((Date.parse(until) - now) / 1000));
  useEffect(() => {
    if (left === 0) return onOver?.();
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [left === 0]);
  const [h, m, s] = [Math.floor(left / 3600), Math.floor((left % 3600) / 60), left % 60];
  const two = (n: number) => String(n).padStart(2, '0');
  return (
    <Chip tone={left < 300 ? 'bad' : 'warn'} testId="countdown">
      <Timer className="h-3.5 w-3.5" aria-hidden="true" />
      {left === 0 ? t.over : <>{t.left} <span dir="ltr" className="clinical-num">{h ? `${h}:${two(m)}` : m}:{two(s)}</span></>}
    </Chip>
  );
}
