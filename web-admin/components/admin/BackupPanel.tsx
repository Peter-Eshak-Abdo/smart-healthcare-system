'use client';

import { Beat } from '@/components/skeletons/HoloSkeleton';
import type { BackupDto, BackupsResponseSchema, VerifyBackupResponseSchema } from '@smarthealth/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Download, ShieldCheck } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { apiFetch, apiFetchBlob } from '@/lib/api/client';
import { isApiErrorCode } from '@/lib/api/errors';
import { reauthenticateWithPassword } from '@/lib/auth/reauthenticate';
import { formatCairoDateTime } from '@/lib/format/date';
import { PasswordField } from '@/components/common/PasswordField';

type Backups = z.infer<typeof BackupsResponseSchema>;
type Verdict = z.infer<typeof VerifyBackupResponseSchema>;

const KEY = ['admin-backups'];
const size = (bytes: number) => (bytes < 1_048_576 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1_048_576).toFixed(1)} MB`);

const STATUS_STYLE: Record<BackupDto['status'], string> = {
  completed: 'text-success',
  running: 'text-primary',
  failed: 'text-destructive',
};

export function BackupPanel() {
  const locale = useLocale() as 'ar' | 'en';
  const t = useTranslations('system.backup');
  const client = useQueryClient();
  const [full, setFull] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  /** Set when the API wants the password again before it hands out the file. */
  const [askPasswordFor, setAskPasswordFor] = useState<BackupDto | null>(null);
  const [password, setPassword] = useState('');
  const [wrongPassword, setWrongPassword] = useState(false);

  const list = useQuery({
    queryKey: KEY,
    queryFn: () => apiFetch<Backups>('/v1/admin/backups', { locale }),
    refetchInterval: (q) => (q.state.data?.data.some((b) => b.status === 'running') ? 2_000 : 60_000),
  });
  const running = list.data?.data.some((b) => b.status === 'running') ?? false;

  const start = useMutation({
    mutationFn: () =>
      apiFetch<BackupDto>('/v1/admin/backups', { method: 'POST', locale, body: { scope: full ? 'full' : 'clinical' } }),
    onSuccess: () => setMessage(null),
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });

  const verify = useMutation({
    mutationFn: (b: BackupDto) => apiFetch<Verdict>(`/v1/admin/backups/${b.id}/verify`, { method: 'POST', locale, body: {} }),
    onSuccess: (r) => {
      setMessage({
        ok: r.ok,
        text: r.ok
          ? t('verified', { documents: r.document_count, accounts: r.account_count, seconds: (r.duration_ms / 1000).toFixed(1) })
          : t('damaged'),
      });
      void client.invalidateQueries({ queryKey: KEY });
    },
  });

  const download = useMutation({
    mutationFn: async (b: BackupDto) => {
      const { blob, filename } = await apiFetchBlob(`/v1/admin/backups/${b.id}/download`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename ?? `smarthealth-${b.id}.shbk`;
      a.click();
      URL.revokeObjectURL(url);
    },
    onSuccess: () => setAskPasswordFor(null),
    onError: (err, b) => {
      if (isApiErrorCode(err, 'AUTH_STEP_UP_REQUIRED')) setAskPasswordFor(b);
    },
  });

  const confirmPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!askPasswordFor) return;
    setWrongPassword(false);
    try {
      await reauthenticateWithPassword(password);
    } catch {
      setWrongPassword(true);
      return;
    }
    setPassword('');
    download.mutate(askPasswordFor);
  };

  const error = start.error ?? verify.error ?? (isApiErrorCode(download.error, 'AUTH_STEP_UP_REQUIRED') ? null : download.error) ?? list.error;
  const policy = list.data?.policy;

  return (
    <section className="space-y-4" aria-labelledby="backup-title" data-testid="backup-panel">
      <div className="sh-glass rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 basis-64">
            <h2 id="backup-title" className="flex items-center gap-2 text-base font-bold text-foreground">
              <Archive className="h-5 w-5 text-primary" aria-hidden="true" />
              {t('title')}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">{t('about')}</p>
            {policy ? (
              <p className="mt-2 text-xs font-semibold text-foreground">
                {t('policy', {
                  daily: policy.keep_daily,
                  weekly: policy.keep_weekly,
                  monthly: policy.keep_monthly,
                  rpo: policy.rpo_hours,
                  rto: policy.rto_minutes,
                })}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              data-testid="start-backup"
              disabled={start.isPending || running}
              onClick={() => start.mutate()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-60"
            >
              {running ? <Beat className="h-4 w-4" /> : <Archive className="h-4 w-4" aria-hidden="true" />}
              {running ? t('running') : t('start')}
            </button>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} />
              {t('includeReference')}
            </label>
          </div>
        </div>
      </div>

      {error ? <ProblemAlert error={error} /> : null}
      {message ? (
        <p
          role="status"
          data-testid="backup-message"
          className={`rounded-2xl border p-3 text-sm font-semibold ${
            message.ok ? 'border-success/40 bg-success/10 text-success' : 'border-destructive/40 bg-danger-surface text-destructive'
          }`}
        >
          {message.text}
        </p>
      ) : null}

      {askPasswordFor ? (
        <form onSubmit={(e) => void confirmPassword(e)} className="sh-glass flex flex-wrap items-end gap-3 rounded-2xl p-4">
          <div className="min-w-0 flex-1 basis-56">
            <label htmlFor="backup-password" className="mb-1 block text-xs font-semibold text-foreground">{t('passwordAgain')}</label>
            <PasswordField
              id="backup-password"
              required
              autoFocus
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={wrongPassword ? t('wrongPassword') : null}
            />
          </div>
          <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">
            {t('confirmDownload')}
          </button>
        </form>
      ) : null}

      <ul className="space-y-2">
        {list.data?.data.length === 0 ? (
          <li className="sh-glass rounded-2xl p-5 text-center text-sm text-muted-foreground">{t('none')}</li>
        ) : null}
        {list.data?.data.map((b) => (
          <li key={b.id} data-testid="backup-row" data-status={b.status} className="sh-glass flex flex-wrap items-center gap-3 rounded-2xl p-4">
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-sm font-bold text-foreground">{formatCairoDateTime(b.started_at, locale)}</p>
              <p className="text-xs text-muted-foreground">
                <span className={`font-bold ${STATUS_STYLE[b.status]}`}>{t(`status.${b.status}`)}</span>
                {' · '}
                {t(`trigger.${b.trigger}`)}
                {b.status === 'completed' ? (
                  <>
                    {' · '}
                    {t('contents', { documents: b.document_count, accounts: b.account_count })}
                    {' · '}
                    <bdi dir="ltr">{size(b.size_bytes)}</bdi>
                  </>
                ) : null}
              </p>
              {b.verified_at ? (
                <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-success">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('checkedAt', { time: formatCairoDateTime(b.verified_at, locale) })}
                </p>
              ) : null}
            </div>
            {b.status === 'completed' ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={verify.isPending}
                  onClick={() => verify.mutate(b)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-xs font-bold text-foreground hover:bg-muted disabled:opacity-60"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {verify.isPending && verify.variables.id === b.id ? t('verifying') : t('verify')}
                </button>
                <button
                  type="button"
                  disabled={download.isPending}
                  onClick={() => download.mutate(b)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-xs font-bold text-foreground hover:bg-muted disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('download')}
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      <details className="sh-glass rounded-2xl p-4 text-xs text-muted-foreground">
        <summary className="cursor-pointer text-sm font-bold text-foreground">{t('restoreTitle')}</summary>
        <p className="mt-2">{t('restoreBody')}</p>
        <pre dir="ltr" className="mt-2 overflow-x-auto rounded-xl bg-muted p-3 text-start font-mono text-[11px] text-foreground">
          {'npm run backup -w backend-api -- restore --file=backup.shbk\nnpm run backup -w backend-api -- restore --file=backup.shbk --apply'}
        </pre>
      </details>
    </section>
  );
}
