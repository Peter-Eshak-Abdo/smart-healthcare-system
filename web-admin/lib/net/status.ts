'use client';

import { useSyncExternalStore } from 'react';

/** `degraded`: the internet works, but the medical server does not answer (or has reached its daily limit). */
export type NetworkState = 'online' | 'degraded' | 'offline';

const HEALTH = '/v1/health';
const CHECK_EVERY_MS = 20_000;

let state: NetworkState = 'online';
let timer: ReturnType<typeof setInterval> | null = null;
let started = false;
const listeners = new Set<() => void>();

function set(next: NetworkState): void {
  if (next === 'online') {
    if (timer) clearInterval(timer);
    timer = null;
  } else {
    timer ??= setInterval(() => void checkNow(), CHECK_EVERY_MS);
  }
  if (next === state) return;
  state = next;
  listeners.forEach((tell) => tell());
}

export const networkState = (): NetworkState => state;
export const isOffline = (): boolean => state === 'offline' || (typeof navigator !== 'undefined' && !navigator.onLine);

/** Asks the server's health page, which costs no database reads. Called only when something looks wrong. */
export async function checkNow(): Promise<NetworkState> {
  if (!navigator.onLine) {
    set('offline');
    return state;
  }
  try {
    const res = await fetch(HEALTH, { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
    set(res.ok ? 'online' : 'degraded');
  } catch (err) {
    // No answer in time: the free server may be waking up. No connection at all: offline.
    set(err instanceof DOMException && err.name === 'TimeoutError' ? 'degraded' : 'offline');
  }
  return state;
}

/** API calls report what they saw, so that nothing has to be polled while all is well. */
export function reportCall(outcome: 'ok' | 'unreachable' | 'server'): void {
  if (outcome === 'ok') set('online');
  else if (outcome === 'server') set('degraded');
  else if (isOffline()) set('offline');
  else void checkNow();
}

function start(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  if (!navigator.onLine) set('offline');
  window.addEventListener('offline', () => set('offline'));
  window.addEventListener('online', () => void checkNow());
}

export function subscribeNetwork(tell: () => void): () => void {
  start();
  listeners.add(tell);
  return () => listeners.delete(tell);
}

export function useNetworkStatus(): NetworkState {
  return useSyncExternalStore(subscribeNetwork, networkState, () => 'online');
}

/** Resolves when the server answers again. */
export function whenOnline(signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (state === 'online' && navigator.onLine) return resolve();
    const stop = subscribeNetwork(() => {
      if (state !== 'online') return;
      stop();
      resolve();
    });
    signal?.addEventListener('abort', () => {
      stop();
      reject(signal.reason as Error);
    });
  });
}
