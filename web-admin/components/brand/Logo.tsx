import type { AppRole } from '@smarthealth/contracts';
import { useId, type CSSProperties } from 'react';
import BADGES from '@/lib/role-badges.json';

export type LogoVariant = 'dark' | 'light' | 'emergency';

interface LogoMarkProps {
  variant?: LogoVariant;
  size?: number;
  className?: string;
  /** Adds the small sign of a role. Without it this is the plain emblem that guests see. */
  role?: AppRole | undefined;
}

const BLUE = 'var(--sh-brand-electric-blue)';
const CYAN = 'var(--sh-brand-bio-cyan)';
const NEON = 'var(--sh-brand-emergency-accent)';
const ON_BLUE = 'var(--sh-brand-on-electric-blue)';
const ON_NEON = 'var(--sh-brand-on-emergency-accent)';

const SHIELD = 'M24 4L40 10V22C40 32.5 33 41 24 44C15 41 8 32.5 8 22V10L24 4Z';
const PULSE = 'M15 23H20L22.5 17.5L25.5 28.5L28 23H33';

/** Official SmartHealth shield mark (Stitch 00. Brand Logo & Component Kit). Presentation only. */
export function LogoMark({ variant = 'dark', size = 40, className, role }: LogoMarkProps) {
  const gradId = useId();
  const shieldFill = variant === 'dark' ? `url(#${gradId})` : variant === 'light' ? BLUE : NEON;
  const pulseStyle: CSSProperties = { stroke: variant === 'emergency' ? ON_NEON : ON_BLUE };
  const ringStyle: CSSProperties = { stroke: ON_BLUE, strokeOpacity: variant === 'dark' ? 0.9 : 1 };
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className} data-role-mark={role}>
      {variant === 'dark' && (
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" style={{ stopColor: BLUE }} />
            <stop offset="100%" style={{ stopColor: CYAN }} />
          </linearGradient>
        </defs>
      )}
      <path d={SHIELD} style={{ fill: shieldFill }} />
      {variant !== 'emergency' && <circle cx="24" cy="23" r="8" strokeWidth="2" style={ringStyle} />}
      <path
        d={PULSE}
        strokeWidth={variant === 'emergency' ? 2.5 : 2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={pulseStyle}
      />
      {role ? (
        <g transform="translate(25.5 25.5) scale(0.9)">
          <circle cx="12" cy="12" r="12" style={{ fill: 'var(--card)' }} />
          <path d={BADGES[role].d} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" transform="translate(2.4 2.4) scale(0.8)" style={{ stroke: `var(${BADGES[role].token})` }} />
        </g>
      ) : null}
    </svg>
  );
}

interface LogoProps extends LogoMarkProps {
  /** Hide the wordmark (icon only). */
  compact?: boolean;
  /** Secondary line under the Arabic wordmark. Defaults to "SmartHealth" / "EMERGENCY". */
  tagline?: string;
}

/** Mark + bilingual wordmark lockup. Colours come from theme tokens so it follows Dark/Light/Emergency. */
export function Logo({ variant = 'dark', size = 40, compact = false, tagline, className }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-3 ${className ?? ''}`}>
      <LogoMark variant={variant} size={size} />
      {!compact && (
        <span className="flex flex-col leading-tight">
          <span className="font-display text-lg font-semibold text-foreground">
            {variant === 'emergency' ? 'سمارت هيلث ER' : 'سمارت هيلث'}
          </span>
          <span dir="ltr" className="font-mono text-xs text-muted-foreground">
            {tagline ?? (variant === 'emergency' ? 'EMERGENCY' : 'SmartHealth')}
          </span>
        </span>
      )}
    </span>
  );
}
