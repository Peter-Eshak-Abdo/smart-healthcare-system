'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ambulance, Loader2, Phone, Trash2, UserPlus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { type Contact, normalizePhoneE164 } from '@/components/patient/patient-api';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';

const RELATIONSHIPS = ['spouse', 'mother', 'father', 'parent', 'sibling', 'child', 'relative', 'friend', 'guardian', 'other'] as const;

export default function PatientContactsPage() {
  const t = useTranslations('patientPortal.contacts');
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relationship, setRelationship] = useState<(typeof RELATIONSHIPS)[number]>('spouse');
  const [share, setShare] = useState(true);
  const [phoneError, setPhoneError] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  const contacts = useQuery({
    queryKey: ['my-contacts'],
    queryFn: () => apiFetch<{ data: Contact[] }>('/v1/patients/me/emergency-contacts'),
  });
  const add = useMutation({
    mutationFn: (body: object) => apiFetch('/v1/patients/me/emergency-contacts', { method: 'POST', body }),
    onSuccess: () => {
      setName('');
      setPhone('');
      setError(null);
      void qc.invalidateQueries({ queryKey: ['my-contacts'] });
    },
    onError: (e) => setError(e),
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/v1/patients/me/emergency-contacts/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['my-contacts'] }),
    onError: (e) => setError(e),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const e164 = normalizePhoneE164(phone);
    setPhoneError(!e164);
    if (!e164 || name.trim().length < 2) return;
    add.mutate({
      full_name: name.trim(),
      relationship,
      phone: e164,
      priority: Math.min(5, (contacts.data?.data.length ?? 0) + 1),
      share_with_emergency: share,
    });
  };

  const input = 'w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring';

  return (
    <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-2">
      <Section icon={UserPlus} title={t('add')}>
        <p className="mb-4 text-sm text-muted-foreground">{t('hint')}</p>
        {error ? <ProblemAlert error={error} className="mb-4" /> : null}
        <form onSubmit={submit} className="space-y-3" data-testid="contact-form">
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-foreground">{t('name')}</span>
            <input id="contact-name" value={name} onChange={(e) => setName(e.target.value)} className={input} required minLength={2} />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-foreground">{t('phone')}</span>
            <input
              id="contact-phone"
              dir="ltr"
              inputMode="tel"
              placeholder="01001234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={input}
              aria-invalid={phoneError}
            />
            {phoneError ? <span className="text-xs text-destructive">{t('invalidPhone')}</span> : null}
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-foreground">{t('relationship')}</span>
            <select
              id="contact-relationship"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value as typeof relationship)}
              className={input}
            >
              {RELATIONSHIPS.map((r) => (
                <option key={r} value={r}>
                  {t(`rel.${r}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
            {t('share')}
          </label>
          <button
            type="submit"
            disabled={add.isPending}
            data-testid="contact-add"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {add.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <UserPlus className="h-4 w-4" aria-hidden="true" />}
            {t('add')}
          </button>
        </form>
      </Section>

      <Section icon={Phone} title={t('title')} testId="contacts-list">
        {contacts.error ? <ProblemAlert error={contacts.error} onRetry={() => void contacts.refetch()} /> : null}
        {contacts.isLoading ? <SkeletonRows rows={2} /> : null}
        {contacts.data && contacts.data.data.length === 0 ? <Muted>{t('empty')}</Muted> : null}
        <ul className="space-y-2">
          {(contacts.data?.data ?? []).map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-2xl border border-border bg-background p-3" data-testid="contact">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/12 text-sm font-bold text-primary">{c.priority}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground">{c.full_name}</p>
                <p className="text-xs text-muted-foreground">
                  {t.has(`rel.${c.relationship}` as never) ? t(`rel.${c.relationship}` as never) : c.relationship} ·{' '}
                  <bdi dir="ltr">{c.phone}</bdi>
                </p>
              </div>
              {c.share_with_emergency ? <Ambulance className="h-4 w-4 text-success" aria-label={t('share')} /> : null}
              {confirming === c.id ? (
                <span className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => remove.mutate(c.id)}
                    className="rounded-lg bg-destructive px-2.5 py-1 text-xs font-semibold text-destructive-foreground"
                  >
                    {t('delete')}
                  </button>
                  <button type="button" onClick={() => setConfirming(null)} className="rounded-lg border border-border px-2 py-1 text-xs">
                    ✕
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirming(c.id)}
                  aria-label={t('delete')}
                  title={t('deleteConfirm')}
                  className="rounded-lg p-2 text-destructive hover:bg-danger-surface"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
