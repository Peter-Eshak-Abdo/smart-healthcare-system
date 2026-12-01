'use client';

import { useEffect, useRef } from 'react';
import { detectMotionTier } from '@/lib/motion/tier';

export type ScanPhase =
  | 'searching'
  | 'aligning'
  | 'aligned'
  | 'challenge'
  | 'capturing'
  | 'success'
  | 'failed'
  | 'locked';

const PHASE_VAR: Record<ScanPhase, string> = {
  searching: '--info',
  aligning: '--warning',
  aligned: '--success',
  challenge: '--ai',
  capturing: '--primary',
  success: '--success',
  failed: '--destructive',
  locked: '--destructive',
};

/**
 * Canvas 3D wireframe hemisphere with three counter-rotating depth rings and a capture sweep.
 * Drop it over a camera preview (or on its own). Reduced Motion / Emergency draw one still frame.
 */
export function FaceMeshOverlay({
  phase = 'searching',
  size = 224,
  emergency = false,
}: {
  phase?: ScanPhase;
  size?: number;
  emergency?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const tier = detectMotionTier({ isEmergency: emergency });
    const frozen = tier === 'C' || tier === 'E' || phase === 'success' || phase === 'failed' || phase === 'locked';
    const color =
      getComputedStyle(document.documentElement).getPropertyValue(PHASE_VAR[phase]).trim() || 'currentColor';
    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const t = frozen ? 0.2 : ((now - start) / 6000) % 1;
      const c = size / 2;
      const r = size * 0.36;
      ctx.clearRect(0, 0, size, size);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.55;
      const yaw = (frozen ? 0.35 : t * Math.PI * 2) * 0.3;
      const project = (lat: number, lon: number): [number, number] => {
        const x = Math.cos(lat) * Math.sin(lon + yaw);
        const y = -Math.sin(lat);
        const z = Math.cos(lat) * Math.cos(lon + yaw) + 2.4;
        const s = 2.4 / z;
        return [c + x * s * r, c + y * s * r];
      };
      for (let i = -3; i <= 4; i++) {
        ctx.beginPath();
        for (let k = 0; k <= 36; k++) {
          const [x, y] = project((i * Math.PI) / 9, -Math.PI / 2 + (k * Math.PI) / 36);
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      for (let j = 0; j < 9; j++) {
        ctx.beginPath();
        for (let k = -9; k <= 9; k++) {
          const [x, y] = project((k * Math.PI) / 20, -Math.PI / 2 + (j * Math.PI) / 8);
          if (k === -9) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // depth rings
      for (let i = 0; i < 3; i++) {
        const rr = r * (1.08 + i * 0.16);
        const a = (frozen ? 0.4 : t * Math.PI * 2) * (i % 2 === 0 ? 1 : -1) + i;
        ctx.save();
        ctx.translate(c, c);
        ctx.rotate(a);
        ctx.globalAlpha = 0.5 - i * 0.12;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, rr, (rr * (0.5 + 0.12 * i)), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      // capture sweep
      if (!frozen && (phase === 'searching' || phase === 'capturing' || phase === 'challenge')) {
        const y = c - r + ((Math.sin(t * Math.PI * 4) + 1) / 2) * r * 2;
        const g = ctx.createLinearGradient(0, y - 14, 0, y + 14);
        g.addColorStop(0, 'transparent');
        g.addColorStop(0.5, color);
        g.addColorStop(1, 'transparent');
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = g;
        ctx.fillRect(c - r * 1.15, y - 14, r * 2.3, 28);
      }
      // outer ring
      ctx.globalAlpha = 1;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      const solid = phase === 'aligned' || phase === 'success' || phase === 'failed' || phase === 'locked';
      if (solid) {
        ctx.beginPath();
        ctx.arc(c, c, size * 0.47, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        for (let i = 0; i < 40; i++) {
          ctx.beginPath();
          ctx.arc(c, c, size * 0.47, (i * Math.PI) / 20, (i * Math.PI) / 20 + Math.PI / 40);
          ctx.stroke();
        }
      }
      if (!frozen) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [phase, size, emergency]);

  return <canvas ref={ref} aria-hidden="true" style={{ width: size, height: size }} className="pointer-events-none absolute inset-0" />;
}
