'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { DATA_CHANGED } from '@/lib/api/changes';
import { startSessionCookieSync } from '@/lib/firebase/client';

export type ThemeMode = 'light' | 'dark' | 'emergency' | 'sunlight';
export type FontScale = '1' | '1.15' | '1.3';

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  fontScale: FontScale;
  setFontScale: (next: FontScale) => void;
  reduceMotion: boolean;
  setReduceMotion: (next: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  setTheme: () => undefined,
  fontScale: '1',
  setFontScale: () => undefined,
  reduceMotion: false,
  setReduceMotion: () => undefined,
});

export function useThemeMode() {
  return useContext(ThemeContext);
}

const PREF_THEME_KEY = 'sh-pref-theme';
const PREF_FONT_KEY = 'sh-pref-font-scale';
const PREF_MOTION_KEY = 'sh-pref-reduce-motion';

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

  const [theme, setThemeState] = useState<ThemeMode>('dark');
  const [fontScale, setFontScaleState] = useState<FontScale>('1');
  const [reduceMotion, setReduceMotionState] = useState<boolean>(false);

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem(PREF_THEME_KEY) as ThemeMode | null;
      if (savedTheme && ['light', 'dark', 'emergency', 'sunlight'].includes(savedTheme)) {
        setThemeState(savedTheme);
      }
      const savedFont = window.localStorage.getItem(PREF_FONT_KEY) as FontScale | null;
      if (savedFont && ['1', '1.15', '1.3'].includes(savedFont)) {
        setFontScaleState(savedFont);
      }
      const savedMotion = window.localStorage.getItem(PREF_MOTION_KEY);
      if (savedMotion === 'true' || savedMotion === 'false') {
        setReduceMotionState(savedMotion === 'true');
      }
    } catch {
      // Storage unavailable
    }
  }, []);

  const setTheme = (next: ThemeMode) => {
    setThemeState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', next);
    }
    try {
      window.localStorage.setItem(PREF_THEME_KEY, next);
    } catch {
      // ignore
    }
  };

  const setFontScale = (next: FontScale) => {
    setFontScaleState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.style.fontSize = `${Number(next) * 100}%`;
    }
    try {
      window.localStorage.setItem(PREF_FONT_KEY, next);
    } catch {
      // ignore
    }
  };

  const setReduceMotion = (next: boolean) => {
    setReduceMotionState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-reduce-motion', next ? 'true' : 'false');
    }
    try {
      window.localStorage.setItem(PREF_MOTION_KEY, String(next));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.fontSize = `${Number(fontScale) * 100}%`;
    document.documentElement.setAttribute('data-reduce-motion', reduceMotion ? 'true' : 'false');
  }, [theme, fontScale, reduceMotion]);

  // Refresh the HTTP-only session cookie whenever Firebase rotates the ID token (hourly).
  useEffect(() => startSessionCookieSync(), []);

  return (
    <ThemeContext.Provider
      value={{ theme, setTheme, fontScale, setFontScale, reduceMotion, setReduceMotion }}
    >
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ThemeContext.Provider>
  );
}
