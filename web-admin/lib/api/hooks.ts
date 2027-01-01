'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { apiFetch } from './client';

/** A GET under its own address as the key, so that `refresh` can name what a change touches. */
export function useGet<T>(path: string | null, opts: { every?: number; keep?: boolean } = {}) {
  return useQuery({
    queryKey: ['api', path],
    queryFn: ({ signal }) => apiFetch<T>(path!, { signal }),
    enabled: path !== null,
    ...(opts.every ? { refetchInterval: opts.every } : {}),
    ...(opts.keep ? { placeholderData: keepPreviousData } : {}),
  });
}

export interface Sent {
  path: string;
  method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
}

/**
 * A change. The same press, a second press and a retry after a lost connection all carry the same Idempotency-Key, so
 * the server does the work once and gives the same answer again. A different request gets a new key.
 */
export function useSend<T = unknown>(opts: { refresh?: string[]; onDone?: (answer: T, sent: Sent) => void } = {}) {
  const qc = useQueryClient();
  const last = useRef<{ what: string; key: string } | null>(null);
  return useMutation({
    mutationFn: ({ path, method = 'POST', body }: Sent) => {
      const what = JSON.stringify([method, path, body]);
      if (last.current?.what !== what) last.current = { what, key: crypto.randomUUID() };
      return apiFetch<T>(path, { method, ...(body === undefined ? {} : { body }), idempotencyKey: last.current.key });
    },
    onSuccess: (answer, sent) => {
      last.current = null;
      opts.onDone?.(answer, sent);
    },
    onSettled: () =>
      qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'api' && (opts.refresh ?? []).some((p) => String(q.queryKey[1]).startsWith(p)) }),
  });
}
