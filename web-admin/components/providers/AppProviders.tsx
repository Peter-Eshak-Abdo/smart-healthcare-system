'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { RoleIconSync } from '@/components/brand/RoleIconSync';
import { CallHelper } from '@/components/common/CallHelper';
import { AppWorker } from '@/components/net/AppWorker';
import { NetworkBanner } from '@/components/net/NetworkBanner';
import { PageTools, Panels } from '@/components/shell/PageTools';
import { OnlineGuard } from '@/components/net/OnlineGuard';
import { DATA_CHANGED } from '@/lib/api/changes';
import { startSessionCookieSync } from '@/lib/firebase/client';
import { applyPreferences, usePreferences } from '@/lib/prefs/preferences';

export function AppProviders({ children, title }: { children: ReactNode; title: string }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Going back to a page within half a minute shows it at once. A saved change ends that; see below.
            staleTime: 30_000,
            gcTime: 5 * 60 * 1000,
            // apiFetch already tries again by itself, and falls back to saved copies. By default React Query would
            // stop and wait without internet, and the saved copy would never show.
            retry: false,
            networkMode: 'always',
            refetchOnWindowFocus: false,
          },
          mutations: { networkMode: 'always' },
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
    <QueryClientProvider client={queryClient}>
      <AppWorker />
      <RoleIconSync generalTitle={title} />
      <NetworkBanner />
      <PageTools placement="corner" />
      {children}
      <Panels />
      <OnlineGuard />
      <CallHelper />
    </QueryClientProvider>
  );
}
