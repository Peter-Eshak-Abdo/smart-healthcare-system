'use client';

import * as motion from 'motion/react-m';
import { Decoration } from '@/components/three/Decoration';
import { useMotionTier } from '@/lib/motion/tier';

export type AiOrbState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'guidance'
  | 'urgent'
  | 'emergency'
  | 'unavailable';

const TINT: Record<AiOrbState, string> = {
  idle: 'var(--primary)',
  listening: 'var(--info)',
  thinking: 'var(--ai)',
  guidance: 'var(--success)',
  urgent: 'var(--warning)',
  emergency: 'var(--destructive)',
  unavailable: 'var(--muted-foreground)',
};

const PERIOD: Record<AiOrbState, number> = {
  idle: 4.2,
  listening: 1.8,
  thinking: 1.5,
  guidance: 3.2,
  urgent: 0.9,
  emergency: 0.7,
  unavailable: 6,
};

/**
 * Living AI orb: a glowing sphere whose colour cross-fades between seven moods, with organic drifting
 * blobs and a soft bloom. Reduced Motion / Emergency tier / `unavailable` render a still frame.
 */
export function AiOrb3D({
  state = 'idle',
  size = 96,
  label,
}: {
  state?: AiOrbState;
  size?: number;
  label?: string;
}) {
  const tier = useMotionTier({ isEmergency: state === 'emergency' });
  const still = tier === 'C' || tier === 'E' || state === 'unavailable';
  const tint = TINT[state];
  const period = PERIOD[state];
  const pulse = state === 'urgent' || state === 'emergency';

  return (
    <Decoration>
      <div
        role="img"
        aria-label={label ?? `AI assistant ${state}`}
        className="relative shrink-0"
        style={{ width: size, height: size }}
      >
        {/* bloom */}
        <motion.div
          aria-hidden="true"
          className="absolute inset-[-28%] rounded-full blur-2xl"
          style={{ background: tint, opacity: state === 'unavailable' ? 0.12 : 0.35, transition: 'background 600ms' }}
          animate={still ? {} : { scale: pulse ? [1, 1.12, 1] : [1, 1.05, 1] }}
          transition={{ duration: period, repeat: Infinity, ease: 'easeInOut' }}
        />
        {/* listening ripples */}
        {state === 'listening' && !still
          ? [0, 1, 2].map((i) => (
              <motion.span
                key={i}
                aria-hidden="true"
                className="absolute inset-0 rounded-full border-2"
                style={{ borderColor: tint }}
                initial={{ scale: 1, opacity: 0.5 }}
                animate={{ scale: 1.55, opacity: 0 }}
                transition={{ duration: period, repeat: Infinity, delay: (i * period) / 3, ease: 'easeOut' }}
              />
            ))
          : null}
        {/* body */}
        <motion.div
          className="absolute inset-0 overflow-hidden rounded-full"
          style={{
            background: `radial-gradient(circle at 32% 28%, color-mix(in srgb, ${tint} 40%, white), ${tint} 55%, color-mix(in srgb, ${tint} 55%, black))`,
            transition: 'background 600ms',
          }}
          animate={still ? {} : { scale: pulse ? [1, 1.07, 1] : [1, 1.035, 1] }}
          transition={{ duration: period, repeat: Infinity, ease: 'easeInOut' }}
        >
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              aria-hidden="true"
              className="absolute rounded-full blur-xl"
              style={{
                width: '60%',
                height: '60%',
                left: `${10 + i * 14}%`,
                top: `${12 + i * 12}%`,
                background: 'color-mix(in srgb, white 45%, transparent)',
                opacity: 0.35,
              }}
              animate={
                still
                  ? {}
                  : { x: ['0%', `${i % 2 ? -30 : 30}%`, '0%'], y: ['0%', `${i % 2 ? 24 : -24}%`, '0%'] }
              }
              transition={{ duration: period * (state === 'thinking' ? 1.2 : 2.4), repeat: Infinity, ease: 'easeInOut', delay: i * 0.3 }}
            />
          ))}
          <span
            aria-hidden="true"
            className="absolute rounded-full bg-white/60 blur-[3px]"
            style={{ width: '14%', height: '14%', left: '24%', top: '20%' }}
          />
        </motion.div>
        {state === 'unavailable' ? (
          <span
            aria-hidden="true"
            className="absolute inset-[-10%] rounded-full border-2 border-dashed border-muted-foreground/60"
          />
        ) : null}
      </div>
    </Decoration>
  );
}
