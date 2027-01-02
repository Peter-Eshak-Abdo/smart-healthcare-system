'use client';

import type { AdminNotificationsResponseSchema } from '@smarthealth/contracts';
import { useQuery } from '@tanstack/react-query';
import { BellRing } from 'lucide-react';
import type { z } from 'zod';
import { Chip } from '@/components/care/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';
import { cairoFormat } from '@/lib/cairo';
import { defineText, useLang, useText } from '@/lib/i18n/text';

type Messages = z.infer<typeof AdminNotificationsResponseSchema>;
const TEXT = defineText(
  {
    title: 'الإشعارات اللي اتبعتت', hint: 'آخر ٣٠ رسالة، من غير اسم اللي راحتله. «وصلت للخدمة» يعني خدمة الإشعارات استلمتها.', none: 'مفيش رسايل لسه',
    channels: { onesignal: 'OneSignal', webpush: 'Web Push بتاعنا', fcm: 'Firebase', sms: 'رسايل SMS' }, on: 'شغال', off: 'مقفول',
    status: { pending: 'مستنية', sent: 'اتبعتت', failed: 'فشلت' }, accepted: 'وصلت للخدمة', failed: 'موصلتش', inbox: 'في صندوق الإشعارات بس: مفيش جهاز مربوط أو صاحب الحساب قافلها', tries: 'محاولات',
  },
  {
    title: 'Messages sent', hint: 'The newest 30, without who they were for. “Accepted” means the push service took the message.', none: 'No messages yet',
    channels: { onesignal: 'OneSignal', webpush: 'Our own web push', fcm: 'Firebase', sms: 'SMS' }, on: 'on', off: 'off',
    status: { pending: 'Waiting', sent: 'Sent', failed: 'Failed' }, accepted: 'accepted', failed: 'not delivered', inbox: 'Only in the inbox: no device is linked, or the person switched it off', tries: 'attempts',
  },
);

/** What happened to each message, and which services are connected. */
export function MessagesPanel() {
  const t = useText(TEXT);
  const { locale, pick } = useLang();
  const fmt = cairoFormat(locale);
  const q = useQuery({ queryKey: ['/v1/admin/notifications'], queryFn: () => apiFetch<Messages>('/v1/admin/notifications') });
  const d = q.data;
  return (
    <Section icon={BellRing} title={t.title} testId="admin-messages">
      {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
      {q.isLoading ? <SkeletonRows /> : null}
      {d ? (
        <>
          <ul className="mb-3 flex flex-wrap gap-2">
            {(Object.entries(d.channels) as Array<[keyof Messages['channels'], boolean]>).map(([c, on]) => (
              <li key={c}><Chip testId={`channel-${c}`} value={on ? 'on' : 'off'} tone={on ? 'good' : 'info'}>{t.channels[c]}: {on ? t.on : t.off}</Chip></li>
            ))}
          </ul>
          <p className="mb-3 text-sm text-muted-foreground">{t.hint}</p>
          {d.data.length === 0 ? <EmptyState title={t.none} /> : null}
          <ul className="max-h-96 divide-y divide-border overflow-y-auto" tabIndex={0} aria-label={t.title}>
            {d.data.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">{pick(m.title)}</p>
                  <p className="text-xs text-muted-foreground">
                    {m.delivery.map((r) => [t.channels[r.channel], r.sent ? `${r.sent} ${t.accepted}` : null, r.failed ? `${r.failed} ${t.failed}` : null].filter(Boolean).join(' · ')).join(' | ')}
                    {m.channel === 'push' && m.status === 'sent' && m.delivery.length === 0 ? t.inbox : null}
                    {m.status !== 'sent' && m.attempts > 0 ? `${m.attempts} ${t.tries}` : null}
                  </p>
                </div>
                <div className="flex items-center gap-2"><Chip tone={m.status === 'sent' ? 'good' : m.status === 'failed' ? 'bad' : 'info'}>{t.status[m.status]}</Chip><span className="clinical-num text-xs text-muted-foreground">{fmt.when(m.created_at)}</span></div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Section>
  );
}
