import { useId, type CSSProperties } from 'react';

export type LogoVariant = 'dark' | 'light' | 'emergency';

interface LogoMarkProps {
  variant?: LogoVariant;
  size?: number;
  className?: string;
}

const BLUE = 'var(--sh-brand-electric-blue)';
const CYAN = 'var(--sh-brand-bio-cyan)';
const NEON = 'var(--sh-brand-emergency-accent)';
const ON_BLUE = 'var(--sh-brand-on-electric-blue)';
const ON_NEON = 'var(--sh-brand-on-emergency-accent)';

const SHIELD = 'M24 4L40 10V22C40 32.5 33 41 24 44C15 41 8 32.5 8 22V10L24 4Z';
const PULSE = 'M15 23H20L22.5 17.5L25.5 28.5L28 23H33';

/** Official SmartHealth shield mark (Stitch 00. Brand Logo & Component Kit). Presentation only. */
export function LogoMark({ variant = 'dark', size = 40, className }: LogoMarkProps) {
  const gradId = useId();
  const shieldFill = variant === 'dark' ? `url(#${gradId})` : variant === 'light' ? BLUE : NEON;
  const pulseStyle: CSSProperties = { stroke: variant === 'emergency' ? ON_NEON : ON_BLUE };
  const ringStyle: CSSProperties = { stroke: ON_BLUE, strokeOpacity: variant === 'dark' ? 0.9 : 1 };
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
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
