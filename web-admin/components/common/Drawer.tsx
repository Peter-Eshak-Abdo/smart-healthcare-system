'use client';

import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** A panel from the edge of the screen. Escape and the dark area close it; the keyboard stays inside it. */
export function Drawer({ title, closeLabel, onClose, children, testId }: { title: string; closeLabel: string; onClose: () => void; children: ReactNode; testId: string }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close.current();
      if (e.key !== 'Tab') return;
      const all = [...(box.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input, select, summary, video') ?? [])];
      const [first, last] = [all[0], all.at(-1)];
      if (e.shiftKey ? document.activeElement === first : document.activeElement === last) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      before?.focus();
    };
  }, []);
  return createPortal(
    <div className="no-print fixed inset-0 z-[70] flex justify-end">
      <button type="button" tabIndex={-1} aria-hidden="true" className="absolute inset-0 bg-background/70 backdrop-blur-sm" onClick={onClose} />
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} data-testid={testId} className="sh-drawer-in relative flex h-full w-full max-w-xl flex-col border-s border-border bg-card text-foreground shadow-2xl">
        <div className="flex items-center gap-3 border-b border-border p-4">
          <h2 className="min-w-0 flex-1 font-display text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} data-icon-only className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border hover:bg-muted">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 pb-10">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
