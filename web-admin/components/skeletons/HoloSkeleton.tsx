'use client';

import type { ReactNode } from 'react';
import { LogoMark } from '@/components/brand/Logo';
import { useCurrentRole } from '@/lib/auth/current-role';
import { cn } from '@/lib/utils';

/**
 * Loading states with the shape of what is coming: glass plates in depth with one heartbeat running across all of
 * them. Styles are in globals.css (`sh-holo-*`); with "reduce motion" the plates only fade.
 */
export type HoloShape = 'card' | 'list' | 'rx' | 'timeline' | 'stats' | 'chart' | 'chat' | 'form' | 'slots';

const Bar = ({ className }: { className?: string }) => <span className={cn('sh-holo-bar block h-3 rounded-full', className)} />;
const Plate = ({ className, children }: { className?: string; children?: ReactNode }) => (
  <div className={cn('sh-holo-plate relative overflow-hidden rounded-2xl p-4', className)}>{children}</div>
);
const many = (n: number, draw: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => draw(i));

/** The heartbeat. Every loader on the page shares one animation, so all of them beat together. */
function Heartbeat() {
  return (
    <svg viewBox="0 0 240 48" preserveAspectRatio="none" className="sh-holo-ecg pointer-events-none absolute inset-x-0 top-1/2 h-12 w-full -translate-y-1/2" fill="none">
      <path pathLength={100} d="M0 24 H40 L48 16 L56 24 H80 L88 32 L98 4 L108 44 L116 24 H150 L158 16 L166 24 H190 L198 32 L208 6 L218 42 L226 24 H240" />
    </svg>
  );
}

const SHAPES: Record<HoloShape, (rows: number) => ReactNode> = {
  card: () => (
    <Plate className="aspect-[1.7] max-h-56 w-full max-w-md">
      <div className="flex h-full flex-col justify-between">
        <div className="flex items-center justify-between"><Bar className="w-1/3" /><span className="sh-holo-bar h-9 w-12 rounded-lg" /></div>
        <div className="space-y-2.5"><Bar className="h-4 w-2/3" /><Bar className="w-1/2" /></div>
        <div className="flex gap-2"><Bar className="h-6 w-20" /><Bar className="h-6 w-16" /></div>
      </div>
    </Plate>
  ),
  list: (rows) => many(rows, (i) => (
    <Plate key={i} className="flex items-center gap-3">
      <span className="sh-holo-bar h-10 w-10 shrink-0 rounded-xl" />
      <div className="flex-1 space-y-2"><Bar className="w-2/5" /><Bar className="h-2.5 w-3/5" /></div>
    </Plate>
  )),
  rx: (rows) => many(rows, (i) => (
    <Plate key={i} className="space-y-3">
      <div className="flex items-center justify-between"><Bar className="h-4 w-1/3" /><Bar className="h-6 w-20" /></div>
      <Bar className="w-4/5" /><Bar className="w-3/5" />
      <div className="flex gap-2"><span className="sh-holo-bar h-10 w-28 rounded-xl" /><span className="sh-holo-bar h-10 w-10 rounded-xl" /></div>
    </Plate>
  )),
  timeline: (rows) => many(rows, (i) => (
    <div key={i} className="flex gap-3">
      <span className="sh-holo-bar mt-4 h-4 w-4 shrink-0 rounded-full" />
      <Plate className="flex-1 space-y-2"><Bar className="w-1/4" /><Bar className="h-4 w-2/3" /><Bar className="w-1/2" /></Plate>
    </div>
  )),
  stats: (rows) => (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {many(Math.max(rows, 4), (i) => <Plate key={i} className="space-y-3"><Bar className="w-1/2" /><Bar className="h-7 w-2/3" /></Plate>)}
    </div>
  ),
  chart: () => (
    <Plate className="flex h-52 items-end gap-2">
      {[45, 70, 55, 85, 60, 95, 75].map((h) => <span key={h} className="sh-holo-bar flex-1 rounded-t-lg" style={{ height: `${h}%` }} />)}
    </Plate>
  ),
  chat: () => (
    <div className="space-y-3">
      <Plate className="w-3/5 space-y-2"><Bar className="w-4/5" /><Bar className="w-3/5" /></Plate>
      <Plate className="ms-auto w-2/5"><Bar /></Plate>
      <Plate className="w-3/4 space-y-2"><Bar /><Bar className="w-5/6" /><Bar className="w-1/2" /></Plate>
    </div>
  ),
  form: () => (
    <Plate className="space-y-5">
      {many(3, (i) => <div key={i} className="space-y-2"><Bar className="w-1/4" /><span className="sh-holo-bar block h-11 rounded-xl" /></div>)}
    </Plate>
  ),
  slots: () => (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{many(8, (i) => <Plate key={i} className="h-12" />)}</div>
  ),
};

export function HoloLoader({ shape = 'list', rows = 3, className }: { shape?: HoloShape; rows?: number; className?: string }) {
  return (
    <div data-testid="holo-loader" data-shape={shape} aria-busy="true" className={cn('sh-holo-stage relative', className)}>
      <div aria-hidden="true" className="space-y-3">{SHAPES[shape](rows)}</div>
      <span aria-hidden="true"><Heartbeat /></span>
    </div>
  );
}

/** A whole portal page before its first answer: title strip, figures, and two columns. */
export function HoloPage() {
  const role = useCurrentRole();
  return (
    <div className="mx-auto max-w-6xl space-y-5" data-testid="holo-page">
      <div className="flex justify-center"><LogoMark size={56} role={role ?? undefined} className="sh-float" /></div>
      <HoloLoader shape="stats" />
      <div className="grid gap-5 lg:grid-cols-2"><HoloLoader shape="rx" rows={2} /><HoloLoader shape="timeline" /></div>
    </div>
  );
}

/** Inside a button or a line of text: a small beating pulse in place of the turning wheel. */
export function Beat({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-testid="beat" className={cn('sh-beat h-4 w-4 shrink-0', className)}>
      <path pathLength={100} d="M2 12h4l2-5 4 11 3-8 1.5 2H22" />
    </svg>
  );
}
