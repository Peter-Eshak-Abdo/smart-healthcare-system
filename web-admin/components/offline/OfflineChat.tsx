'use client';

import { Bot, PhoneCall, Send, TriangleAlert, UserRound } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BTN_PRIMARY, FIELD } from '@/components/common/controls';
import { loadAssistant, type OfflineAnswer } from '@/lib/offline/assistant';
import { AMBULANCE_NUMBER, MENTAL_HEALTH_HOTLINE } from '@/lib/safety/crisis';
import { cn } from '@/lib/utils';
import { readAlert } from '@/lib/voice/speak';

interface Line {
  from: 'me' | 'bot';
  text: string;
  answer?: OfflineAnswer;
}

/** One answer of the built-in assistant: what it is, what to do, when to worry, whom to call. */
export function OfflineReply({ answer }: { answer: OfflineAnswer }) {
  const t = useTranslations('hub.assistant');
  const locale = useLocale() === 'en' ? 'en' : 'ar';
  const call = answer.crisis
    ? { href: `tel:${MENTAL_HEALTH_HOTLINE}`, label: t('helpline') }
    : answer.kind === 'emergency'
      ? { href: `tel:${AMBULANCE_NUMBER}`, label: t('call') }
      : null;
  return (
    <div className="space-y-2" data-kind={answer.kind} data-testid="offline-answer">
      <p className="whitespace-pre-line">{answer.text[locale]}</p>
      {answer.steps[locale].length > 0 ? (
        <div>
          <p className="font-bold">{t('steps')}</p>
          <ol className="list-decimal space-y-1 ps-5">
            {answer.steps[locale].map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
      ) : null}
      {answer.warn ? (
        <p className="flex items-start gap-2 rounded-xl bg-warning-surface p-2.5 text-warning">
          <TriangleAlert className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <b>{t('warn')}:</b> {answer.warn[locale]}
          </span>
        </p>
      ) : null}
      {call ? (
        <a href={call.href} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-destructive px-5 font-bold text-destructive-foreground">
          <PhoneCall className="h-5 w-5" aria-hidden="true" />
          {call.label}
        </a>
      ) : null}
    </div>
  );
}

export function OfflineChat() {
  const t = useTranslations('hub.assistant');
  const locale = useLocale() === 'en' ? 'en' : 'ar';
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadAssistant().catch(() => setFailed(true));
  }, []);
  useEffect(() => {
    if (lines.length > 0) end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [lines]);

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    const question = text.trim();
    if (!question) return;
    setText('');
    const earlier = lines.filter((l) => l.from === 'me').map((l) => l.text);
    setLines((l) => [...l, { from: 'me', text: question }]);
    try {
      const answer = (await loadAssistant()).answer(question, earlier);
      setFailed(false);
      setLines((l) => [...l, { from: 'bot', text: answer.text[locale], answer }]);
      readAlert(answer.text[locale], locale);
    } catch {
      setFailed(true);
    }
  };

  return (
    <div className="space-y-3" data-testid="offline-chat">
      <div className="max-h-[55vh] min-h-48 space-y-3 overflow-y-auto rounded-2xl border border-border bg-background p-3" aria-live="polite">
        <Bubble from="bot">{t('hello')}</Bubble>
        {lines.map((l, i) => (
          <Bubble key={i} from={l.from} alarm={l.answer?.kind === 'emergency'}>
            {l.answer ? <OfflineReply answer={l.answer} /> : l.text}
          </Bubble>
        ))}
        <div ref={end} />
      </div>
      {failed ? <p role="alert" className="rounded-xl bg-warning-surface p-3 text-sm text-warning">{t('failed')}</p> : null}
      <form onSubmit={(e) => void ask(e)} className="flex gap-2">
        <input
          data-testid="offline-question"
          aria-label={t('placeholder')}
          placeholder={t('placeholder')}
          value={text}
          maxLength={500}
          onChange={(e) => setText(e.target.value)}
          className={`${FIELD} min-w-0 flex-1`}
        />
        <button type="submit" data-testid="offline-send" className={BTN_PRIMARY} disabled={!text.trim()}>
          <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
          {t('send')}
        </button>
      </form>
      <p className="text-center text-xs text-muted-foreground">{t('note')}</p>
    </div>
  );
}

function Bubble({ from, alarm, children }: { from: 'me' | 'bot'; alarm?: boolean; children: React.ReactNode }) {
  const Icon = from === 'me' ? UserRound : Bot;
  return (
    <div className={cn('sh-pop-in flex gap-2', from === 'me' && 'flex-row-reverse')}>
      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', from === 'me' ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className={cn('max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-7', from === 'me' ? 'bg-primary text-primary-foreground' : alarm ? 'border border-destructive/50 bg-danger-surface' : 'bg-muted')}>
        {children}
      </div>
    </div>
  );
}
