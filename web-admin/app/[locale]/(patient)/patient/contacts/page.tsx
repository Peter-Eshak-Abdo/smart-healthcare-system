'use client';

import { Beat } from '@/components/skeletons/HoloSkeleton';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ambulance, ChevronDown, ChevronUp, EyeOff, GripVertical, Phone, Trash2, UserPlus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { type Contact, normalizePhoneE164 } from '@/components/patient/patient-api';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { apiFetch } from '@/lib/api/client';
import { byPriority, moveContact, priorityChanges } from '@/lib/contacts/order';

const RELATIONSHIPS = ['spouse', 'mother', 'father', 'parent', 'sibling', 'child', 'relative', 'friend', 'guardian', 'other'] as const;

export default function PatientContactsPage() {
  const t = useTranslations('patientPortal.contacts');
  const ar = useLocale() !== 'en';
  const qc = useQueryClient();
  const [toast, setToast] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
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
  const saved = ar ? 'اتحفظ — وكارت الطوارئ اتحدّث.' : 'Saved — your emergency card is updated.';
  const patch = (id: string, body: object) =>
    apiFetch(`/v1/patients/me/emergency-contacts/${id}`, { method: 'PATCH', body });
  const refresh = () => qc.invalidateQueries({ queryKey: ['my-contacts'] });

  /** Saves a new order: optimistic UI, PATCH only the changed priorities, roll back on failure. */
  const reorder = useMutation({
    mutationFn: async (ordered: Contact[]) => {
      for (const [id, priority] of Object.entries(priorityChanges(ordered))) await patch(id, { priority });
    },
    onMutate: async (ordered: Contact[]) => {
      await qc.cancelQueries({ queryKey: ['my-contacts'] });
      const previous = qc.getQueryData<{ data: Contact[] }>(['my-contacts']);
      qc.setQueryData(['my-contacts'], { data: ordered.map((c, i) => ({ ...c, priority: i + 1 })) });
      return { previous };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.previous) qc.setQueryData(['my-contacts'], ctx.previous);
      setError(e);
    },
    onSuccess: () => {
      setError(null);
      setToast(saved);
    },
    onSettled: () => void refresh(),
  });
  const setVisible = useMutation({
    mutationFn: (v: { id: string; share: boolean }) => patch(v.id, { share_with_emergency: v.share }),
    onSuccess: () => {
      setError(null);
      setToast(saved);
    },
    onError: (e) => setError(e),
    onSettled: () => void refresh(),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await apiFetch(`/v1/patients/me/emergency-contacts/${id}`, { method: 'DELETE' });
      // keep priorities contiguous 1..n
      const rest = byPriority(contacts.data?.data ?? []).filter((c) => c.id !== id);
      for (const [cid, priority] of Object.entries(priorityChanges(rest))) await patch(cid, { priority });
    },
    onSuccess: () => setToast(saved),
    onError: (e) => setError(e),
    onSettled: () => void refresh(),
  });
  const list = byPriority(contacts.data?.data ?? []);
  const move = (from: number, to: number) => {
    if (reorder.isPending || to < 0 || to >= list.length || from === to) return;
    reorder.mutate(moveContact(list, from, to));
  };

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
            {add.isPending ? <Beat className="h-4 w-4" /> : <UserPlus className="h-4 w-4" aria-hidden="true" />}
            {t('add')}
          </button>
        </form>
      </Section>

      <Section icon={Phone} title={t('title')} testId="contacts-list">
        {contacts.error ? <ProblemAlert error={contacts.error} onRetry={() => void contacts.refetch()} /> : null}
        {contacts.isLoading ? <SkeletonRows rows={2} /> : null}
        {contacts.data && contacts.data.data.length === 0 ? <Muted>{t('empty')}</Muted> : null}
        {list.length > 0 ? (
          <p className="mb-3 text-sm text-muted-foreground">
            {ar ? 'الإسعاف بيكلّم الأرقام بالترتيب. اسحب المقبض أو استخدم ▲ ▼ عشان تغيّر الأولوية.' : 'Paramedics call in this order. Drag the handle or use ▲ ▼ to change priority.'}
          </p>
        ) : null}
        <ul className="space-y-2">
          {list.map((c, i) => (
            <li
              key={c.id}
              draggable={!reorder.isPending}
              onDragStart={() => setDragId(c.id)}
              onDragEnd={() => setDragId(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                const from = list.findIndex((x) => x.id === dragId);
                setDragId(null);
                if (from >= 0) move(from, i);
              }}
              className={`flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-background p-3 ${dragId === c.id ? 'opacity-50' : ''}`}
              data-testid="contact"
            >
              <GripVertical className="h-5 w-5 shrink-0 cursor-grab text-muted-foreground" aria-hidden="true" />
              <span
                data-testid="priority-badge"
                aria-label={ar ? `الأولوية ${i + 1}` : `Priority ${i + 1}`}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-base font-extrabold text-primary-foreground"
              >
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground">{c.full_name}</p>
                <p className="text-xs text-muted-foreground">
                  {t.has(`rel.${c.relationship}` as never) ? t(`rel.${c.relationship}` as never) : c.relationship} ·{' '}
                  <bdi dir="ltr">{c.phone}</bdi>
                </p>
              </div>
              <span className="flex flex-col">
                <button
                  type="button"
                  data-testid={`contact-up-${i + 1}`}
                  aria-label={ar ? 'حرّك لفوق' : 'Move up'}
                  disabled={i === 0 || reorder.isPending}
                  onClick={() => move(i, i - 1)}
                  className="flex h-6 w-11 items-center justify-center rounded hover:bg-muted disabled:opacity-30"
                >
                  <ChevronUp className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid={`contact-down-${i + 1}`}
                  aria-label={ar ? 'حرّك لتحت' : 'Move down'}
                  disabled={i === list.length - 1 || reorder.isPending}
                  onClick={() => move(i, i + 1)}
                  className="flex h-6 w-11 items-center justify-center rounded hover:bg-muted disabled:opacity-30"
                >
                  <ChevronDown className="h-5 w-5" aria-hidden="true" />
                </button>
              </span>
              <label className="order-last flex min-h-11 w-full items-center gap-1.5 border-t border-border/60 pt-2 text-xs">
                {c.share_with_emergency ? (
                  <Ambulance className="h-4 w-4 text-success" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                )}
                <input
                  type="checkbox"
                  role="switch"
                  data-testid={`contact-share-${i + 1}`}
                  checked={c.share_with_emergency}
                  disabled={setVisible.isPending}
                  onChange={(e) => setVisible.mutate({ id: c.id, share: e.target.checked })}
                />
                <span>{c.share_with_emergency ? (ar ? 'ظاهر للإسعاف' : 'Visible to paramedics') : ar ? 'مخفي عن الإسعاف' : 'Hidden from paramedics'}</span>
              </label>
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
        <p role="status" aria-live="polite" data-testid="contacts-toast" className="mt-3 min-h-5 text-sm font-semibold text-success">
          {toast}
        </p>
      </Section>
    </div>
  );
}
