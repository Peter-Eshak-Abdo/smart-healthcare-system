'use client';

import { useEffect, useRef, useState } from 'react';

function fmt(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Circular timer for the 10-minute pickup QR and the 15-minute dispensing context. The arc drains,
 * turns amber for the last minute and red at zero; `onExpired` fires once. Presentation only.
 */
export function CountdownRing({
  totalSeconds,
  remainingSeconds,
  size = 96,
  label,
  onExpired,
}: {
  totalSeconds: number;
  remainingSeconds?: number;
  size?: number;
  label?: string;
  onExpired?: () => void;
}) {
  const [left, setLeft] = useState(remainingSeconds ?? totalSeconds);
  const firedRef = useRef(false);

  useEffect(() => {
    const id = window.setInterval(() => setLeft((v) => Math.max(0, v - 1)), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (left <= 0 && !firedRef.current) {
      firedRef.current = true;
      onExpired?.();
    }
  }, [left, onExpired]);

  const expired = left <= 0;
  const warning = !expired && left <= 60;
  const tint = expired ? 'var(--destructive)' : warning ? 'var(--warning)' : 'var(--primary)';
  const stroke = size * 0.08;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const progress = totalSeconds > 0 ? Math.min(1, left / totalSeconds) : 0;

  return (
    <div
      role="timer"
      aria-label={`${label ?? ''} ${fmt(left)}`}
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tint}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
          style={{ transition: 'stroke-dashoffset 900ms linear, stroke 400ms' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          dir="ltr"
          className="clinical-num font-extrabold"
          style={{ color: tint, fontSize: size * 0.24, fontFamily: 'var(--sh-font-mono)' }}
        >
          {fmt(left)}
        </span>
        {label ? (
          <span className="text-muted-foreground" style={{ fontSize: size * 0.11 }}>
            {label}
          </span>
        ) : null}
      </div>
    </div>
  );
}
