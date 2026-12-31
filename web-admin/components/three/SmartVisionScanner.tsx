'use client';

import * as motion from 'motion/react-m';
import { FileText, FlaskConical, Pill } from 'lucide-react';
import type { ReactNode } from 'react';
import { Decoration } from '@/components/three/Decoration';
import { useMotionTier } from '@/lib/motion/tier';

export type VisionMode = 'lab' | 'paperRx' | 'medicineBox';

const MODES: Array<{ key: VisionMode; ar: string; en: string; icon: typeof Pill }> = [
  { key: 'lab', ar: 'تحليل طبي', en: 'Lab report', icon: FlaskConical },
  { key: 'paperRx', ar: 'روشتة ورقية', en: 'Paper Rx', icon: FileText },
  { key: 'medicineBox', ar: 'علبة دواء', en: 'Medicine box', icon: Pill },
];

/** Viewfinder chrome: corner brackets, a laser sweep and the three-way mode switcher. */
export function SmartVisionScanner({
  mode,
  onModeChange,
  arabic = true,
  children,
}: {
  mode: VisionMode;
  onModeChange: (mode: VisionMode) => void;
  arabic?: boolean;
  children?: ReactNode;
}) {
  const still = useMotionTier() === 'C';
  const portrait = mode === 'paperRx';
  const narrow = mode === 'medicineBox';

  return (
    <div className="space-y-3">
      <div role="tablist" className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
        {MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.key;
          return (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onModeChange(m.key)}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold transition-colors ${
                active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{arabic ? m.ar : m.en}</span>
            </button>
          );
        })}
      </div>

      <div className="relative h-80 overflow-hidden rounded-2xl bg-card">
        {children}
        <div className="pointer-events-none absolute inset-0 bg-black/30" />
        <div
          className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto -translate-y-1/2"
          style={{ width: narrow ? '62%' : '74%', height: portrait ? '86%' : '70%' }}
        >
          <div className="absolute inset-0 rounded-xl bg-transparent shadow-[0_0_0_999px_rgba(0,0,0,0.0)]" />
          {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
            <span
              key={c}
              className={`absolute h-7 w-7 border-primary ${
                c === 'tl' ? 'start-0 top-0 rounded-ss-lg border-s-4 border-t-4' : ''
              }${c === 'tr' ? 'end-0 top-0 rounded-se-lg border-e-4 border-t-4' : ''}${
                c === 'bl' ? 'bottom-0 start-0 rounded-es-lg border-b-4 border-s-4' : ''
              }${c === 'br' ? 'bottom-0 end-0 rounded-ee-lg border-b-4 border-e-4' : ''}`}
            />
          ))}
          {!still ? (
            <Decoration>
              <motion.span
                aria-hidden="true"
                className="absolute inset-x-2 h-0.5 rounded bg-primary shadow-[0_0_12px_var(--primary)]"
                initial={{ top: '4%' }}
                animate={{ top: ['4%', '96%', '4%'] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
              />
            </Decoration>
          ) : (
            <span aria-hidden="true" className="absolute inset-x-2 top-1/2 h-0.5 rounded bg-primary" />
          )}
        </div>
      </div>
    </div>
  );
}
