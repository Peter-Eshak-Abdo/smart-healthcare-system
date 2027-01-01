'use client';

import { HoloLoader } from '@/components/skeletons/HoloSkeleton';
import type {
  AdminAuditEventsResponseSchema,
  AdminAuditIntegrityResponseSchema,
} from '@smarthealth/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Download, ShieldCheck } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { apiFetch } from '@/lib/api/client';
import { getFirebaseIdToken } from '@/lib/firebase/client';
import { formatCairoDateTime } from '@/lib/format/date';
import { BROWSER_API_BASE } from '@/lib/env';

type AuditPage = z.infer<typeof AdminAuditEventsResponseSchema>;
type AuditIntegrity = z.infer<typeof AdminAuditIntegrityResponseSchema>;

const API_BASE = BROWSER_API_BASE;

export default function AdminAuditPage() {
  const locale = useLocale() as 'ar' | 'en';
  const isEn = locale === 'en';
  const client = useQueryClient();
  const tAdm = useTranslations('admin');
  const [actionFilter, setActionFilter] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('');

  const integrityQuery = useQuery({
    queryKey: ['admin-audit-integrity'],
    queryFn: () => apiFetch<AuditIntegrity>('/v1/admin/audit-integrity', { locale }),
  });

  const checkAll = useMutation({
    mutationFn: () => apiFetch<AuditIntegrity>('/v1/admin/audit-integrity?full=true', { locale }),
    onSuccess: (result) => client.setQueryData(['admin-audit-integrity'], result),
  });

  const eventsQuery = useQuery({
    queryKey: ['admin-audit-events', actionFilter, outcomeFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (actionFilter.trim()) qs.set('action', actionFilter.trim());
      if (outcomeFilter) qs.set('outcome', outcomeFilter);
      const q = qs.toString();
      return apiFetch<AuditPage>(`/v1/admin/audit-events${q ? `?${q}` : ''}`, { locale });
    },
  });

  const handleExportCsv = async () => {
    const token = await getFirebaseIdToken();
    const res = await fetch(`${API_BASE}/v1/admin/audit-events/export`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'smarthealth-audit.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {integrityQuery.data && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-4 text-sm font-bold ${
            integrityQuery.data.status === 'ok'
              ? 'border-success/40 bg-success/10 text-success dark:text-success'
              : 'border-destructive bg-destructive/15 text-destructive'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {integrityQuery.data.status === 'ok' ? (
              <ShieldCheck className="h-5 w-5" />
            ) : (
              <AlertTriangle className="h-5 w-5" />
            )}
            <span>
              {integrityQuery.data.status === 'ok'
                ? tAdm('auditIntegrityOk')
                : tAdm('auditIntegrityBroken', {
                    seq: integrityQuery.data.broken_at_event_id ?? '0',
                  })}
            </span>
          </span>
          <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs">
            <span>{tAdm('auditCheckedAll', { time: formatCairoDateTime(integrityQuery.data.full_check_at, locale) })}</span>
            <button
              type="button"
              onClick={() => checkAll.mutate()}
              disabled={checkAll.isPending}
              className="min-h-11 rounded-xl border border-current px-3 disabled:opacity-60"
            >
              {checkAll.isPending ? tAdm('auditChecking') : tAdm('auditCheckAll')}
            </button>
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <input
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder={isEn ? 'Filter action...' : 'تصفية بنوع العملية...'}
            className="rounded-xl border border-border bg-card px-3 py-2 text-sm"
          />
          <select
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value)}
            className="rounded-xl border border-border bg-card px-3 py-2 text-sm"
          >
            <option value="">{isEn ? 'All outcomes' : 'كل النتائج'}</option>
            <option value="success">success</option>
            <option value="denied">denied</option>
            <option value="error">error</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => void handleExportCsv()}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-xs font-bold hover:bg-accent"
        >
          <Download className="h-4 w-4" />
          <span>{isEn ? 'Export CSV' : 'تصدير CSV'}</span>
        </button>
      </div>

      {eventsQuery.error !== null && eventsQuery.error !== undefined && (
        <ProblemAlert error={eventsQuery.error} />
      )}

      {/* Mobile: one stacked card per event (no sideways scrolling). */}
      <ul className="space-y-3 md:hidden" data-testid="audit-cards">
        {(eventsQuery.data?.data ?? []).map((ev) => (
          <li key={ev.id} className="sh-glass space-y-2 rounded-2xl p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="clinical-num break-all font-mono text-sm font-bold">{ev.action}</p>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                  ev.outcome === 'success'
                    ? 'bg-success-surface text-success'
                    : ev.outcome === 'denied'
                      ? 'bg-warning-surface text-warning'
                      : 'bg-danger-surface text-destructive'
                }`}
              >
                {ev.outcome}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {ev.actor.name ?? 'system'} ({ev.actor.role ?? '—'})
            </p>
            <p className="clinical-num font-mono text-xs">
              {ev.resource_type}
              {ev.patient_mrn_last4 ? ` · ••${ev.patient_mrn_last4}` : ''}
            </p>
            <p className="clinical-num text-xs text-muted-foreground">{formatCairoDateTime(ev.occurred_at, locale)}</p>
          </li>
        ))}
        {eventsQuery.isLoading ? <HoloLoader shape="timeline" className="p-3" /> : null}
      {(eventsQuery.data?.data ?? []).length === 0 && !eventsQuery.isLoading ? (
          <li className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {isEn ? 'No audit events match.' : 'مفيش أحداث مطابقة.'}
          </li>
        ) : null}
      </ul>

      <div className="sh-glass hidden overflow-x-auto rounded-2xl md:block">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border text-start text-muted-foreground">
              <th className="p-3 text-start">{isEn ? 'Time' : 'الوقت'}</th>
              <th className="p-3 text-start">{isEn ? 'Actor' : 'الفاعل'}</th>
              <th className="p-3 text-start">{isEn ? 'Action' : 'العملية'}</th>
              <th className="p-3 text-start">{isEn ? 'Resource' : 'المورد'}</th>
              <th className="p-3 text-start">{isEn ? 'Outcome' : 'النتيجة'}</th>
            </tr>
          </thead>
          <tbody>
            {(eventsQuery.data?.data ?? []).map((ev) => (
              <tr key={ev.id} className="border-b border-border/50">
                <td className="clinical-num p-3">{formatCairoDateTime(ev.occurred_at, locale)}</td>
                <td className="p-3">
                  {ev.actor.name ?? 'system'} ({ev.actor.role ?? '—'})
                </td>
                <td className="clinical-num p-3 font-mono font-bold">{ev.action}</td>
                <td className="clinical-num p-3 font-mono">
                  {ev.resource_type}
                  {ev.patient_mrn_last4 ? ` · ••${ev.patient_mrn_last4}` : ''}
                </td>
                <td className="p-3">
                  <span className="rounded-full bg-muted px-2 py-0.5 font-semibold">
                    {ev.outcome}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
