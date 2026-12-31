'use client';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Draws a full-screen window at the top of the page. A `fixed` window inside a glass card is trapped in that card,
 * because `backdrop-filter` makes the card its frame, and the next card then covers it. The target is the shell and
 * not the body, so that the colours of the portal still apply.
 */
export function Overlay({ children }: { children: ReactNode }) {
  return createPortal(children, document.getElementById('app-shell-content') ?? document.body);
}
