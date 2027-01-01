'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, UserCheck, X } from 'lucide-react';
import { useLocale } from 'next-intl';
import { useState } from 'react';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import type { AppRole } from '@smarthealth/contracts';
import { apiFetch } from '@/lib/api/client';

interface AdminUserRow {
  id: string;
  full_name: string;
  email: string | null;
  role: AppRole;
  status: string;
  created_at: string;
  practitioner: {
    type: string;
    license_number: string;
    license_status: 'pending' | 'verified' | 'suspended' | 'revoked' | 'expired';
    specialty_code: string | null;
  } | null;
}

const ROLE_LABEL: Record<string, { ar: string; en: string }> = {
  doctor: { ar: 'طبيب', en: 'Doctor' },
  pharmacist: { ar: 'صيدلي', en: 'Pharmacist' },
  pharmacy_manager: { ar: 'مدير صيدلية', en: 'Pharmacy manager' },
  paramedic: { ar: 'مسعف', en: 'Paramedic' },
};

/**
 * Clinicians who self-registered and are waiting for licence verification.
 * Approve/reject goes through backend-api `PATCH /v1/admin/practitioners/:id/license`
 * (audited, invalidates the auth-context cache, updates custom claims).
 */
export function PendingStaffRequests() {
  const locale = useLocale() as 'ar' | 'en';
  const isEn = locale === 'en';
  const queryClient = useQueryClient();
  const [error, setError] = useState<unknown>(null);

  const { data } = useQuery({
    queryKey: ['admin-pending-licences'],
    queryFn: () =>
      apiFetch<{ data: AdminUserRow[] }>('/v1/admin/users?license_status=pending&status=active&limit=100', { locale }),
  });

  const review = useMutation({
    mutationFn: (vars: { id: string; approve: boolean }) =>
      apiFetch(`/v1/admin/practitioners/${encodeURIComponent(vars.id)}/license`, {
        method: 'PATCH',
        locale,
        body: {
          license_status: vars.approve ? 'verified' : 'revoked',
          reason: vars.approve ? 'licence_verified_by_admin' : 'licence_rejected_by_admin',
        },
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin-pending-licences'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err) => setError(err),
  });

  const pending = (data?.data ?? []).filter((u) => u.status === 'active' && u.practitioner?.license_status === 'pending');
  if (pending.length === 0 && error === null) return null;

  return (
    <section
      className="mb-6 rounded-2xl border border-warning/30 bg-warning-surface p-4"
      data-testid="pending-staff"
    >
      <div className="flex items-center gap-2 text-warning">
        <UserCheck className="h-5 w-5" aria-hidden="true" />
        <h2 className="text-base font-bold">
          {isEn
            ? `Clinicians awaiting licence verification (${pending.length})`
            : `طاقم طبي مستني توثيق الترخيص (${pending.length})`}
        </h2>
      </div>
      {error !== null ? (
        <div className="mt-3">
          <ProblemAlert error={error} />
        </div>
      ) : null}
      <div className="mt-3 space-y-2">
        {pending.map((u) => (
          <div
            key={u.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">
                {u.full_name}{' '}
                <span className="text-xs font-normal text-muted-foreground">
                  · {ROLE_LABEL[u.role]?.[locale] ?? u.role}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                <bdi dir="ltr">{u.email}</bdi> ·{' '}
                <bdi className="clinical-num font-mono">{u.practitioner?.license_number}</bdi>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={review.isPending}
                onClick={() => review.mutate({ id: u.id, approve: true })}
                className="inline-flex items-center gap-1 rounded-lg bg-success px-3 py-1.5 text-xs font-semibold text-background hover:opacity-90 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isEn ? 'Verify licence' : 'توثيق الترخيص'}</span>
              </button>
              <button
                type="button"
                disabled={review.isPending}
                onClick={() => review.mutate({ id: u.id, approve: false })}
                className="inline-flex items-center gap-1 rounded-lg bg-destructive px-3 py-1.5 text-xs font-semibold text-destructive-foreground hover:opacity-90 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isEn ? 'Reject' : 'رفض'}</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
