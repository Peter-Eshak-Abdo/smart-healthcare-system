'use client';

import type { PosScope, PosSettings, PosSimulateResponseSchema } from '@smarthealth/contracts';
import { KeyRound, Play, Plug, Webhook } from 'lucide-react';
import { useState } from 'react';
import type { z } from 'zod';
import { AskButton, Chip, Field, Toggle } from '@/components/care/ui';
import { BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { CopyValue } from '@/components/pay/PaymentView';
import { useGet, useSend } from '@/lib/api/hooks';
import { cairoFormat } from '@/lib/cairo';
import { BROWSER_API_BASE } from '@/lib/env';
import { defineText, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  {
    title: 'الربط مع برنامج الصيدلية', intro: 'لو عندك برنامج كاشير أو مخزون، اربطه هنا. لو معندكش، المخزون والطلبات شغالين من غير أي ربط.', on: 'الربط شغال', share: 'البرنامج التاني يقدر يوصل لإيه؟', never: 'الحسابات الخاصة وفواتير الموردين وأسعار الشراء وهامش الربح مش بيخرجوا أبدًا.', hook: 'عنوان الإشعارات (webhook)', hookHint: 'https بس. بنبعتله أي طلب جديد أو تغيير، موقّع بـ HMAC-SHA256.', save: 'احفظ', saved: 'اتحفظ',
    scopes: { READ_STOCK_AVAILABILITY: ['المتاح في المخزون', 'عدد العبوات المتاحة بس، من غير أرقام التشغيلات'], READ_PRICES: ['أسعار البيع', 'السعر اللي العميل شايفه'], SYNC_ONLINE_ORDERS: ['الطلبات الأونلاين', 'يقرا الطلبات ويغيّر حالتها لحد جاهز'], SYNC_RX_DISPENSE: ['صرف الروشتات', 'رقم الروشتة والأصناف اللي اتصرفت، من غير اسم المريض'] } as Record<PosScope, [string, string]>,
    keys: 'مفاتيح الربط', label: 'اسم المفتاح', create: 'اعمل مفتاح', once: 'انسخ المفتاح دلوقتي. مش هيظهر تاني.', revoke: 'الغيه', revokeQ: 'البرنامج اللي بيستخدمه هيقف فورًا.', revoked: 'ملغي', used: 'آخر استخدام', neverUsed: 'لسه متستخدمش', none: 'مفيش مفاتيح', secret: 'كلمة توقيع الإشعارات', newSecret: 'اعمل كلمة توقيع جديدة', secretQ: 'القديمة هتقف فورًا.', hasSecret: 'فيه كلمة توقيع محفوظة',
    test: 'جرّب الربط', testHint: 'ابعت رسالة تجربة وشوف شكلها وتوقيعها بالظبط. لو مفيش عنوان محفوظ، هتظهرلك بس.', send: 'ابعت تجربة', ok: 'البرنامج التاني رد', fail: 'مفيش رد سليم', shown: 'مفيش عنوان محفوظ، فالرسالة ظهرت هنا بس.', tryKey: 'جرّب المفتاح', paste: 'الصق مفتاح', check: 'اتأكد', works: 'المفتاح شغال', noKey: 'المفتاح مش شغال. اتأكد إنه صح ومش ملغي وإن الربط شغال.', log: 'آخر الرسايل', status: { pending: 'هتتبعت', sent: 'وصلت', failed: 'مظبطتش' },
  },
  {
    title: 'Connection to your pharmacy software', intro: 'If you use other till or stock software, connect it here. If not, stock and orders work without any connection.', on: 'Connection is on', share: 'What may the other software reach?', never: 'Private accounts, supplier invoices, cost prices and margins never leave.', hook: 'Address for messages (webhook)', hookHint: 'https only. New orders and changes are sent there, signed with HMAC-SHA256.', save: 'Save', saved: 'Saved',
    scopes: { READ_STOCK_AVAILABILITY: ['Stock that is available', 'Only how many packs, no batch numbers'], READ_PRICES: ['Selling prices', 'The price the customer sees'], SYNC_ONLINE_ORDERS: ['Online orders', 'Read orders and move them up to ready'], SYNC_RX_DISPENSE: ['Dispensed prescriptions', 'Prescription number and items, without the name of the patient'] } as Record<PosScope, [string, string]>,
    keys: 'Connection keys', label: 'Name of the key', create: 'Create a key', once: 'Copy the key now. It is not shown again.', revoke: 'Revoke', revokeQ: 'The software that uses it stops at once.', revoked: 'Revoked', used: 'Last used', neverUsed: 'Not used yet', none: 'No keys', secret: 'Secret that signs the messages', newSecret: 'Create a new secret', secretQ: 'The old one stops working at once.', hasSecret: 'A secret is saved',
    test: 'Try the connection', testHint: 'Send a test message and see exactly how it looks and how it is signed. Without a saved address it is only shown.', send: 'Send a test', ok: 'The other software answered', fail: 'No proper answer', shown: 'No address is saved, so the message is only shown here.', tryKey: 'Try a key', paste: 'Paste a key', check: 'Check', works: 'The key works', noKey: 'This key does not work. Check that it is right, not revoked, and that the connection is on.', log: 'Last messages', status: { pending: 'Waiting', sent: 'Delivered', failed: 'Failed' },
  },
);
const SCOPES: PosScope[] = ['READ_STOCK_AVAILABILITY', 'READ_PRICES', 'SYNC_ONLINE_ORDERS', 'SYNC_RX_DISPENSE'];
const EVENTS = ['ping', 'order.created', 'order.status_changed', 'payment.updated', 'rx.dispensed'] as const;

function Board({ s }: { s: PosSettings }) {
  const t = useText(TEXT);
  const { locale } = useLang();
  const fmt = cairoFormat(locale);
  const refresh = ['/v1/pharmacy'];
  const [f, setF] = useState({ enabled: s.enabled, scopes: s.scopes, webhook_url: s.webhook_url ?? '' });
  const [label, setLabel] = useState('');
  const [event, setEvent] = useState<(typeof EVENTS)[number]>('ping');
  const [key, setKey] = useState('');
  const [answer, setAnswer] = useState<{ name: string; scopes: string[] } | null>(null);
  const [keyError, setKeyError] = useState(false);
  const save = useSend({ refresh });
  const make = useSend<{ api_key: string }>({ refresh, onDone: () => setLabel('') });
  const revoke = useSend({ refresh });
  const secret = useSend<{ webhook_secret: string }>({ refresh });
  const test = useSend<z.infer<typeof PosSimulateResponseSchema>>({ refresh });
  const tryKey = async () => {
    setAnswer(null);
    setKeyError(false);
    // Called the way the other software calls it: with the key only, without the signed-in person.
    const res = await fetch(`${BROWSER_API_BASE}/api/integrations/pharmacy/v1/status`, { headers: { 'X-Api-Key': key.trim() }, credentials: 'omit' }).catch(() => null);
    if (res?.ok) setAnswer(await res.json());
    else setKeyError(true);
  };
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Section icon={Plug} title={t.title} testId="pos">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate({ path: '/v1/pharmacy/pos', method: 'PUT', body: { ...f, webhook_url: f.webhook_url.trim() || null } }); }}>
          <p className="text-sm text-muted-foreground">{t.intro}</p>
          <Toggle testId="pos-on" checked={f.enabled} onChange={(enabled) => setF({ ...f, enabled })} label={t.on} />
          <fieldset data-guide="scopes"><legend className="text-sm font-bold text-foreground">{t.share}</legend>{SCOPES.map((x) => <Toggle key={x} testId={`scope-${x}`} checked={f.scopes.includes(x)} onChange={(on) => setF({ ...f, scopes: on ? [...f.scopes, x] : f.scopes.filter((y) => y !== x) })} label={t.scopes[x][0]} hint={t.scopes[x][1]} />)}</fieldset>
          <p className="rounded-xl bg-muted p-3 text-xs text-foreground">{t.never}</p>
          <Field label={t.hook} hint={t.hookHint}><input type="url" dir="ltr" pattern="https://.*" maxLength={400} placeholder="https://" value={f.webhook_url} onChange={(e) => setF({ ...f, webhook_url: e.target.value })} className={FIELD} /></Field>
          {save.error ? <ProblemAlert error={save.error} /> : null}
          <div className="flex items-center gap-3"><button type="submit" data-testid="pos-save" className={BTN_PRIMARY} disabled={save.isPending}>{t.save}</button><p role="status" className="text-sm font-semibold text-success">{save.isSuccess ? t.saved : null}</p></div>
        </form>
      </Section>
      <Section icon={KeyRound} title={t.keys} testId="pos-keys">
        <div className="space-y-4">
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); make.mutate({ path: '/v1/pharmacy/pos/keys', body: { label: label.trim(), scopes: f.scopes } }); }}>
            <Field label={t.label} className="flex-1"><input required minLength={2} maxLength={60} data-testid="key-label" value={label} onChange={(e) => setLabel(e.target.value)} className={FIELD} /></Field>
            <button type="submit" data-testid="key-create" className={BTN_PRIMARY} disabled={make.isPending || f.scopes.length === 0}>{t.create}</button>
          </form>
          {make.error ? <ProblemAlert error={make.error} /> : null}
          {revoke.error ? <ProblemAlert error={revoke.error} /> : null}
          {make.data ? <div data-testid="new-key" className="rounded-xl border border-warning/50 bg-warning-surface p-3"><p className="mb-1 text-xs font-bold text-foreground">{t.once}</p><CopyValue value={make.data.api_key} /></div> : null}
          {s.keys.length === 0 ? <Muted>{t.none}</Muted> : null}
          <ul className="space-y-2">
            {s.keys.map((k) => (
              <li key={k.id} data-testid="key-row" className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-background p-3">
                <p className="min-w-0 flex-1 text-sm"><b>{k.label}</b> <bdi className="clinical-num text-xs text-muted-foreground">{k.prefix}…</bdi><span className="block text-xs text-muted-foreground">{k.last_used_at ? `${t.used} ${fmt.when(k.last_used_at)}` : t.neverUsed}</span></p>
                {k.revoked_at ? <Chip tone="bad">{t.revoked}</Chip> : <AskButton danger label={t.revoke} question={t.revokeQ} reason={false} disabled={revoke.isPending} testId="key-revoke" onSend={() => revoke.mutate({ path: `/v1/pharmacy/pos/keys/${k.id}`, method: 'DELETE' })} />}
              </li>
            ))}
          </ul>
          <div className="space-y-2 border-t border-border pt-4">
            <p className="text-sm font-bold text-foreground">{t.secret}{s.has_webhook_secret ? <span className="ms-2 text-xs font-normal text-success">{t.hasSecret}</span> : null}</p>
            {secret.error ? <ProblemAlert error={secret.error} /> : null}
            {secret.data ? <div className="rounded-xl border border-warning/50 bg-warning-surface p-3"><p className="mb-1 text-xs font-bold text-foreground">{t.once}</p><CopyValue value={secret.data.webhook_secret} /></div> : null}
            <AskButton icon={KeyRound} label={t.newSecret} question={t.secretQ} reason={false} disabled={secret.isPending} testId="new-secret" onSend={() => secret.mutate({ path: '/v1/pharmacy/pos/secret' })} />
          </div>
        </div>
      </Section>
      <Section icon={Play} title={t.test} testId="pos-test">
        <div className="space-y-4" data-guide="test">
          <p className="text-sm text-muted-foreground">{t.testHint}</p>
          <div className="flex gap-2"><select aria-label={t.test} dir="ltr" value={event} onChange={(e) => setEvent(e.target.value as typeof event)} className={FIELD}>{EVENTS.map((x) => <option key={x}>{x}</option>)}</select><button type="button" data-testid="pos-send" className={BTN_PRIMARY} disabled={test.isPending} onClick={() => test.mutate({ path: '/v1/pharmacy/pos/simulate', body: { event } })}>{t.send}</button></div>
          {test.error ? <ProblemAlert error={test.error} /> : null}
          {test.data ? (
            <div data-testid="pos-result" className="space-y-2">
              <p className={`text-sm font-bold ${test.data.sent === null ? 'text-muted-foreground' : test.data.sent.ok ? 'text-success' : 'text-destructive'}`}>{test.data.sent === null ? t.shown : test.data.sent.ok ? t.ok : t.fail}{test.data.sent?.http_status ? <span className="clinical-num"> (HTTP {test.data.sent.http_status})</span> : test.data.sent?.error ? ` (${test.data.sent.error})` : ''}</p>
              <pre dir="ltr" className="max-h-64 overflow-auto rounded-xl bg-muted p-3 text-xs leading-5">{Object.entries(test.data.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}{'\n\n'}{JSON.stringify(JSON.parse(test.data.body), null, 2)}</pre>
            </div>
          ) : null}
          <div className="space-y-2 border-t border-border pt-4">
            <div className="flex items-end gap-2"><Field label={t.tryKey} className="flex-1"><input dir="ltr" autoComplete="off" type="password" data-testid="key-paste" placeholder={t.paste} value={key} onChange={(e) => setKey(e.target.value)} className={FIELD} /></Field><button type="button" data-testid="key-check" className={BTN_SECONDARY} disabled={key.trim().length < 10} onClick={() => void tryKey()}>{t.check}</button></div>
            {keyError ? <p role="alert" className="text-sm font-semibold text-destructive">{t.noKey}</p> : null}
            {answer ? <p role="status" data-testid="key-works" className="text-sm font-bold text-success">{t.works}: {answer.name} <bdi className="block text-xs font-normal text-muted-foreground">{answer.scopes.join(', ')}</bdi></p> : null}
          </div>
        </div>
      </Section>
      <Section icon={Webhook} title={t.log} testId="pos-log">
        {s.deliveries.length === 0 ? <Muted>—</Muted> : null}
        <ul className="divide-y divide-border">{s.deliveries.map((d) => <li key={d.id} className="flex items-center gap-2 py-2 text-sm"><bdi className="min-w-0 flex-1 truncate">{d.event}</bdi><span className="clinical-num text-xs text-muted-foreground">{fmt.when(d.at)}</span><Chip tone={d.status === 'sent' ? 'good' : d.status === 'failed' ? 'bad' : 'warn'}>{t.status[d.status]}{d.http_status ? ` ${d.http_status}` : ''}</Chip></li>)}</ul>
      </Section>
    </div>
  );
}

export function PosPage() {
  const q = useGet<PosSettings>('/v1/pharmacy/pos');
  if (q.error && !q.data) return <ProblemAlert error={q.error} onRetry={() => void q.refetch()} />;
  return q.data ? <Board s={q.data} /> : <SkeletonRows shape="form" />;
}
