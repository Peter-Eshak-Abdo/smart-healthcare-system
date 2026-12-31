'use client';

import type { AdminSystemHealth, HealthState } from '@smarthealth/contracts';
import { useQuery } from '@tanstack/react-query';
import {
  Archive,
  BellRing,
  Bot,
  CircleCheck,
  CircleDashed,
  CircleX,
  Database,
  KeyRound,
  ListChecks,
  MessageSquare,
  PenLine,
  TriangleAlert,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { apiFetch } from '@/lib/api/client';
import { formatCairoDateTime } from '@/lib/format/date';

type Component = AdminSystemHealth['components'][number];

const ICON: Record<Component['name'], LucideIcon> = {
  database: Database,
  cache: Zap,
  encryption_keys: KeyRound,
  signing_keys: PenLine,
  ai_assistant: Bot,
  push: BellRing,
  sms: MessageSquare,
  notification_queue: ListChecks,
  backups: Archive,
};

const STATE: Record<HealthState, { icon: LucideIcon; text: string; box: string }> = {
  ok: { icon: CircleCheck, text: 'text-success', box: 'border-success/40 bg-success/10' },
  degraded: { icon: TriangleAlert, text: 'text-warning', box: 'border-warning/40 bg-warning-surface' },
  down: { icon: CircleX, text: 'text-destructive', box: 'border-destructive/40 bg-danger-surface' },
  off: { icon: CircleDashed, text: 'text-muted-foreground', box: 'border-border bg-muted' },
};

function duration(seconds: number): string {
  const [d, h, m] = [Math.floor(seconds / 86_400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60];
  return [d > 0 ? `${d}d` : '', d > 0 || h > 0 ? `${h}h` : '', `${m}m`].filter(Boolean).join(' ');
}

export function HealthMonitor() {
  const locale = useLocale() as 'ar' | 'en';
  const t = useTranslations('system');
  const query = useQuery({
    queryKey: ['admin-system-health'],
    queryFn: () => apiFetch<AdminSystemHealth>('/v1/admin/system-health', { locale }),
    refetchInterval: 60_000,
  });

  if (query.error) return <ProblemAlert error={query.error} />;
  const health = query.data;
  if (!health) return <p className="sh-glass rounded-2xl p-5 text-sm text-muted-foreground">{t('checking')}</p>;
  const overall = STATE[health.state];

  return (
    <section className="space-y-4" aria-labelledby="health-title" data-testid="health-monitor">
      <div className={`flex flex-wrap items-center gap-3 rounded-2xl border p-4 ${overall.box}`} role="status">
        <overall.icon className={`h-7 w-7 shrink-0 ${overall.text}`} aria-hidden="true" />
        <div className="min-w-0 flex-1 basis-56">
          <h2 id="health-title" className="text-base font-bold text-foreground" data-testid="health-overall">
            {t(`overall.${health.state}`)}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t('checkedAt', { time: formatCairoDateTime(health.checked_at, locale) })}
          </p>
        </div>
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
          {(
            [
              ['uptime', duration(health.uptime_sec)],
              ['memory', `${health.memory_mb} MB`],
              [
                'databaseReads',
                `${health.database_reads.today.toLocaleString('en')} / ${health.database_reads.daily_limit.toLocaleString('en')}`,
              ],
              ['version', `${health.version} (${health.commit.slice(0, 7)})`],
            ] as const
          ).map(([key, value]) => (
            <div key={key}>
              <dt className="text-muted-foreground">{t(key)}</dt>
              <dd className="clinical-num font-bold text-foreground">
                <bdi dir="ltr">{value}</bdi>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {health.components.map((c) => {
          const Icon = ICON[c.name];
          const state = STATE[c.state];
          return (
            <li key={c.name} data-testid={`health-${c.name}`} data-state={c.state} className="sh-glass flex items-start gap-3 rounded-2xl p-4">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-foreground">{t(`component.${c.name}`)}</p>
                <p className="text-xs text-muted-foreground">
                  {c.detail ? t(`detail.${c.detail}`) : c.value !== null ? t(`value.${c.name}`, { value: c.value }) : t('detail.none')}
                  {c.latency_ms !== null && ['database', 'cache'].includes(c.name) ? (
                    <>
                      {' · '}
                      <bdi dir="ltr">{c.latency_ms} ms</bdi>
                    </>
                  ) : null}
                </p>
              </div>
              <span className={`inline-flex shrink-0 items-center gap-1 text-xs font-bold ${state.text}`}>
                <state.icon className="h-4 w-4" aria-hidden="true" />
                {t(`state.${c.state}`)}
              </span>
            </li>
          );
        })}
      </ul>

      {health.ai.keys.length > 0 ? (
        <div className="sh-glass rounded-2xl p-5">
          <h3 className="text-sm font-bold text-foreground">{t('aiKeys')}</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('aiCalls', {
              gemini: health.ai.calls.gemini ?? 0,
              groq: health.ai.calls.groq ?? 0,
              rules: health.ai.calls.deterministic_fallback ?? 0,
            })}
          </p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {health.ai.keys.map((k, i) => (
              <li key={`${k.key}-${i}`} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-xs">
                <bdi dir="ltr" className="font-mono text-foreground">{k.key}</bdi>
                <span className={`text-end font-semibold ${k.state === 'ready' ? 'text-success' : 'text-warning'}`}>
                  {k.reason && k.retry_at
                    ? t(`keyResting.${k.reason}`, { time: formatCairoDateTime(k.retry_at, locale) })
                    : t('keyReady')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
