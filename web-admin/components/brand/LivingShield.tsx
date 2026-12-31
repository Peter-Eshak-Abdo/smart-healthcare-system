'use client';

import * as motion from 'motion/react-m';
import { LogoMark } from '@/components/brand/Logo';
import { Decoration } from '@/components/three/Decoration';
import { useMotionTier } from '@/lib/motion/tier';

/** Brand shield with a slow heartbeat: an expanding ring and an ECG line that draws itself. */
export function LivingShield({ size = 72 }: { size?: number }) {
  const still = useMotionTier() === 'C';
  return (
    <Decoration>
      <div className="flex items-center gap-4" aria-hidden="true">
        <div className="relative flex items-center justify-center" style={{ width: size + 28, height: size + 28 }}>
          {!still ? (
            <motion.span
              className="absolute rounded-full border-2 border-brand-cyan"
              style={{ width: size, height: size }}
              initial={{ scale: 1, opacity: 0.55 }}
              animate={{ scale: 1.5, opacity: 0 }}
              transition={{ duration: 2.6, repeat: Infinity, ease: 'easeOut' }}
            />
          ) : null}
          <motion.div
            animate={still ? {} : { scale: [1, 1.06, 1] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
          >
            <LogoMark variant="dark" size={size} />
          </motion.div>
        </div>
        <svg viewBox="0 0 240 48" className="h-11 w-48 text-info" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <motion.path
            d="M0 24 H40 L48 16 L56 24 H80 L88 32 L98 4 L108 44 L116 24 H150 L158 16 L166 24 H190 L198 32 L208 6 L218 42 L226 24 H240"
            initial={{ pathLength: 0, opacity: 0.2 }}
            animate={still ? { pathLength: 1, opacity: 0.9 } : { pathLength: [0, 1, 1], opacity: [0.2, 1, 0.2] }}
            transition={{ duration: 2.6, repeat: still ? 0 : Infinity, ease: 'easeInOut' }}
          />
        </svg>
      </div>
    </Decoration>
  );
}
