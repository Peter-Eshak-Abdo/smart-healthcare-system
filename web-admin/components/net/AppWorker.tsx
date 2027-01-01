'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { apiFetch } from '@/lib/api/client';
import { useNetworkStatus } from '@/lib/net/status';
import { flushDoses } from '@/lib/offline/dose-queue';
import { LIVE_AGAIN } from '@/lib/offline/snapshots';

/** Registers the service worker, and brings the page up to date when the connection is back. Draws nothing. */
export function AppWorker() {
  const queries = useQueryClient();
  const state = useNetworkStatus();

  useEffect(() => {
    // `next dev` changes its files without changing their names, so a cache would show old ones.
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const register = () =>
      navigator.onLine && void navigator.serviceWorker.register(`/sw.js?v=${process.env.NEXT_PUBLIC_BUILD_ID ?? '1'}`, { scope: '/' }).catch(() => undefined);
    // After the page itself: the worker downloads the offline page and the visitor should not wait for that.
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);

  useEffect(() => {
    const refresh = () => void queries.invalidateQueries();
    window.addEventListener(LIVE_AGAIN, refresh);
    return () => window.removeEventListener(LIVE_AGAIN, refresh);
  }, [queries]);

  useEffect(() => {
    if (state !== 'online') return;
    void flushDoses((dose) => apiFetch('/v1/patients/me/doses', { method: 'PUT', body: dose })).then((sent) => {
      if (sent > 0) void queries.invalidateQueries();
    });
  }, [queries, state]);

  return null;
}
