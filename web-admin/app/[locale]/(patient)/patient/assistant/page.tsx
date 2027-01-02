'use client';

import { Beat } from '@/components/skeletons/HoloSkeleton';
import { Bot, Mic, PhoneCall, Send, Square, ShieldCheck, Stethoscope, UserRound, Volume2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent, type ComponentProps } from 'react';
import { CalmCrisis, SpecialtyPicker, type TrustedContact } from '@/components/assistant/AssistantFallbacks';
import { OfflineReply } from '@/components/offline/OfflineChat';
import { AiOrb3D } from '@/components/three/AiOrb3D';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Evidence } from '@/components/care/AskAgent';
import { apiFetch } from '@/lib/api/client';
import { ApiRequestError } from '@/lib/api/errors';
import { detectSelfHarm, isAiUnavailable, type ManualSpecialty } from '@/lib/safety/crisis';
import { isOffline } from '@/lib/net/status';
import { loadAssistant, type OfflineAnswer } from '@/lib/offline/assistant';
import { useDictation } from '@/lib/voice/dictate';
import { readAlert, useSpeech } from '@/lib/voice/speak';
import { defineText, useText } from '@/lib/i18n/text';
import { cn } from '@/lib/utils';
import { WidgetBoundary } from '@/components/common/WidgetBoundary';

interface AssistantReply {
  triage: { level: string; red_flag: boolean };
  reply: { text: string; self_care?: string[]; warning_signs?: string[] };
  recommended_specialty?: { name?: { en: string; ar: string } } | null;
  follow_up_questions?: string[];
  emergency_action?: { phone: string } | null;
  evidence?: ComponentProps<typeof Evidence>;
}
interface Msg {
  from: 'me' | 'bot';
  text: string;
  redFlag?: boolean;
  specialty?: string;
  followUps?: string[];
  /** From the built-in assistant: no internet, or no AI service answered. */
  local?: OfflineAnswer;
  selfCare?: string[];
  evidence?: ComponentProps<typeof Evidence>;
}

const VOICE = defineText(
  {
    talk: 'اتكلم بدل ما تكتب', stop: 'كفاية كده', listening: 'سامعك… اتكلم', read: 'اقراهولي', quiet: 'وقّف القراية',
    note: 'المتصفح بيحوّل صوتك لكلام مكتوب، وممكن يستخدم خدمة الشركة اللي عملته. راجع الكلام قبل ما تبعته.',
    problem: { blocked: 'المتصفح مش سامح بالميكروفون. اسمح بيه من إعدادات الموقع أو اكتب.', silence: 'ما سمعتش حاجة. قرّب من الميكروفون وجرّب تاني.', service: 'خدمة الصوت مش شغالة دلوقتي. اكتب سؤالك.', unsupported: 'المتصفح ده مش بيحوّل الصوت لكتابة. جرّب Chrome أو Edge، أو اكتب سؤالك.' },
  },
  {
    talk: 'Speak instead of typing', stop: 'Stop', listening: 'Listening… speak now', read: 'Read aloud', quiet: 'Stop reading',
    note: 'Your browser turns your voice into text and may use the service of its maker. Read the text before you send it.',
    problem: { blocked: 'The browser does not allow the microphone. Allow it in the site settings, or type.', silence: 'I heard nothing. Move closer to the microphone and try again.', service: 'The voice service does not work right now. Please type.', unsupported: 'This browser cannot turn voice into text. Try Chrome or Edge, or type.' },
  },
);

/** Reads one answer aloud, with the advice under it. */
function ReadAloud({ text, locale }: { text: string; locale: 'ar' | 'en' }) {
  const v = useText(VOICE);
  const { speaking, toggle, supported } = useSpeech(locale);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(supported), [supported]);
  if (!ready) return null;
  const Icon = speaking ? Square : Volume2;
  return (
    <button type="button" data-testid="read-aloud" aria-pressed={speaking} onClick={() => toggle(text)} className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-background">
      <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
      {speaking ? v.quiet : v.read}
    </button>
  );
}

