'use client';

import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId, useState, type ReactNode } from 'react';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { defineText, useLang, useText } from '@/lib/i18n/text';
import { cn } from '@/lib/utils';

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'quiet';
const TONES: Record<Tone, string> = {
  good: 'bg-success/15 text-success',
  warn: 'bg-warning/15 text-warning',
  bad: 'bg-destructive/12 text-destructive',
  info: 'bg-primary/12 text-primary',
  quiet: 'bg-muted text-muted-foreground',
};

export function Chip({ tone = 'quiet', children, testId, value }: { tone?: Tone; children: ReactNode; testId?: string; value?: string }) {
  return (
    <span data-testid={testId} data-value={value} className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold', TONES[tone])}>
      {children}
    </span>
  );
}

/** A number that matters, with its name under it. With `href` the whole tile opens the page behind it. */
export function Stat({ icon: Icon, label, value, tone = 'info', href, testId }: { icon: LucideIcon; label: string; value: ReactNode; tone?: Tone; href?: string | undefined; testId?: string }) {
  const { prefix } = useLang();
  const body = (
    <>
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', TONES[tone])}><Icon className="h-5 w-5" aria-hidden="true" /></span>
      <span className="min-w-0">
        <span className="block truncate text-lg font-extrabold text-foreground"><span className="clinical-num">{value}</span></span>
        <span className="block text-xs leading-snug text-muted-foreground">{label}</span>
      </span>
    </>
  );
  const box = 'flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-card p-3';
  return href ? (
    <Link data-testid={testId} href={`${prefix}${href}` as never} className={cn(box, 'hover:bg-muted')}>{body}</Link>
  ) : (
    <div data-testid={testId} className={box}>{body}</div>
  );
}
export const StatGrid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-guide="stats">{children}</div>;

/** Choices of which one is active. */
export function Tabs<T extends string>({ items, value, onChange, label }: { items: ReadonlyArray<{ id: T; label: string; count?: number | undefined }>; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} data-guide="tabs" className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
      {items.map((i) => (
        <button
          key={i.id}
          type="button"
          data-testid={`tab-${i.id}`}
          aria-pressed={i.id === value}
          onClick={() => onChange(i.id)}
          className={cn('inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold', i.id === value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground')}
        >
          {i.label}
          {i.count ? <span className="clinical-num rounded-full bg-background/25 px-2 text-xs">{i.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Pages that belong together, such as the parts of the clinic. */
export function SubNav({ items, label }: { items: ReadonlyArray<{ path: string; label: string }>; label: string }) {
  const { prefix } = useLang();
  const at = usePathname();
  return (
    <nav aria-label={label} className="mb-5 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
      {items.map((i) => {
        const on = at === `${prefix}${i.path}`;
        return (
          <Link key={i.path} href={`${prefix}${i.path}` as never} aria-current={on ? 'page' : undefined} className={cn('inline-flex min-h-11 shrink-0 items-center rounded-xl border px-3.5 text-sm font-semibold', on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground')}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string | undefined; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block text-sm font-semibold text-foreground', className)}>
      <span className="mb-1 block">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs font-normal text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function Toggle({ checked, onChange, label, hint, disabled, testId }: { checked: boolean; onChange: (on: boolean) => void; label: string; hint?: string; disabled?: boolean; testId?: string }) {
  return (
    <label className="flex min-h-11 items-start gap-3 py-1.5 text-sm font-semibold text-foreground">
      <input type="checkbox" role="switch" data-testid={testId} className="mt-0.5 h-5 w-5 shrink-0" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}{hint ? <span className="block text-xs font-normal text-muted-foreground">{hint}</span> : null}</span>
    </label>
  );
}

const ASK = defineText({ send: 'تأكيد', back: 'رجوع', short: 'اكتب ٥ حروف على الأقل' }, { send: 'Confirm', back: 'Back', short: 'Write at least 5 letters' });

/** A button that first asks why (or just "are you sure"), in place. Nothing is sent until the person confirms. */
export function AskButton({ label, question, reason = true, amount, danger, disabled, onSend, testId, icon: Icon }: {
  label: string;
  question: string;
  /** false: only a confirmation. 'optional': the text may stay empty. */
  reason?: boolean | 'optional';
  amount?: { label: string; value: number } | undefined;
  danger?: boolean;
  disabled?: boolean;
  onSend: (answer: { reason: string; amount: number }) => void;
  testId?: string;
  icon?: LucideIcon;
}) {
  const t = useText(ASK);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [sum, setSum] = useState(amount?.value ?? 0);
  const id = useId();
  const style = danger ? BTN_DANGER : BTN_SECONDARY;
  if (!open) {
    return (
      <button type="button" data-testid={testId} className={style} disabled={disabled} onClick={() => { setSum(amount?.value ?? 0); setOpen(true); }}>
        {Icon ? <Icon className="h-4 w-4" aria-hidden="true" /> : null}
        {label}
      </button>
    );
  }
  const need = reason === true && text.trim().length < 5;
  return (
    <form
      className="w-full space-y-3 rounded-2xl border border-border bg-background p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (need || (amount && !(sum > 0))) return;
        onSend({ reason: text.trim(), amount: sum });
        setOpen(false);
        setText('');
      }}
    >
      <p id={id} className="text-sm font-semibold text-foreground">{question}</p>
      {amount ? (
        <Field label={amount.label}>
          <input type="number" inputMode="decimal" min="0.01" step="0.01" required value={Number.isNaN(sum) ? '' : sum} onChange={(e) => setSum(e.target.valueAsNumber)} className={`${FIELD} clinical-num`} />
        </Field>
      ) : null}
      {reason ? <input aria-labelledby={id} data-testid="ask-reason" autoFocus maxLength={200} value={text} onChange={(e) => setText(e.target.value)} placeholder={reason === true ? t.short : ''} className={FIELD} /> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" data-testid="ask-send" className={danger ? BTN_DANGER : BTN_PRIMARY} disabled={need || disabled}>{t.send}</button>
        <button type="button" className={BTN_SECONDARY} onClick={() => setOpen(false)}>{t.back}</button>
      </div>
    </form>
  );
}

export const Row = ({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) => (
  <div className={cn('flex items-baseline justify-between gap-3 py-1 text-sm', strong ? 'font-extrabold text-foreground' : 'text-muted-foreground')}>
    <span>{label}</span>
    <span className="clinical-num shrink-0 text-foreground">{children}</span>
  </div>
);

/** Share of a whole as a bar; the text beside it always carries the number. */
export function Meter({ value, max, tone = 'info', label }: { value: number; max: number; tone?: Tone; label: string }) {
  const share = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const fill = { good: 'bg-success', warn: 'bg-warning', bad: 'bg-destructive', info: 'bg-primary', quiet: 'bg-muted-foreground' }[tone];
  return (
    <div role="img" aria-label={label} className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
      <div className={cn('h-full rounded-full', fill)} style={{ width: `${share}%` }} />
    </div>
  );
}
