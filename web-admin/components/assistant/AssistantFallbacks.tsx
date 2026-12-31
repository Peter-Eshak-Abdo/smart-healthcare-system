'use client';

import { HeartHandshake, MessageSquareText, PhoneCall, Siren, Stethoscope, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
  AMBULANCE_NUMBER,
  MANUAL_SPECIALTIES,
  MENTAL_HEALTH_HOTLINE,
  type ManualSpecialty,
} from '@/lib/safety/crisis';
import { Overlay } from '@/components/common/Overlay';

export interface TrustedContact {
  name: string;
  phone: string;
}

/** Moves focus into a dialog when it opens and closes it on Escape. */
function useDialogFocus(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button, a[href]')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return ref;
}

/**
 * "إحنا معاك" — shown when the user's message suggests self-harm. Detection is local, the message is
 * never sent anywhere, and every action is a human lifeline.
 */
export function CalmCrisis({
  arabic,
  contact,
  onContinue,
}: {
  arabic: boolean;
  contact: TrustedContact | null;
  onContinue: () => void;
}) {
  const ref = useDialogFocus(onContinue);
  const smsBody = encodeURIComponent(
    arabic ? 'محتاج أتكلم معاك دلوقتي. ممكن تكلمني؟' : 'I need to talk to you right now. Can you call me?',
  );
  const btn = 'inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 text-base font-bold';
  return (
    <Overlay>
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4 backdrop-blur" data-testid="calm-crisis">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="calm-crisis-title"
        className="sh-pop-in w-full max-w-md space-y-4 rounded-3xl border border-border bg-card p-6 text-center shadow-xl"
      >
        <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-primary/15 motion-safe:animate-pulse">
          <HeartHandshake className="h-10 w-10 text-primary" aria-hidden="true" />
        </span>
        <h2 id="calm-crisis-title" className="text-2xl font-extrabold">
          {arabic ? 'إحنا معاك. إنت مش لوحدك.' : 'We are with you. You are not alone.'}
        </h2>
        <p className="leading-8">
          {arabic
            ? 'اللي بتمر بيه صعب، وإنك قلت كلامك ده خطوة شجاعة. في ناس تقدر تسمعك دلوقتي.'
            : 'What you are going through is hard, and saying it out loud took courage. There are people who can listen right now.'}
        </p>
        <a href={`tel:${MENTAL_HEALTH_HOTLINE}`} data-testid="crisis-hotline" className={`${btn} bg-primary text-primary-foreground`}>
          <PhoneCall className="h-5 w-5" aria-hidden="true" />
          {arabic ? 'كلّم خط الصحة النفسية' : 'Call the mental-health line'}
        </a>
        <a href={`tel:${AMBULANCE_NUMBER}`} data-testid="crisis-123" className={`${btn} bg-destructive text-destructive-foreground`}>
          <Siren className="h-5 w-5" aria-hidden="true" />
          {arabic ? 'اتصل بالإسعاف 123' : 'Call ambulance 123'}
        </a>
        {contact ? (
          <a
            href={`sms:${contact.phone}?body=${smsBody}`}
            data-testid="crisis-trusted"
            className={`${btn} border border-border`}
          >
            <MessageSquareText className="h-5 w-5" aria-hidden="true" />
            {arabic ? `ابعت لـ ${contact.name}` : `Message ${contact.name}`}
          </a>
        ) : (
          <p className="text-sm text-muted-foreground" data-testid="crisis-no-contact">
            {arabic ? 'ضيف شخص قريب منك في جهات الاتصال عشان نقدر نوصّله.' : 'Add a trusted contact in your contacts so we can reach them.'}
          </p>
        )}
        <button type="button" data-testid="crisis-continue" onClick={onContinue} className="min-h-11 w-full rounded-xl text-sm font-semibold underline">
          {arabic ? 'عايز/ة أكمّل كلام' : 'I want to keep talking'}
        </button>
        <p className="text-xs text-muted-foreground">
          {arabic
            ? 'الرسالة دي اتعالجت على جهازك بس ومتبعتتش لأي ذكاء اصطناعي.'
            : 'This message was handled on your device only and was not sent to any AI.'}
        </p>
      </div>
    </div>
    </Overlay>
  );
}

/** "اختار التخصص بنفسك" — shown when the AI assistant is down. */
export function SpecialtyPicker({
  arabic,
  onPick,
  onClose,
}: {
  arabic: boolean;
  onPick: (s: ManualSpecialty) => void;
  onClose: () => void;
}) {
  const ref = useDialogFocus(onClose);
  return (
    <Overlay>
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" data-testid="specialty-picker">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="specialty-title"
        className="sh-pop-in w-full max-w-md space-y-4 rounded-3xl border border-border bg-card p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id="specialty-title" className="text-xl font-bold">
              {arabic ? 'اختار التخصص بنفسك' : 'Choose the specialty yourself'}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {arabic
                ? 'المساعد الذكي مش متاح دلوقتي. اختار التخصص الأقرب لحالتك وهنوجّهك.'
                : 'The AI assistant is unavailable right now. Pick the closest specialty and we will guide you.'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={arabic ? 'إغلاق' : 'Close'} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-muted">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {MANUAL_SPECIALTIES.map((s) => (
            <button
              key={s.code}
              type="button"
              data-testid={`specialty-${s.code}`}
              onClick={() => onPick(s)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-muted px-4 text-sm font-semibold hover:bg-primary hover:text-primary-foreground"
            >
              <Stethoscope className="h-4 w-4" aria-hidden="true" />
              {arabic ? s.ar : s.en}
            </button>
          ))}
        </div>
        <a href={`tel:${AMBULANCE_NUMBER}`} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-destructive">
          <PhoneCall className="h-4 w-4" aria-hidden="true" />
          {arabic ? 'حالة طارئة؟ اتصل 123' : 'Emergency? Call 123'}
        </a>
      </div>
    </div>
    </Overlay>
  );
}
