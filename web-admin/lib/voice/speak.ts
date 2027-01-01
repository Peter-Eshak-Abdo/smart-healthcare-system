'use client';

import { useCallback, useEffect, useState } from 'react';
import { getPreferences } from '@/lib/prefs/preferences';

const LANG = { ar: 'ar-EG', en: 'en-US' } as const;

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

/** Egyptian Arabic when the device has it, then any Arabic voice. */
function pickVoice(locale: 'ar' | 'en'): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  return voices.find((v) => v.lang.replace('_', '-') === LANG[locale]) ?? voices.find((v) => v.lang.toLowerCase().startsWith(locale));
}

/** Reads aloud, slowly. Stops whatever was being read before. */
export function speak(text: string, locale: 'ar' | 'en', onEnd?: () => void): void {
  if (!canSpeak() || !text.trim()) return onEnd?.();
  window.speechSynthesis.cancel();
  const words = new SpeechSynthesisUtterance(text);
  words.lang = LANG[locale];
  const voice = pickVoice(locale);
  if (voice) words.voice = voice;
  words.rate = getPreferences().voice.rate;
  words.onend = () => onEnd?.();
  words.onerror = () => onEnd?.();
  window.speechSynthesis.speak(words);
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel();
}

/** Alerts read themselves aloud only when the person asked for that in the settings. */
export function readAlert(text: string, locale: 'ar' | 'en'): void {
  if (getPreferences().voice.autoRead) speak(text, locale);
}

export function useSpeech(locale: 'ar' | 'en') {
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => stopSpeaking, []);
  const toggle = useCallback(
    (text: string) => {
      if (speaking) {
        stopSpeaking();
        setSpeaking(false);
        return;
      }
      setSpeaking(true);
      speak(text, locale, () => setSpeaking(false));
    },
    [locale, speaking],
  );
  return { speaking, toggle, supported: canSpeak() };
}
