'use client';

import { useSyncExternalStore } from 'react';

/** How the site looks, moves, speaks and reminds. Kept on this device, and in the account after sign-in. */
export type Preset = 'standard' | 'senior' | 'junior';
export type ThemeChoice = 'system' | 'dark' | 'light' | 'emergency' | 'sunlight';
export type FontStep = 'small' | 'normal' | 'large' | 'xl' | 'xxl';
export type MotionChoice = 'full' | 'subtle' | 'reduced';
export type ColorVision = 'none' | 'deuteranopia' | 'protanopia' | 'tritanopia';

export interface Preferences {
  preset: Preset;
  theme: ThemeChoice;
  font: FontStep;
  motion: MotionChoice;
  vision: ColorVision;
  /** Show a word next to every icon. */
  labels: boolean;
  /** Bigger targets, one column, details folded away. */
  simple: boolean;
  voice: { autoRead: boolean; rate: number };
  notify: {
    medicines: boolean;
    appointments: boolean;
    emergency: boolean;
    quiet: { on: boolean; from: string; to: string };
  };
}

export const DEFAULTS: Preferences = {
  preset: 'standard',
  theme: 'dark',
  font: 'normal',
  motion: 'full',
  vision: 'none',
  labels: false,
  simple: false,
  voice: { autoRead: false, rate: 0.9 },
  notify: {
    medicines: true,
    appointments: true,
    emergency: true,
    quiet: { on: false, from: '22:00', to: '07:00' },
  },
};

export const FONT_SCALE: Record<FontStep, number> = { small: 0.9, normal: 1, large: 1.15, xl: 1.3, xxl: 1.45 };
export const FONT_STEPS = Object.keys(FONT_SCALE) as FontStep[];

/** One tap sets all of these. Language, theme and notifications stay as the person left them. */
export const PRESETS: Record<Preset, Pick<Preferences, 'font' | 'motion' | 'labels' | 'simple' | 'voice'>> = {
  standard: { font: 'normal', motion: 'full', labels: false, simple: false, voice: { autoRead: false, rate: 0.9 } },
  senior: { font: 'xl', motion: 'reduced', labels: true, simple: true, voice: { autoRead: true, rate: 0.75 } },
  junior: { font: 'large', motion: 'subtle', labels: true, simple: true, voice: { autoRead: false, rate: 0.85 } },
};

export const PREFS_KEY = 'sh-prefs';

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;
const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);
const clock = (value: unknown, fallback: string) =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;

/** Anything may be in storage or come from an older version: keep what is understood, default the rest. */
export function readPreferences(raw: unknown): Preferences {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, never>;
  const voice = (p.voice ?? {}) as Record<string, unknown>;
  const notify = (p.notify ?? {}) as Record<string, unknown>;
  const quiet = (notify.quiet ?? {}) as Record<string, unknown>;
  const rate = Number(voice.rate);
  return {
    preset: oneOf(p.preset, ['standard', 'senior', 'junior'], DEFAULTS.preset),
    theme: oneOf(p.theme, ['system', 'dark', 'light', 'emergency', 'sunlight'], DEFAULTS.theme),
    font: oneOf(p.font, FONT_STEPS, DEFAULTS.font),
    motion: oneOf(p.motion, ['full', 'subtle', 'reduced'], DEFAULTS.motion),
    vision: oneOf(p.vision, ['none', 'deuteranopia', 'protanopia', 'tritanopia'], DEFAULTS.vision),
    labels: flag(p.labels, DEFAULTS.labels),
    simple: flag(p.simple, DEFAULTS.simple),
    voice: {
      autoRead: flag(voice.autoRead, DEFAULTS.voice.autoRead),
      rate: rate >= 0.5 && rate <= 1.5 ? rate : DEFAULTS.voice.rate,
    },
    notify: {
      medicines: flag(notify.medicines, true),
      appointments: flag(notify.appointments, true),
      emergency: flag(notify.emergency, true),
      quiet: {
        on: flag(quiet.on, false),
        from: clock(quiet.from, DEFAULTS.notify.quiet.from),
        to: clock(quiet.to, DEFAULTS.notify.quiet.to),
      },
    },
  };
}

