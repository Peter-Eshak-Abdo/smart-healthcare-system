'use client';

import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';

/** Keeps digits only and clamps to `length`. Pure so it can be tested. */
export function sanitizeDigits(raw: string, length: number): string {
  return raw.replace(/\D/g, '').slice(0, length);
}

/**
 * N separate digit boxes behaving like one field: typing advances, Backspace steps back, pasting a
 * full code fills every box. Always LTR (digits), accessible per-box labels.
 */
export function OtpInput({
  value,
  onChange,
  length = 6,
  label,
  idPrefix = 'otp',
  invalid = false,
  disabled = false,
}: {
  value: string;
  onChange: (next: string) => void;
  length?: number;
  /** Accessible group label, e.g. "6-digit share code". */
  label: string;
  idPrefix?: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? '');
  const focus = (i: number) => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus();

  const setAt = (i: number, d: string) => {
    const next = digits.slice();
    next[i] = d;
    onChange(next.join('').slice(0, length));
  };

  const onKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (digits[i]) setAt(i, '');
      else if (i > 0) {
        setAt(i - 1, '');
        focus(i - 1);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focus(i - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focus(i + 1);
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = sanitizeDigits(e.clipboardData.getData('text'), length);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    focus(pasted.length >= length ? length - 1 : pasted.length);
  };

  return (
    <div role="group" aria-label={label} dir="ltr" className="flex justify-center gap-2 sm:gap-3">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          id={`${idPrefix}-${i}`}
          data-testid={`${idPrefix}-${i}`}
          aria-label={`${label} ${i + 1}/${length}`}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          disabled={disabled}
          aria-invalid={invalid}
          value={d}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={onPaste}
          onChange={(e) => {
            const v = sanitizeDigits(e.target.value, 1);
            if (!v) return;
            setAt(i, v);
            if (i < length - 1) focus(i + 1);
          }}
          className={cn(
            'clinical-num h-14 w-11 rounded-xl border-2 bg-background text-center font-mono text-2xl font-extrabold text-foreground outline-none transition sm:w-12',
            d ? 'border-primary shadow-[0_0_0_3px_color-mix(in_srgb,var(--primary)_18%,transparent)]' : 'border-border',
            invalid && 'border-destructive',
            'focus:border-primary focus:ring-2 focus:ring-ring',
          )}
        />
      ))}
    </div>
  );
}
