'use client';

import { useSyncExternalStore } from 'react';

/** The patient's own pages that are kept for a day without internet. */
const KEPT = [
  /^\/v1\/me$/,
  /^\/v1\/patients\/me\/(critical-info|emergency-contacts|medication-schedules|adherence|access-grants)$/,
  /^\/v1\/patients\/me\/doses(\?|$)/,
  /^\/v1\/patients\/me\/vitals\?days=90$/,
  /^\/v1\/patients\/me\/prescriptions\?limit=50$/,
  /^\/v1\/patients\/me\/medical-history\?type=all$/,
  /^\/v1\/appointments$/,
];
export const isKept = (path: string): boolean => KEPT.some((re) => re.test(path));

let shownSince: number | null = null;
const listeners = new Set<() => void>();

/** Tells the banner that the page shows a saved copy from `at`, or (null) that the live answer is back. */
export function announceSnapshot(at: number | null): void {
  const next = at === null ? null : Math.min(at, shownSince ?? at);
  if (next === shownSince) return;
  shownSince = next;
  listeners.forEach((tell) => tell());
}

export function useSnapshotTime(): number | null {
  return useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => shownSince,
    () => null,
  );
}

export const LIVE_AGAIN = 'sh:live-again';
