'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ClipboardList, EyeOff, Star } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { type Encounter, useFormat } from '@/components/patient/patient-api';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';

export default function PatientHistoryPage() {
  const t = useTranslations('patientPortal.history');
  const f = useFormat();
  const qc = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const history = useQuery({
    queryKey: ['my-history'],
    queryFn: () => apiFetch<{ data: Encounter[] }>('/v1/patients/me/medical-history?type=all'),
  });
  const visibility = useMutation({
    mutationFn: (v: { id: string; visibility: 'normal' | 'restricted' }) =>
      apiFetch(`/v1/patients/me/encounters/${v.id}/visibility`, { method: 'PATCH', body: { visibility: v.visibility } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-history'] }),
    onError: (e) => setError(e),
  });

  return (
    <div className="mx-auto max-w-4xl">
      <Section icon={ClipboardList} title={t('title')} testId="history-page">
        {history.error ? <ProblemAlert error={history.error} onRetry={() => void history.refetch()} /> : null}
        {error ? <ProblemAlert error={error} /> : null}
        {history.isLoading ? <SkeletonRows shape="timeline" rows={3} /> : null}
        {history.data && history.data.data.length === 0 ? <Muted>{t('empty')}</Muted> : null}
        <ol className="relative space-y-4 border-s-2 border-border ps-5">
          {(history.data?.data ?? []).map((e) => (
            <li key={e.id} className="relative" data-testid="visit">
              <span className="absolute -start-[29px] top-1.5 h-4 w-4 rounded-full border-4 border-card bg-primary" aria-hidden="true" />
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span className="text-sm font-semibold text-foreground">{f.date(e.started_at)}</span>
                  <span className="text-sm text-muted-foreground">· {e.doctor?.name}</span>
                  {e.facility?.name ? <span className="text-sm text-muted-foreground">· {e.facility.name}</span> : null}
                </div>
                {e.diagnoses.length > 0 ? (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {e.diagnoses.map((d) => (
                      <li key={d.icd10_code} className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                        {d.is_primary ? <Star className="h-3 w-3" aria-hidden="true" /> : null}
                        {f.name(d.name) || d.icd10_code}
                        <bdi className="font-mono opacity-70">{d.icd10_code}</bdi>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {e.prescription_ids.length} {t('rxCount')}
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-2">
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('restricted')}
                    <input
                      type="checkbox"
                      checked={e.visibility === 'restricted'}
                      disabled={visibility.isPending}
                      onChange={(ev) => visibility.mutate({ id: e.id, visibility: ev.target.checked ? 'restricted' : 'normal' })}
                    />
                  </label>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}