export default function PatientAssistantPage() {
  const t = useTranslations('patientPortal.assistant');
  const locale = useLocale() === 'en' ? 'en' : 'ar';
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [needsConsent, setNeedsConsent] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [emergency, setEmergency] = useState<string | null>(null);
  const [crisis, setCrisis] = useState<TrustedContact | null | undefined>(undefined); // undefined = closed
  const [pickSpecialty, setPickSpecialty] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const v = useText(VOICE);
  /** What was already typed stays in front of what is spoken. */
  const typed = useRef('');
  const voice = useDictation(locale, (heard) => setText([typed.current, heard].filter(Boolean).join(' ').slice(0, 2000)));

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, busy]);

  /** The third safety net behind Gemini and Groq: rules and answers that are part of the site. */
  const answerHere = async (q: string) => {
    const earlier = messages.filter((m) => m.from === 'me').map((m) => m.text);
    const local = (await loadAssistant()).answer(q, earlier);
    if (local.crisis) return void openCrisis();
    if (local.kind === 'emergency') setEmergency('123');
    setMessages((m) => [...m, { from: 'bot', text: local.text[locale], redFlag: local.kind === 'emergency', local }]);
    readAlert(local.text[locale], locale);
  };

  const deliver = async (q: string) => {
    setBusy(true);
    setError(null);
    try {
      if (isOffline()) return await answerHere(q);
      let sid = sessionId;
      if (!sid) {
        const s = await apiFetch<{ session_id: string }>('/v1/assistant/sessions', { method: 'POST', body: { locale } });
        sid = s.session_id;
        setSessionId(sid);
      }
      const res = await apiFetch<AssistantReply>(`/v1/assistant/sessions/${sid}/messages`, {
        method: 'POST',
        body: { text: q, client_message_id: crypto.randomUUID() },
      });
      if (res.triage.red_flag) setEmergency(res.emergency_action?.phone ?? '123');
      readAlert(res.reply.text, locale);
      setMessages((m) => [
        ...m,
        {
          from: 'bot',
          text: res.reply.text,
          redFlag: res.triage.red_flag,
          ...(res.recommended_specialty?.name ? { specialty: res.recommended_specialty.name[locale] } : {}),
          followUps: res.follow_up_questions ?? [],
          selfCare: res.reply.self_care ?? [],
          ...(res.evidence ? { evidence: res.evidence } : {}),
        },
      ]);
    } catch (e) {
      if (e instanceof ApiRequestError && e.problem.detail === 'consent_required') {
        setPending(q);
        setNeedsConsent(true);
      } else if (isAiUnavailable(e) || !(e instanceof ApiRequestError) || e.status >= 500 || e.status === 429) {
        await answerHere(q).catch(() => setPickSpecialty(true));
      } else {
        setPending(q);
        setError(e);
      }
    } finally {
      setBusy(false);
    }
  };

  const send = (e?: FormEvent, preset?: string) => {
    e?.preventDefault();
    const q = (preset ?? text).trim();
    if (!q || busy) return;
    setText('');
    // Local safety net: self-harm text is never sent to the AI (0 tokens, works offline).
    if (detectSelfHarm(q)) {
      void openCrisis();
      return;
    }
    setMessages((m) => [...m, { from: 'me', text: q }]);
    void deliver(q);
  };

  /** Shows the calm screen immediately, then fills in the closest trusted contact when it arrives. */
  const openCrisis = async () => {
    setCrisis(null);
    try {
      const res = await apiFetch<{ data: Array<{ full_name: string; phone: string; priority: number }> }>(
        '/v1/patients/me/emergency-contacts',
      );
      const first = [...res.data].sort((a, b) => a.priority - b.priority)[0];
      if (first) setCrisis({ name: first.full_name, phone: first.phone });
    } catch {
      /* the calm screen already works without a contact */
    }
  };

  const chooseSpecialty = (sp: ManualSpecialty) => {
    setPickSpecialty(false);
    setMessages((m) => [
      ...m,
      {
        from: 'bot',
        text:
          locale === 'ar'
            ? `تمام. اخترت ${sp.ar}. احجز مع دكتور ${sp.ar} وقوله على الأعراض. ولو الحالة طارئة اتصل 123 فوراً.`
            : `Okay, you chose ${sp.en}. Book a ${sp.en} visit and describe your symptoms. If it is an emergency, call 123 now.`,
        specialty: locale === 'ar' ? sp.ar : sp.en,
      },
    ]);
  };

  const acceptConsent = async () => {
    setBusy(true);
    try {
      await apiFetch('/v1/patients/me/consents', { method: 'POST', body: { type: 'ai_assistant', version: '1.0', granted: true } });
      setNeedsConsent(false);
      if (pending) void deliver(pending);
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="rounded-3xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <AiOrb3D
            size={56}
            state={
              emergency
                ? 'emergency'
                : busy
                  ? 'thinking'
                  : text.trim()
                    ? 'listening'
                    : messages.length > 0 && messages[messages.length - 1]?.specialty
                      ? 'guidance'
                      : 'idle'
            }
          />
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold text-foreground">{t('title')}</h1>
            <p className="text-sm text-muted-foreground">{t('intro')}</p>
          </div>
        </div>
      </div>

      {emergency ? (
        <div role="alert" data-testid="assistant-emergency" className="sh-pop-in rounded-3xl border-2 border-destructive bg-danger-surface p-5 text-center">
          <div className="mb-2 flex justify-center"><WidgetBoundary fallback={null}><AiOrb3D size={84} state="emergency" /></WidgetBoundary></div>
          <p className="text-lg font-bold text-destructive">{t('emergencyTitle')}</p>
          <a
            href={`tel:${emergency}`}
            className="mt-3 inline-flex items-center gap-2 rounded-2xl bg-destructive px-6 py-3 text-base font-bold text-destructive-foreground shadow-lg"
          >
            <PhoneCall className="h-5 w-5" aria-hidden="true" />
            {t('emergencyCall')}
          </a>
        </div>
      ) : null}

      <div className="min-h-[320px] space-y-3 rounded-3xl border border-border bg-card p-4 shadow-sm" data-testid="assistant-chat">
        {messages.length === 0 ? (
          <div className="flex min-h-72 flex-col items-center justify-center gap-4 text-center" data-testid="assistant-ideas">
            <p className="font-semibold text-foreground">{t('welcome')}</p>
            <div className="flex max-w-lg flex-wrap justify-center gap-2">
              {(['headache', 'fever', 'stomach', 'dose'] as const).map((id, i) => (
                <button key={id} type="button" style={{ animationDelay: `${i * 70}ms` }} onClick={() => send(undefined, t(`ideas.${id}`))} className="sh-bento-enter min-h-11 rounded-full border border-primary/40 bg-background px-4 text-sm text-foreground hover:bg-muted">
                  {t(`ideas.${id}`)}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {messages.map((m, i) => (
          <div key={i} className={cn('flex gap-2', m.from === 'me' ? 'flex-row-reverse' : '')}>
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                m.from === 'me' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
              )}
            >
              {m.from === 'me' ? <UserRound className="h-4 w-4" aria-hidden="true" /> : <Bot className="h-4 w-4" aria-hidden="true" />}
            </span>
            <div
              data-testid={m.from === 'bot' ? 'assistant-reply' : undefined}
              className={cn(
                'max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-7',
                m.from === 'me' ? 'bg-primary text-primary-foreground' : m.redFlag ? 'border border-destructive/40 bg-danger-surface text-foreground' : 'bg-muted text-foreground',
              )}
            >
              {m.local ? <OfflineReply answer={m.local} /> : <p className="whitespace-pre-line">{m.text}</p>}
              {m.local ? (
                <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {t('offlineNote')}
                  <button type="button" className="font-semibold text-primary underline" onClick={() => setPickSpecialty(true)}>{t('specialty')}</button>
                </p>
              ) : null}
              {m.selfCare && m.selfCare.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1 ps-5">
                  {m.selfCare.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              ) : null}
              {m.specialty ? (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs font-medium text-primary">
                  <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('specialty')}: {m.specialty}
                </p>
              ) : null}
              {m.from === 'bot' ? <ReadAloud locale={locale} text={[m.text, ...(m.selfCare ?? [])].join('. ')} /> : null}
              {m.evidence ? <Evidence {...m.evidence} /> : null}
              {m.followUps && m.followUps.length > 0 ? (
                <div className="mt-2">
                  <p className="text-xs text-muted-foreground">{t('followUps')}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {m.followUps.map((q) => (
                      <button key={q} type="button" onClick={() => send(undefined, q)} className="rounded-full border border-border bg-card px-2.5 py-1 text-xs hover:bg-muted">
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ))}
        {busy ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Beat className="h-4 w-4" />
            {t('thinking')}
          </p>
        ) : null}
        <div ref={endRef} />
      </div>

      {needsConsent ? (
        <div className="sh-pop-in rounded-3xl border border-primary/30 bg-primary/5 p-5" data-testid="assistant-consent">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="font-bold text-foreground">{t('consentTitle')}</h2>
          </div>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">{t('consentBody')}</p>
          <button
            type="button"
            data-testid="assistant-built-in"
            className="me-2 mt-3 rounded-xl border border-border px-5 py-2.5 text-sm font-semibold text-foreground"
            onClick={() => {
              setNeedsConsent(false);
              if (pending) void answerHere(pending);
            }}
          >
            {t('useBuiltIn')}
          </button>
          <button
            type="button"
            data-testid="assistant-consent-accept"
            onClick={() => void acceptConsent()}
            disabled={busy}
            className="mt-3 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {t('consentAccept')}
          </button>
        </div>
      ) : null}

      {error ? <ProblemAlert error={error} onRetry={pending ? () => void deliver(pending) : undefined} /> : null}

      <form onSubmit={send} className="flex min-w-0 gap-2">
        <input
          id="assistant-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('placeholder')}
          maxLength={2000}
          className="min-w-0 flex-1 rounded-2xl border border-input bg-card px-4 py-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
        />
        <button
          type="button"
          data-testid="assistant-mic"
          aria-pressed={voice.listening}
          aria-label={voice.listening ? v.stop : v.talk}
          title={voice.listening ? v.stop : v.talk}
          onClick={() => {
            typed.current = text.trim();
            voice.toggle();
          }}
          className={cn('inline-flex min-h-12 w-12 shrink-0 items-center justify-center rounded-2xl border', voice.listening ? 'animate-pulse border-destructive bg-danger-surface text-destructive motion-reduce:animate-none' : 'border-border bg-card text-primary hover:bg-muted')}
        >
          {voice.listening ? <Square className="h-5 w-5" aria-hidden="true" /> : <Mic className="h-5 w-5" aria-hidden="true" />}
        </button>
        <button
          type="submit"
          disabled={busy || !text.trim()}
          data-testid="assistant-send"
          className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50 sm:px-5"
        >
          <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
          {t('send')}
        </button>
      </form>
      {voice.listening || voice.problem ? (
        <div data-testid="assistant-voice" data-problem={voice.problem ?? undefined}>
          <p role="status" className={cn('text-sm font-semibold', voice.problem ? 'text-warning' : 'text-primary')}>{voice.problem ? v.problem[voice.problem] : v.listening}</p>
          {voice.listening ? <p className="mt-1 text-xs text-muted-foreground">{v.note}</p> : null}
        </div>
      ) : null}
      <p className="text-center text-xs text-muted-foreground">{t('disclaimer')}</p>
      {crisis !== undefined ? (
        <CalmCrisis arabic={locale === 'ar'} contact={crisis} onContinue={() => setCrisis(undefined)} />
      ) : null}
      {pickSpecialty ? (
        <SpecialtyPicker arabic={locale === 'ar'} onPick={chooseSpecialty} onClose={() => setPickSpecialty(false)} />
      ) : null}
    </div>
  );
}