/** Settings saved by versions before 1.3.0 lived under three keys. */
function readOldKeys(storage: Storage): Partial<Preferences> {
  const font = { '1': 'normal', '1.15': 'large', '1.3': 'xl' }[storage.getItem('sh-pref-font-scale') ?? ''];
  return {
    ...(storage.getItem('sh-pref-theme') ? { theme: storage.getItem('sh-pref-theme') as ThemeChoice } : {}),
    ...(font ? { font: font as FontStep } : {}),
    ...(storage.getItem('sh-pref-reduce-motion') === 'true' ? { motion: 'reduced' as const } : {}),
  };
}

function load(): Preferences {
  try {
    const saved = window.localStorage.getItem(PREFS_KEY);
    return readPreferences(saved ? JSON.parse(saved) : readOldKeys(window.localStorage));
  } catch {
    return DEFAULTS;
  }
}

let current: Preferences | null = null;
const listeners = new Set<() => void>();

export function getPreferences(): Preferences {
  if (typeof window === 'undefined') return DEFAULTS;
  current ??= load();
  return current;
}

let forced: ThemeChoice | null = null;

/** The emergency console is always drawn in emergency colours. The person's own choice comes back when it closes. */
export function forceTheme(theme: ThemeChoice | null): void {
  forced = theme;
  applyPreferences(getPreferences());
}

/** Writes the choices on <html>; the styles in globals.css and accessibility.css do the rest. */
export function applyPreferences(p: Preferences): void {
  const root = document.documentElement;
  const light = window.matchMedia?.('(prefers-color-scheme: light)').matches;
  const theme = forced ?? p.theme;
  root.setAttribute('data-theme', theme === 'system' ? (light ? 'light' : 'dark') : theme);
  root.style.fontSize = `${FONT_SCALE[p.font] * 100}%`;
  root.setAttribute('data-motion', p.motion);
  root.setAttribute('data-vision', p.vision);
  root.setAttribute('data-preset', p.preset);
  root.toggleAttribute('data-labels', p.labels);
  root.toggleAttribute('data-simple', p.simple);
}

export type PreferencePatch = Partial<Omit<Preferences, 'voice' | 'notify'>> & {
  voice?: Partial<Preferences['voice']>;
  notify?: Partial<Omit<Preferences['notify'], 'quiet'>> & { quiet?: Partial<Preferences['notify']['quiet']> };
};

export function setPreferences(patch: PreferencePatch): Preferences {
  const old = getPreferences();
  const next = readPreferences({
    ...old,
    ...patch,
    voice: { ...old.voice, ...patch.voice },
    notify: { ...old.notify, ...patch.notify, quiet: { ...old.notify.quiet, ...patch.notify?.quiet } },
  });
  current = next;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Private browsing: the choice lasts until the page is closed.
  }
  applyPreferences(next);
  listeners.forEach((tell) => tell());
  return next;
}

export const choosePreset = (preset: Preset) => setPreferences({ preset, ...PRESETS[preset] });

/** For tests: forget what was read from storage. */
export const resetPreferences = () => {
  current = null;
  listeners.forEach((tell) => tell());
};

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => listeners.delete(tell);
};

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, getPreferences, () => DEFAULTS);
}

/** Is `now` inside the quiet hours? They may pass midnight (22:00 to 07:00). */
export function isQuiet(quiet: Preferences['notify']['quiet'], now = new Date()): boolean {
  if (!quiet.on || quiet.from === quiet.to) return false;
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return quiet.from < quiet.to ? time >= quiet.from && time < quiet.to : time >= quiet.from || time < quiet.to;
}
