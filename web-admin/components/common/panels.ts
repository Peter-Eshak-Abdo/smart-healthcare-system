'use client';

import { useSyncExternalStore } from 'react';

/** Which helper window is open. Any button on any page can open one; only one shows at a time. */
export type Panel = 'settings' | 'guide' | 'tour' | null;

let open: Panel = null;
const listeners = new Set<() => void>();

export function openPanel(panel: Panel): void {
  open = panel;
  listeners.forEach((tell) => tell());
}

export const usePanel = (): Panel =>
  useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => open,
    () => null,
  );
