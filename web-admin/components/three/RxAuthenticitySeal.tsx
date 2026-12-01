'use client';

import { motion } from 'motion/react';
import { useId } from 'react';
import { detectMotionTier } from '@/lib/motion/tier';

export type RxSealState = 'verifying' | 'authentic' | 'offline' | 'failed' | 'grey';

const TINT: Record<RxSealState, string> = {
  verifying: 'var(--info)',
  authentic: 'var(--success)',
  offline: 'var(--warning)',
  failed: 'var(--destructive)',
  grey: 'var(--muted-foreground)',
};

function ringText(state: RxSealState, ar: boolean): string {
  switch (state) {
    case 'failed':
      return ar ? 'تزوير مشتبه فيه · لا تصرف · ' : 'SUSPECTED FORGERY · DO NOT DISPENSE · ';
    case 'offline':
      return ar ? 'أوفلاين · نسخة محفوظة · ' : 'OFFLINE · SAVED COPY · ';
    case 'verifying':
      return ar ? 'جاري التحقق من التوقيع · ' : 'VERIFYING SIGNATURE · ';
    default:
      return ar ? 'روشتة أصلية وموثّقة رقمياً · Ed25519 · ' : 'GENUINE · DIGITALLY SIGNED · Ed25519 · ';
  }
}

/**
 * Ed25519 authenticity seal: a rotating ring of text around a shield. Authentic / failed seals
 * "stamp" in with a spring bounce; a failed (forged) prescription also gets crimson cracks.
 * Presentation only: the signature check itself is unchanged.
 */
export function RxAuthenticitySeal({
  state,
  size = 150,
  arabic = true,
}: {
  state: RxSealState;
  size?: number;
  arabic?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const tint = TINT[state];
  const still = detectMotionTier() === 'C' || state === 'grey';
  const settled = state === 'authentic' || state === 'failed';

  return (
    <motion.div
      role="img"
      aria-label={`Prescription seal ${state}`}
      key={state}
      initial={settled ? { scale: 0.7, opacity: 0 } : false}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 14 }}
      className="relative inline-block"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 200 200" width={size} height={size}>
        <defs>
          <path id={`ring-${id}`} d="M 100,100 m -76,0 a 76,76 0 1,1 152,0 a 76,76 0 1,1 -152,0" />
          <radialGradient id={`wash-${id}`}>
            <stop offset="0%" stopColor={tint} stopOpacity="0.22" />
            <stop offset="100%" stopColor={tint} stopOpacity="0.04" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="98" fill="var(--card)" stroke={tint} strokeWidth="3" />
        <circle cx="100" cy="100" r="62" fill={`url(#wash-${id})`} stroke={tint} strokeOpacity="0.5" strokeWidth="2" />
        <motion.g
          style={{ transformOrigin: '100px 100px' }}
          animate={still ? {} : { rotate: 360 }}
          transition={{ duration: 24, repeat: Infinity, ease: 'linear' }}
        >
          <text fill={tint} fontSize="14" fontWeight="700" letterSpacing="1">
            <textPath href={`#ring-${id}`} startOffset="0">
              {ringText(state, arabic).repeat(2)}
            </textPath>
          </text>
        </motion.g>
        {/* shield */}
        <path
          d="M100 64 L132 76 V100 C132 121 118 137 100 144 C82 137 68 121 68 100 V76 Z"
          fill="none"
          stroke={tint}
          strokeWidth="4"
          strokeLinejoin="round"
        />
        {state === 'authentic' ? (
          <path d="M86 102 l10 10 l20 -22" fill="none" stroke={tint} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        ) : state === 'failed' ? (
          <g stroke={tint} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M96 62 L104 88 L94 104 L106 124 L100 146" />
            <path d="M104 88 L124 94 L136 82" />
            <path d="M94 104 L76 110 L66 102" />
          </g>
        ) : state === 'offline' ? (
          <path d="M80 112 h40 M88 100 a14 14 0 0 1 24 0" fill="none" stroke={tint} strokeWidth="4" strokeLinecap="round" />
        ) : (
          <circle cx="100" cy="104" r="6" fill={tint} />
        )}
      </svg>
    </motion.div>
  );
}
