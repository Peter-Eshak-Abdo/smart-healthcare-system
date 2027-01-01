'use client';

import { useEffect } from 'react';
import { DATA_CHANGED } from '@/lib/api/changes';
import { refreshCard, savedCard } from '@/lib/offline/card';
import { useNetworkStatus } from '@/lib/net/status';

/** The card on this device is newer than this: opening another page needs no new copy. */
const FRESH_MS = 15 * 60_000;

/**
 * Keeps the patient's emergency card on this device up to date: after signing in, after every saved change, and when
 * the connection is back. Draws nothing.
 */
export function CardKeeper() {
  const online = useNetworkStatus() === 'online';
  useEffect(() => {
    if (!online) return;
    let timer = 0;
    const later = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void refreshCard().catch(() => undefined), ms);
    };
    void savedCard().then((saved) => {
      if (!saved || Date.now() - saved.at > FRESH_MS) later(0);
    });
    // Several changes in a row, such as a form with three entries, need one new card.
    const changed = () => later(2_500);
    window.addEventListener(DATA_CHANGED, changed);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(DATA_CHANGED, changed);
    };
  }, [online]);
  return null;
}
