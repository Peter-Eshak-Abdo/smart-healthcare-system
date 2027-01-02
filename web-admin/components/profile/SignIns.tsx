'use client';

import type { SignInsResponseSchema } from '@smarthealth/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { LogOut, Monitor, Smartphone } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { z } from 'zod';
import { AskButton, Chip } from '@/components/care/ui';
import { BTN_SECONDARY } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { useGet, useSend } from '@/lib/api/hooks';
import { cairoFormat } from '@/lib/cairo';
import { signOutFirebaseBrowser } from '@/lib/firebase/client';
import { defineText, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  {
    title: 'الأجهزة الداخلة على حسابك', hint: 'لو شفت جهاز مش بتاعك، خرّجه وغيّر كلمة السر.', here: 'الجهاز ده', since: 'دخل', seen: 'آخر استخدام', app: 'التطبيق', web: 'الموقع',
    end: 'خرّجه', endAsk: 'الجهاز ده هيحتاج يسجل دخول من جديد. متأكد؟', others: 'خرّج كل الأجهزة التانية', othersAsk: 'كل الأجهزة هتخرج ما عدا ده. متأكد؟',
    all: 'خرّج كل الأجهزة وأنا كمان', allAsk: 'هتخرج من هنا ومن كل مكان، وهتحتاج تسجل دخول من جديد. متأكد؟', more: 'اعرض الباقي', unknown: 'جهاز غير معروف',
  },
  {
    title: 'Devices signed in to your account', hint: 'If you see a device that is not yours, sign it out and change your password.', here: 'This device', since: 'Signed in', seen: 'Last used', app: 'App', web: 'Website',
    end: 'Sign out', endAsk: 'This device will need to sign in again. Are you sure?', others: 'Sign out all other devices', othersAsk: 'Every device except this one is signed out. Are you sure?',
    all: 'Sign out everywhere, here too', allAsk: 'You are signed out here and everywhere else, and need to sign in again. Are you sure?', more: 'Show the rest', unknown: 'Unknown device',
  },
);
const PATH = '/v1/auth/sessions';
const FIRST = 5;

export function SignIns() {
  const t = useText(TEXT);
  const { locale, prefix } = useLang();
  const { when } = cairoFormat(locale);
  const router = useRouter();
  const qc = useQueryClient();
  const [leaving, setLeaving] = useState(false);
  const [all, setAll] = useState(false);
  const q = useGet<z.infer<typeof SignInsResponseSchema>>(PATH);
  const send = useSend({ refresh: [PATH] });
  const rows = q.data?.data ?? [];
  const everywhere = async () => {
    setLeaving(true);
    await signOutFirebaseBrowser();
    qc.clear();
    router.replace(`${prefix}/login` as never);
    router.refresh();
  };
  return (
    <Section icon={Monitor} title={t.title} testId="sign-ins">
      <p className="mb-4 text-sm leading-7 text-muted-foreground">{t.hint}</p>
      {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
      {send.error ? <ProblemAlert error={send.error} className="mb-4" /> : null}
      {q.isLoading ? <SkeletonRows rows={2} /> : null}
      <ul className="space-y-2">
        {rows.filter((s, i) => all || s.current || i < FIRST).map((s) => {
          const Icon = s.client === 'app' || /Android|iOS/.test(s.device) ? Smartphone : Monitor;
          return (
            <li key={s.id} data-testid="sign-in-row" data-current={s.current} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-background p-3">
              <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold text-foreground"><bdi>{s.device === 'Unknown device' ? t.unknown : s.device}</bdi>{s.current ? <Chip tone="good">{t.here}</Chip> : null}</p>
                <p className="text-xs text-muted-foreground">{s.client === 'app' ? t.app : t.web} · {t.since} {when(s.signed_in_at)} · {t.seen} {when(s.last_seen_at)}</p>
              </div>
              {s.current ? null : <AskButton danger reason={false} testId="end-sign-in" label={t.end} question={t.endAsk} onSend={() => send.mutate({ path: `${PATH}/${s.id}`, method: 'DELETE' })} />}
            </li>
          );
        })}
      </ul>
      {!all && rows.length > FIRST ? <button type="button" data-testid="all-sign-ins" className={`${BTN_SECONDARY} mt-3`} onClick={() => setAll(true)}>{t.more}</button> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {rows.some((s) => !s.current) ? <AskButton reason={false} testId="end-others" label={t.others} question={t.othersAsk} disabled={send.isPending} onSend={() => send.mutate({ path: `${PATH}/end-others` })} /> : null}
        <AskButton danger reason={false} testId="sign-out-everywhere" icon={LogOut} label={t.all} question={t.allAsk} disabled={leaving} onSend={() => void everywhere()} />
      </div>
    </Section>
  );
}
