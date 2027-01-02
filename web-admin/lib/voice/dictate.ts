'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface Recognizer {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
  stop: () => void;
}
const recognizer = (): (new () => Recognizer) | undefined => {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** Why nothing was written down: no permission for the microphone, no words heard, or no service. */
export type DictationProblem = 'blocked' | 'silence' | 'service' | 'unsupported';
const PROBLEMS: Record<string, DictationProblem | null> = { 'not-allowed': 'blocked', 'service-not-allowed': 'blocked', 'audio-capture': 'blocked', 'no-speech': 'silence', aborted: null };

/**
 * Speaking instead of typing, in Egyptian Arabic or English, with the speech service of the browser. The words are only
 * written down: the person reads them and presses send. `onText` gets the whole text heard so far.
 */
export function useDictation(locale: 'ar' | 'en', onText: (heard: string, final: boolean) => void) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<DictationProblem | null>(null);
  const active = useRef<Recognizer | null>(null);
  const write = useRef(onText);
  useEffect(() => {
    write.current = onText;
  });
  useEffect(() => () => active.current?.abort(), []);

  const toggle = useCallback(() => {
    if (active.current) return active.current.stop();
    setProblem(null);
    const Service = recognizer();
    if (!Service) return setProblem('unsupported');
    const rec = new Service();
    rec.lang = locale === 'en' ? 'en-US' : 'ar-EG';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = ({ results }) => {
      const parts = Array.from(results);
      write.current(parts.map((r) => r[0]?.transcript ?? '').join(' ').replace(/\s+/g, ' ').trim(), parts.every((r) => r.isFinal !== false));
    };
    rec.onerror = ({ error }) => setProblem(error in PROBLEMS ? PROBLEMS[error]! : 'service');
    rec.onend = () => {
      active.current = null;
      setListening(false);
    };
    active.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      rec.onend();
      setProblem('service');
    }
  }, [locale]);

  return { listening, problem, toggle };
}
