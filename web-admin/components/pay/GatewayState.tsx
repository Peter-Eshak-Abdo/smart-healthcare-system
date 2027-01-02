'use client';

import type { AdminFinanceResponseSchema } from '@smarthealth/contracts';
import type { z } from 'zod';
import { Chip, Row } from '@/components/care/ui';
import { defineText, useText } from '@/lib/i18n/text';
import { CopyValue } from './PaymentView';

const TEXT = defineText(
  {
    company: 'شركة الدفع', mode: { off: 'مقفول', sandbox: 'تجريبي من عندنا: مفيش فلوس بتتحرك', test: 'Paymob: وضع الاختبار', live: 'Paymob: فلوس حقيقية', incomplete: 'ناقص إعدادات، والدفع أونلاين مقفول' },
    missing: 'الناقص على السيرفر', channels: 'الطرق', channel: { card: 'كارت', wallet: 'محافظ الموبايل', fawry: 'فوري' }, webhook: 'عنوان الرسايل اللي يتحط عند شركة الدفع',
    warnings: { no_status_key: 'من غير PAYMOB_API_KEY مش هنقدر نسأل عن دفعة رسالتها ضاعت', no_wallet: 'المحافظ مقفولة: PAYMOB_WALLET_INTEGRATION_ID فاضي', no_card: 'الكروت مقفولة: PAYMOB_CARD_INTEGRATION_ID فاضي', no_webhook_address: 'السيرفر مش عارف عنوانه: املا API_PUBLIC_URL', keys_of_two_modes: 'مفتاح اختبار مع مفتاح حقيقي: لازم الاتنين من نفس الوضع' },
  },
  {
    company: 'Payment company', mode: { off: 'Switched off', sandbox: 'Our own test company: no money moves', test: 'Paymob: test mode', live: 'Paymob: real money', incomplete: 'Settings missing, so online payment is off' },
    missing: 'Missing on the server', channels: 'Ways to pay', channel: { card: 'Card', wallet: 'Mobile wallets', fawry: 'Fawry' }, webhook: 'Address for the company’s messages',
    warnings: { no_status_key: 'Without PAYMOB_API_KEY we cannot ask about a payment whose message was lost', no_wallet: 'Wallets are off: PAYMOB_WALLET_INTEGRATION_ID is empty', no_card: 'Cards are off: PAYMOB_CARD_INTEGRATION_ID is empty', no_webhook_address: 'The server does not know its address: fill in API_PUBLIC_URL', keys_of_two_modes: 'A test key together with a live key: both must be of the same mode' },
  },
);

/** For the administrator: which company takes the money, and what is missing. Only names of settings, never a value. */
export function GatewayState({ g }: { g: z.infer<typeof AdminFinanceResponseSchema>['gateway'] }) {
  const t = useText(TEXT);
  return (
    <div data-testid="gateway-state" data-mode={g.mode} className="mb-4 space-y-2 rounded-2xl border border-border p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2 font-semibold text-foreground">{t.company}: <Chip tone={g.mode === 'live' ? 'good' : g.mode === 'incomplete' ? 'bad' : 'info'}>{t.mode[g.mode]}</Chip></div>
      {g.channels.length ? <Row label={t.channels}>{g.channels.map((c) => t.channel[c]).join(' · ')}</Row> : null}
      {g.missing.length ? <p role="alert" className="text-foreground">{t.missing}: <bdi className="clinical-num font-bold">{g.missing.join(', ')}</bdi></p> : null}
      {g.warnings.length ? <ul className="list-disc space-y-1 ps-5 text-foreground">{g.warnings.map((w) => <li key={w}>{t.warnings[w]}</li>)}</ul> : null}
      {g.webhook_url && g.mode !== 'off' && g.mode !== 'sandbox' ? <div><p className="text-muted-foreground">{t.webhook}</p><CopyValue value={g.webhook_url} /></div> : null}
    </div>
  );
}
