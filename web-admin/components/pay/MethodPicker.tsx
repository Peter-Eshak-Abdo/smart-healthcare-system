'use client';

import type { GatewayChannel, PaymentMethod, PaymentOptionsResponse } from '@smarthealth/contracts';
import { Banknote, CreditCard, Landmark, Smartphone, Store } from 'lucide-react';
import { defineText, useText } from '@/lib/i18n/text';
import { cn } from '@/lib/utils';
import { usePayLabels } from './labels';

export interface Choice {
  method: PaymentMethod;
  channel?: GatewayChannel;
}
type Method = PaymentOptionsResponse['methods'][number];
interface Option {
  choice: Choice;
  id: GatewayChannel | 'INSTAPAY' | 'CASH';
  name: string;
  info: string;
  ok: boolean;
  note: Method['note'];
}

const TEXT = defineText(
  {
    title: 'هتدفع إزاي؟', INSTAPAY: 'حوّل من تطبيق البنك واكتب رقم العملية', CASH: 'ادفع في المكان، أو للمندوب عند الاستلام', gateway: 'الدفع عن طريق شركة دفع',
    instapay_outage: 'إنستاباي واقف دلوقتي. اختار طريقة تانية.', payee_has_no_ipa: 'لسه مضافش حساب إنستاباي', gateway_off: 'مش متاح دلوقتي', test_mode: 'وضع التجربة: مفيش فلوس حقيقية', cod: 'الدفع عند الاستلام متوقف لحسابك',
  },
  {
    title: 'How do you want to pay?', INSTAPAY: 'Transfer from your bank app and enter the transaction number', CASH: 'Pay on the spot, or to the courier on delivery', gateway: 'Through a payment company',
    instapay_outage: 'InstaPay is down now. Choose another way.', payee_has_no_ipa: 'No InstaPay address yet', gateway_off: 'Not available now', test_mode: 'Test mode: no real money', cod: 'Cash on delivery is off for your account',
  },
);
const ICON = { INSTAPAY: Landmark, CASH: Banknote, card: CreditCard, wallet: Smartphone, fawry: Store };

/** Every way to pay as one list. Ways that do not work now stay visible with the reason. */
export function MethodPicker({ methods, value, onChange, cashBlocked, except }: { methods: Method[]; value: Choice | null; onChange: (c: Choice) => void; cashBlocked?: boolean; except?: Choice | undefined }) {
  const t = useText(TEXT);
  const l = usePayLabels();
  const rows = methods
    .flatMap((m): Option[] =>
      m.method === 'FALLBACK_GATEWAY'
        ? (m.channels.length ? m.channels : (['card'] as GatewayChannel[])).map((c) => ({ choice: { method: m.method, channel: c }, id: c, name: l.channel[c], info: t.gateway, ok: m.available, note: m.note }))
        : [{ choice: { method: m.method }, id: m.method, name: l.method[m.method], info: t[m.method], ok: m.available && !(m.method === 'CASH' && cashBlocked), note: m.note }],
    )
    .filter((r) => !(except && r.choice.method === except.method && r.choice.channel === except.channel));
  return (
    <fieldset data-guide="methods">
      <legend className="mb-2 text-sm font-bold text-foreground">{t.title}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {rows.map((r) => {
          const Icon = ICON[r.id];
          const on = value?.method === r.choice.method && value.channel === r.choice.channel;
          const note = r.choice.method === 'CASH' && cashBlocked ? t.cod : r.note ? t[r.note] : null;
          return (
            <button
              key={r.id}
              type="button"
              data-testid={`method-${r.id}`}
              aria-pressed={on}
              disabled={!r.ok}
              onClick={() => onChange(r.choice)}
              className={cn('flex min-h-16 items-center gap-3 rounded-2xl border p-3 text-start disabled:opacity-60', on ? 'border-primary bg-primary/10' : 'border-border bg-card hover:bg-muted')}
            >
              <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', on ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground')}><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-foreground">{r.name}</span>
                <span className="block text-xs text-muted-foreground">{note ?? r.info}</span>
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
