'use client';

import { Activity, Building2, CalendarClock, Pill, ShieldCheck, Siren, Stethoscope, UserRound } from 'lucide-react';
import type { AppRole } from '@smarthealth/contracts';
import { useEffect, useRef, type CSSProperties } from 'react';
import { LogoMark } from '@/components/brand/Logo';
import { useMotionTier } from '@/lib/motion/tier';

/** The light of the scene follows the chosen role. Token names only, so every theme has its own shade. */
export const ROLE_LIGHT: Record<AppRole, string> = {
  patient: 'var(--primary)',
  doctor: 'var(--ai)',
  secretary: 'var(--info)',
  pharmacist: 'var(--success)',
  pharmacy_manager: 'var(--success)',
  pharmacy_staff: 'var(--success)',
  paramedic: 'var(--destructive)',
  admin: 'var(--warning)',
};
export const ROLE_ICON = { patient: UserRound, doctor: Stethoscope, secretary: CalendarClock, pharmacist: Pill, pharmacy_manager: Pill, pharmacy_staff: Pill, paramedic: Siren, admin: Building2 } as const;

const RUNGS = 14;

/**
 * Shield, health card, double helix and pulse, floating at different depths. It is drawn with CSS 3D transforms, which
 * every phone's graphics chip handles without WebGL. It leans towards the mouse, or with the phone in the hand.
 * With "reduce motion" or Senior Comfort it is a still picture.
 */
export function MedicalScene({ role, compact = false }: { role: AppRole; compact?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const still = useMotionTier() === 'C';
  const Icon = ROLE_ICON[role];

  useEffect(() => {
    const el = box.current;
    if (!el || still) return;
    let frame = 0;
    const lean = (x: number, y: number) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.setProperty('--ry', `${Math.max(-1, Math.min(1, x)) * 16}deg`);
        el.style.setProperty('--rx', `${Math.max(-1, Math.min(1, y)) * -12}deg`);
      });
    };
    const onPointer = (e: PointerEvent) => lean((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma !== null && e.beta !== null) lean(e.gamma / 35, (e.beta - 45) / 35);
    };
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('deviceorientation', onTilt);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('deviceorientation', onTilt);
    };
  }, [still]);

  return (
    <div
      ref={box}
      aria-hidden="true"
      data-testid="medical-scene"
      data-role={role}
      data-still={still}
      className={`sh-scene relative mx-auto w-full ${compact ? 'h-44 max-w-sm overflow-hidden' : 'h-[26rem] max-w-lg'}`}
      style={{ '--light': ROLE_LIGHT[role] } as CSSProperties}
    >
      <div className={compact ? 'sh-scene-small absolute start-1/2 top-1/2 h-[26rem] w-[32rem]' : 'absolute inset-0'}>
      <div className="sh-scene-world absolute inset-0">
        <div className="sh-scene-glow absolute inset-[12%] rounded-full" />
        <div className="sh-helix absolute start-[6%] top-1/2">
          {Array.from({ length: RUNGS }, (_, i) => (
            <span key={i} style={{ '--i': i } as CSSProperties}><i /><b /></span>
          ))}
        </div>
        <div className="sh-scene-shield absolute start-1/2 top-1/2">
          <span className="sh-scene-ring" />
          <span className="sh-scene-ring" />
          <LogoMark size={150} className="relative drop-shadow-2xl" />
        </div>
        <div className="sh-scene-card sh-scene-id absolute flex flex-col justify-between rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <Icon className="h-7 w-7" />
            <span dir="ltr" className="clinical-num text-xl font-extrabold">O+</span>
          </div>
          <div className="space-y-1.5">
            <span className="block h-2 w-3/4 rounded-full bg-foreground/50" />
            <span className="block h-2 w-1/2 rounded-full bg-foreground/25" />
          </div>
        </div>
        <div className="sh-scene-card sh-scene-pulse absolute flex items-center gap-3 rounded-2xl px-4 py-3">
          <Activity className="h-6 w-6" />
          <svg viewBox="0 0 120 32" className="h-8 w-28" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path pathLength={100} d="M0 16h24l5-7 6 7h12l5 6 7-19 7 26 6-13h14l5-6 5 6h24" />
          </svg>
        </div>
        <div className="sh-scene-card sh-scene-check absolute flex h-14 w-14 items-center justify-center rounded-2xl">
          <ShieldCheck className="h-7 w-7" />
        </div>
      </div>
      </div>
    </div>
  );
}
