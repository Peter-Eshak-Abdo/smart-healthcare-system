'use client';

import type { ClinicalAnswerSchema } from '@smarthealth/contracts';
import { AlertTriangle, BadgeCheck, Library, PhoneCall, Send, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { z } from 'zod';
import { Chip, type Tone } from '@/components/care/ui';
import { BTN_DANGER, BTN_PRIMARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { useSend } from '@/lib/api/hooks';
import { defineText, useLang, useText } from '@/lib/i18n/text';

type Answer = z.infer<typeof ClinicalAnswerSchema>;
const TEXT = defineText(
  {
    title: 'اسأل مساعد الأدوية', doctor: 'اسأل عن جرعة أو تعارض أو بديل أو موانع استعمال. الإجابة من قاعدة الأدوية المصرية بس، وبتتراجع قبل ما توصلك.', pharmacy: 'اسأل عن تعارض دوائين أو بديل أو تحذير قبل الصرف. الإجابة من قاعدة الأدوية المصرية بس، وبتتراجع قبل ما توصلك.', place: 'مثال: ينفع كونكور مع بروفين؟', ask: 'اسأل', sources: 'المصادر', checks: 'مراحل المراجعة', again: 'اتصلّحت بعد المراجعة', call: 'اتصل بالإسعاف',
    confidence: { high: 'ثقة عالية', medium: 'ثقة متوسطة', low: 'ثقة ضعيفة، راجعها بنفسك' }, kind: { drug: 'دوا', interaction: 'تعارض', triage: 'دليل أعراض', alternative: 'بديل' }, examples: ['ينفع كونكور مع بروفين؟', 'بديل أوجمنتين بنفس المادة', 'موانع استعمال الميتفورمين'],
  },
  {
    title: 'Ask the medicine assistant', doctor: 'Ask about a dose, an interaction, a substitute or a contraindication. Answers come only from the Egyptian medicine database and are checked before you see them.', pharmacy: 'Ask about two medicines together, a substitute or a warning before you dispense. Answers come only from the Egyptian medicine database and are checked before you see them.', place: 'For example: can Concor be taken with Brufen?', ask: 'Ask', sources: 'Sources', checks: 'Steps of the check', again: 'Corrected after the check', call: 'Call an ambulance',
    confidence: { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence, check it yourself' }, kind: { drug: 'Medicine', interaction: 'Interaction', triage: 'Symptom guide', alternative: 'Substitute' }, examples: ['Can Concor be taken with Brufen?', 'A substitute for Augmentin with the same ingredient', 'Contraindications of metformin'],
  },
);
const SURE: Record<Answer['confidence'], Tone> = { high: 'good', medium: 'warn', low: 'bad' };

/** Where an answer comes from and how sure it is. Also used under the replies of the patient's assistant. */
export function Evidence({ confidence, sources }: { confidence: Answer['confidence']; sources: Answer['sources'] }) {
  const t = useText(TEXT);
  return (
    <div data-testid="evidence" className="mt-3 space-y-2 border-t border-border pt-3">
      <Chip tone={SURE[confidence]}><BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />{t.confidence[confidence]}</Chip>
      {sources.length ? (
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-semibold text-muted-foreground"><Library className="h-4 w-4" aria-hidden="true" />{t.sources} ({sources.length})</summary>
          <ul className="space-y-1 text-xs text-foreground">{sources.map((s) => <li key={`${s.kind}-${s.id}`}><span className="text-muted-foreground">{t.kind[s.kind]}:</span> <bdi>{s.title}</bdi></li>)}</ul>
        </details>
      ) : null}
    </div>
  );
}

/** The question box of doctors and pharmacists. With a patient the saved medicines and allergies are part of the check. */
export function AskAgent({ of, patientId }: { of: 'doctor' | 'pharmacy'; patientId?: string }) {
  const t = useText(TEXT);
  const { locale } = useLang();
  const [text, setText] = useState('');
  const ask = useSend<Answer>();
  const go = (question: string) => {
    if (question.trim().length < 3) return;
    setText(question);
    ask.mutate({ path: '/v1/ai/ask', body: { question: question.trim(), locale, ...(patientId ? { patient_id: patientId } : {}) } });
  };
  const a = ask.data;
  return (
    <Section icon={Sparkles} title={t.title} testId="ask-agent" className="mx-auto max-w-3xl">
      <p className="mb-4 text-sm text-muted-foreground">{t[of]}</p>
      <form className="flex gap-2" data-guide="ask" onSubmit={(e) => { e.preventDefault(); go(text); }}>
        <input data-testid="ask-input" aria-label={t.ask} placeholder={t.place} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} className={FIELD} />
        <button type="submit" data-testid="ask-go" className={BTN_PRIMARY} disabled={ask.isPending || text.trim().length < 3}><Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />{t.ask}</button>
      </form>
      {!a && !ask.isPending ? <div className="mt-3 flex flex-wrap gap-2">{t.examples.map((e) => <button key={e} type="button" className="min-h-11 rounded-xl border border-dashed border-border px-3 text-xs font-semibold text-muted-foreground hover:text-foreground" onClick={() => go(e)}>{e}</button>)}</div> : null}
      {ask.error ? <ProblemAlert error={ask.error} className="mt-4" /> : null}
      {ask.isPending ? <div className="mt-4"><SkeletonRows shape="chat" /></div> : null}
      {a && !ask.isPending ? (
        <article data-testid="answer" data-scope={a.scope} className="mt-5 space-y-4 rounded-2xl border border-border bg-background p-4">
          {a.warnings.map((w, i) => (
            <p key={i} className={`flex items-start gap-2 rounded-xl p-3 text-sm text-foreground ${w.severity === 'minor' ? 'bg-muted' : 'bg-danger-surface'}`}><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden="true" /><span><b className="block">{w.title}</b>{w.text}</span></p>
          ))}
          <p className="whitespace-pre-line text-sm leading-7 text-foreground">{a.answer}</p>
          {a.highlights.length ? <ul className="list-disc space-y-1 ps-5 text-sm font-semibold text-foreground">{a.highlights.map((h) => <li key={h}>{h}</li>)}</ul> : null}
          {a.emergency_phone ? <a href={`tel:${a.emergency_phone}`} className={BTN_DANGER}><PhoneCall className="h-4 w-4" aria-hidden="true" />{t.call} {a.emergency_phone}</a> : null}
          <Evidence confidence={a.confidence} sources={a.sources} />
          <details><summary className="min-h-11 cursor-pointer py-2 text-xs font-semibold text-muted-foreground">{t.checks}{a.regenerated ? ` · ${t.again}` : ''}</summary><ol className="list-decimal space-y-1 ps-5 text-xs text-muted-foreground">{a.checks.map((c, i) => <li key={i}>{c.ok ? '✓' : '✗'} {c.note}</li>)}</ol></details>
          <p className="text-xs text-muted-foreground">{a.disclaimer}</p>
        </article>
      ) : null}
    </Section>
  );
}
