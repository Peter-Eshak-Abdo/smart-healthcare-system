'use client';

import type { CreateAllergyRequestSchema, RefAllergensResponseSchema } from '@smarthealth/contracts';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { apiFetch } from '@/lib/api/client';

type NewAllergy = z.infer<typeof CreateAllergyRequestSchema>;
type Allergens = z.infer<typeof RefAllergensResponseSchema>;

const SEVERITIES = ['mild', 'moderate', 'severe', 'anaphylaxis'] as const;

/**
 * Records an allergy, for the patient themselves or by their doctor (`endpoint`). A name picked from
 * the list is stored as a code; anything else is kept as written, and the safety checks read both.
 */
export function AddAllergy({ endpoint, onAdded }: { endpoint: string; onAdded: () => void }) {
  const t = useTranslations('patientPortal.allergy');
  const tSeverity = useTranslations('patientPortal.severity');
  const locale = useLocale() as 'ar' | 'en';
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<Allergens['data'][number] | null>(null);
  const [severity, setSeverity] = useState<NewAllergy['severity'] | ''>('');
  const [reaction, setReaction] = useState('');

  const query = name.trim();
  const suggestions = useQuery({
    queryKey: ['ref-allergens', query],
    queryFn: ({ signal }) => apiFetch<Allergens>(`/v1/ref/allergens?query=${encodeURIComponent(query)}&limit=6`, { signal }),
    enabled: open && !picked && query.length >= 2,
    placeholderData: keepPreviousData,
  });

  const close = () => {
    setOpen(false);
    setName('');
    setPicked(null);
    setSeverity('');
    setReaction('');
  };
  const save = useMutation({
    mutationFn: (body: NewAllergy) => apiFetch(endpoint, { method: 'POST', body }),
    onSuccess: () => {
      close();
      onAdded();
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!query || !severity) return;
    save.mutate({
      allergen_type: picked?.type ?? 'other',
      allergen_code: picked?.code ?? null,
      free_text: picked ? null : query,
      severity,
      reaction: reaction.trim() || null,
    });
  };

  if (!open) {
    return (
      <button type="button" data-testid="allergy-add" className={`${BTN_SECONDARY} mt-3`} onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('add')}
      </button>
    );
  }
  return (
    <form onSubmit={submit} data-testid="allergy-form" className="mt-3 space-y-3 rounded-2xl border border-border bg-background p-4">
      {save.error ? <ProblemAlert error={save.error} /> : null}
      <label className="block space-y-1 text-sm font-medium text-foreground">
        <span>{t('name')}</span>
        <input
          name="allergen"
          required
          autoComplete="off"
          maxLength={300}
          className={FIELD}
          placeholder={t('placeholder')}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setPicked(null);
          }}
        />
      </label>
      {!picked && query.length >= 2 && suggestions.data?.data.length ? (
        <ul className="flex flex-wrap gap-2">
          {suggestions.data.data.map((a) => (
            <li key={a.code}>
              <button
                type="button"
                data-testid="allergen-option"
                className={BTN_SECONDARY}
                onClick={() => {
                  setPicked(a);
                  setName(a.name[locale]);
                }}
              >
                {a.name[locale]}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <label className="block space-y-1 text-sm font-medium text-foreground">
        <span>{t('severity')}</span>
        <select name="severity" required className={FIELD} value={severity} onChange={(e) => setSeverity(e.target.value as NewAllergy['severity'])}>
          <option value="" disabled>
            {t('choose')}
          </option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {tSeverity(s)}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1 text-sm font-medium text-foreground">
        <span>{t('reaction')}</span>
        <input name="reaction" maxLength={300} className={FIELD} value={reaction} onChange={(e) => setReaction(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={BTN_PRIMARY} disabled={save.isPending || !query || !severity}>
          {t('save')}
        </button>
        <button type="button" className={BTN_SECONDARY} onClick={close}>
          {t('cancel')}
        </button>
      </div>
    </form>
  );
}
