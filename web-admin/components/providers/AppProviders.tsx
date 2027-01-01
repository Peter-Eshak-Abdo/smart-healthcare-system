'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { DATA_CHANGED } from '@/lib/api/changes';
import { startSessionCookieSync } from '@/lib/firebase/client';
import { applyPreferences, usePreferences } from '@/lib/prefs/preferences';

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Going back to a page within half a minute shows it at once. A saved change ends that; see below.
            staleTime: 30_000,
            gcTime: 5 * 60 * 1000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  useEffect(() => {
    const markOld = () => void queryClient.invalidateQueries({ refetchType: 'none' });
    window.addEventListener(DATA_CHANGED, markOld);
    return () => window.removeEventListener(DATA_CHANGED, markOld);
  }, [queryClient]);

  const prefs = usePreferences();
  useEffect(() => {
    applyPreferences(prefs);
    if (prefs.theme !== 'system') return;
    const query = window.matchMedia('(prefers-color-scheme: light)');
    const follow = () => applyPreferences(prefs);
    query.addEventListener('change', follow);
    return () => query.removeEventListener('change', follow);
  }, [prefs]);

  // Refresh the HTTP-only session cookie whenever Firebase rotates the ID token (hourly).
  useEffect(() => startSessionCookieSync(), []);

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
