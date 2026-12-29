'use client';

import { AlertOctagon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { EmergencyProfile } from '@/components/er/EmergencyProfile';
import { IdentifyPanel } from '@/components/er/IdentifyPanel';
import { useThemeMode } from '@/components/providers/AppProviders';

const REASONS = ['unconscious', 'unable_to_communicate', 'altered_mental_status', 'language_barrier', 'other'] as const;

export default function ErConsolePage() {
  const t = useTranslations('er');
  const { theme, setTheme } = useThemeMode();
  const [reason, setReason] = useState<(typeof REASONS)[number]>('unconscious');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const initialThemeRef = useRef(theme);

  useEffect(() => {
    const previous = initialThemeRef.current;
    setTheme('emergency');
    return () => setTheme(previous === 'emergency' ? 'dark' : previous);
  }, [setTheme]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-destructive bg-card p-5">
        <div className="flex min-w-0 items-center gap-3">
          <AlertOctagon className="h-7 w-7 shrink-0 text-destructive" aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold text-foreground">{t('title')}</h1>
            <p className="text-xs text-muted-foreground">{t('closedNotice')}</p>
          </div>
        </div>
        <select
          value={reason}
          disabled={sessionId !== null}
          onChange={(e) => setReason(e.target.value as typeof reason)}
          aria-label={t('reasonLabel')}
          className="min-h-12 rounded-xl sh-field sh-field-focus px-3 py-2 text-sm font-semibold"
        >
          {REASONS.map((r) => (
            <option key={r} value={r}>
              {t(`reasons.${r}`)}
            </option>
          ))}
        </select>
      </div>
      {sessionId ? (
        <EmergencyProfile sessionId={sessionId} onClosed={() => setSessionId(null)} />
      ) : (
        <IdentifyPanel reason={reason} onSession={setSessionId} />
      )}
    </div>
  );
}
