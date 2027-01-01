'use client';

import type { PreferencesDto } from '@smarthealth/contracts';
import { useEffect, useRef } from 'react';
import { apiFetch } from '@/lib/api/client';
import { getPreferences, PREFS_KEY, setPreferences, usePreferences } from '@/lib/prefs/preferences';

const PATH = '/v1/me/preferences';
const FETCHED = 'sh-prefs-fetched';

/** Carries the choices between the devices of one account: read once per visit, written shortly after a change. */
export function PreferencesSync() {
  const prefs = usePreferences();
  const known = useRef<string | null>(null);

  useEffect(() => {
    if (window.sessionStorage.getItem(FETCHED)) {
      known.current = JSON.stringify(getPreferences());
      return;
    }
    void apiFetch<{ preferences: PreferencesDto | null }>(PATH)
      .then(({ preferences }) => {
        window.sessionStorage.setItem(FETCHED, '1');
        if (preferences) setPreferences(preferences);
        // First visit with this account: what was chosen on this device goes up with the next effect.
        known.current = preferences || !window.localStorage.getItem(PREFS_KEY) ? JSON.stringify(getPreferences()) : '';
        if (known.current === '') setPreferences({});
      })
      .catch(() => undefined); // the choices on this device go on working
  }, []);

  useEffect(() => {
    const now = JSON.stringify(prefs);
    if (known.current === null || known.current === now) return;
    const timer = setTimeout(() => {
      known.current = now;
      void apiFetch(PATH, { method: 'PUT', body: prefs }).catch(() => undefined);
    }, 1_500);
    return () => clearTimeout(timer);
  }, [prefs]);

  return null;
}
