'use client';

import { useQuery } from '@tanstack/react-query';
import { animate, useMotionValue, useTransform, motion } from 'motion/react';
import { Link2, Link2Off, Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { apiFetch } from '@/lib/api/client';
import { detectMotionTier } from '@/lib/motion/tier';

/** KPI number that counts up from 0 on mount (instant under Reduced Motion). */
export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = '',
}: {
  value: number;
  decimals?: number;
  suffix?: string;
}) {
  const mv = useMotionValue(detectMotionTier() === 'C' ? value : 0);
  const text = useTransform(mv, (v) => `${v.toFixed(decimals)}${suffix}`);
  useEffect(() => {
    if (detectMotionTier() === 'C') {
      mv.set(value);
      return;
    }
    const controls = animate(mv, value, { duration: 0.9, ease: [0.2, 0, 0, 1] });
    return () => controls.stop();
  }, [mv, value]);
  return <motion.span>{text}</motion.span>;
}

/** Radial gauge (0..1) used for the AI cache-hit rate. */
export function RadialGauge({ value, label }: { value: number; label: string }) {
  const pct = Math.max(0, Math.min(1, value));
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-3">
      <svg width="84" height="84" viewBox="0 0 84 84" className="-rotate-90" role="img" aria-label={`${label} ${(pct * 100).toFixed(1)}%`}>
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--border)" strokeWidth="9" />
        <motion.circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          stroke="var(--success)"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ duration: 0.9, ease: [0.2, 0, 0, 1] }}
        />
      </svg>
      <div>
        <p className="clinical-num text-2xl font-extrabold text-success">{(pct * 100).toFixed(1)}%</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

interface AuditIntegrity {
  status: 'ok' | 'broken';
  verified_at: string;
  broken_at_event_id: string | null;
}

/**
 * Cryptographic audit hash-chain indicator. Reads the existing `GET /v1/admin/audit-integrity`; a
 * broken chain is a critical alert (icon + text + colour), never colour alone.
 */
export function AuditChainBadge({ locale }: { locale: 'ar' | 'en' }) {
  const isEn = locale === 'en';
  const q = useQuery({
    queryKey: ['admin-audit-integrity'],
    queryFn: () => apiFetch<AuditIntegrity>('/v1/admin/audit-integrity', { locale }),
    refetchInterval: 5 * 60_000,
  });

  if (q.isLoading) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        {isEn ? 'Verifying audit chain…' : 'جاري فحص سجل المراجعة…'}
      </span>
    );
  }
  if (q.isError || !q.data) return null;

  const broken = q.data.status === 'broken';
  return (
    <span
      role={broken ? 'alert' : 'status'}
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ${
        broken ? 'bg-destructive text-destructive-foreground' : 'bg-success-surface text-success'
      }`}
    >
      {broken ? <Link2Off className="h-4 w-4" aria-hidden="true" /> : <Link2 className="h-4 w-4" aria-hidden="true" />}
      {broken
        ? isEn
          ? 'Audit chain BROKEN — investigate now'
          : 'سلسلة المراجعة مكسورة — راجع فوراً'
        : isEn
          ? 'Audit chain intact (SHA-256)'
          : 'سلسلة المراجعة سليمة (SHA-256)'}
    </span>
  );
}
