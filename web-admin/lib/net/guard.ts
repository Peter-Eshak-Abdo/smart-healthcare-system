'use client';

import { useSyncExternalStore } from 'react';
import { ApiRequestError } from '@/lib/api/errors';
import { checkNow, networkState, whenOnline } from '@/lib/net/status';

/**
 * Booking, prescribing, dispensing and every other change needs the server. Without a connection the call stops here
 * and the person chooses: wait for the connection and send then, or leave it.
 */
interface Waiting {
  waiting: boolean;
  retry: () => void;
  cancel: () => void;
}

let open: Waiting | null = null;
const listeners = new Set<() => void>();
const show = (next: Waiting | null) => {
  open = next;
  listeners.forEach((tell) => tell());
};

export function useOnlineGuard(): Waiting | null {
  return useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => open,
    () => null,
  );
}

export const offlineError = () => new ApiRequestError(0, { code: 'OFFLINE' as never });

/** Resolves once the server can be reached. Rejects when the person gives up. */
export function requireOnline(): Promise<void> {
  // One window at a time. A second change started meanwhile is refused and its screen says why.
  if (open) return Promise.reject(offlineError());
  const stop = new AbortController();
  return new Promise((resolve, reject) => {
    const finish = (then: () => void) => {
      show(null);
      then();
    };
    show({
      waiting: false,
      retry: () => {
        show({ ...open!, waiting: true });
        void checkNow().then(() => {
          if (networkState() === 'online') return finish(resolve);
          return whenOnline(stop.signal).then(() => finish(resolve));
        }).catch(() => undefined);
      },
      cancel: () => {
        stop.abort();
        finish(() => reject(offlineError()));
      },
    });
  });
}
