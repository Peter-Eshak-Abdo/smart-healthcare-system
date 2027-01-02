'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, History, ShieldAlert, UserRound, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { type AccessLogEntry, type Grant, useFormat } from '@/components/patient/patient-api';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';
import { cn } from '@/lib/utils';

export default function PatientAccessPage() {
  const t = useTranslations('patientPortal.access');
  const tShare = useTranslations('patientPortal.share');
  const tRole = useTranslations('auth.roles');
  const f = useFormat();
  const qc = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  const grants = useQuery({
    queryKey: ['my-grants'],
    queryFn: () => apiFetch<{ data: Grant[] }>('/v1/patients/me/access-grants'),
  });
  const log = useQuery({
    queryKey: ['my-access-log'],
    queryFn: () => apiFetch<{ data: AccessLogEntry[] }>('/v1/patients/me/access-log'),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => apiFetch(`/v1/patients/me/access-grants/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setConfirming(null);
      void qc.invalidateQueries({ queryKey: ['my-grants'] });
      void qc.invalidateQueries({ queryKey: ['my-access-log'] });
    },
    onError: (e) => setError(e),
  });

  const label = (action: string) => (t.has(`actions.${action}` as never) ? t(`actions.${action}` as never) : t('actions.OTHER'));

  return (
    <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-2">
      <Section icon={Users} title={t('doctors')} testId="grants">
        {grants.error ? <ProblemAlert error={grants.error} onRetry={() => void grants.refetch()} /> : null}
        {error ? <ProblemAlert error={error} /> : null}
        {grants.isLoading ? <SkeletonRows shape="timeline" rows={2} /> : null}
        {grants.data && grants.data.data.length === 0 ? <Muted>{t('noDoctors')}</Muted> : null}
        <ul className="space-y-3">
          {(grants.data?.data ?? []).map((g) => (
            <li key={g.id} className="rounded-2xl border border-border bg-background p-4" data-testid="grant">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/12 text-primary">
                  <UserRound className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-foreground">{g.practitioner.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {g.scope === 'read_only' ? tShare('scopeRead') : tShare('scopeReadWrite')} · {t('until')} {f.date(g.expires_at)}
                  </p>
                </div>
              </div>
              {confirming === g.id ? (
                <div className="mt-3 rounded-xl bg-danger-surface p-3 text-sm">
                  <p className="text-foreground">{t('revokeConfirm')}</p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      data-testid="revoke-confirm"
                      onClick={() => revoke.mutate(g.id)}
                      disabled={revoke.isPending}
                      className="rounded-xl bg-destructive px-3 py-1.5 text-xs font-semibold text-destructive-foreground disabled:opacity-60"
                    >
                      {t('revoke')}
                    </button>
                    <button type="button" onClick={() => setConfirming(null)} className="rounded-xl border border-border px-3 py-1.5 text-xs">
                      ✕
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirming(g.id)}
                  className="mt-3 rounded-xl border border-destructive/40 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-danger-surface"
                >
                  {t('revoke')}
                </button>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section icon={History} title={t('log')} testId="access-log">
        {log.error ? <ProblemAlert error={log.error} onRetry={() => void log.refetch()} /> : null}
        {log.isLoading ? <SkeletonRows shape="timeline" rows={4} /> : null}
        {log.data && log.data.data.length === 0 ? <Muted>{t('noLog')}</Muted> : null}
        <ul className="space-y-2">
          {(log.data?.data ?? []).map((e) => {
            const emergency = e.action.startsWith('EMERGENCY');
            return (
              <li
                key={e.id}
                className={cn(
                  'flex items-start gap-3 rounded-xl p-3 text-sm',
                  emergency ? 'border border-destructive/30 bg-danger-surface' : 'bg-muted/50',
                )}
              >
                {emergency ? (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                ) : (
                  <Eye className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-foreground">
                    <span className="font-semibold">{e.actor_name}</span> — {label(e.action)}
                  </p>
                  <p className="text-xs text-muted-foreground" data-testid="log-who">
                    {[tRole.has(e.actor_role as never) ? tRole(e.actor_role as never) : null, e.facility, f.dateTime(e.occurred_at)].filter(Boolean).join(' · ')}
                  </p>
                  {e.reason ? <p className="text-xs font-semibold text-foreground">{t('reasons.title')}: {t.has(`reasons.${e.reason}` as never) ? t(`reasons.${e.reason}` as never) : t('reasons.other')}</p> : null}
                </div>
                {emergency ? <span className="text-xs font-bold text-destructive">{t('emergency')}</span> : null}
              </li>
            );
          })}
        </ul>
      </Section>
    </div>
  );
}
