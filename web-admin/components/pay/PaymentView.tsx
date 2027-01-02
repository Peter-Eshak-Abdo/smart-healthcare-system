'use client';

import type { PaymentDto, PaymentOptionsResponse, SandboxOutcome } from '@smarthealth/contracts';
import { AlertTriangle, Copy, FileText, ImagePlus, Landmark, RefreshCw, Scale, Undo2, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AskButton, Chip, Field, Row } from '@/components/care/ui';
import { BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Qr } from '@/components/common/Qr';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { useGet, useSend } from '@/lib/api/hooks';
import { cairoFormat } from '@/lib/cairo';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';
import { smallDataUrl } from '@/lib/vision/data-url';
import { Countdown } from './Countdown';
import { PayChip, TestNote, useMethodName } from './labels';
import { MethodPicker, type Choice } from './MethodPicker';

const TEXT = defineText(
  {
    to: 'لـ', due: 'المطلوب', paid: 'اتدفع', back: 'رجع', left: 'الباقي', reference: 'رقم الدفعة', copied: 'اتنسخ', copy: 'انسخ', receipt: 'الإيصال', refresh: 'تحديث',
    how: 'حوّل بإنستاباي', s1: 'افتح تطبيق البنك أو إنستاباي وحوّل المبلغ ده بالظبط:', link: 'ادفع من تطبيق إنستاباي', linkQr: 'أو صوّر الكود ده بموبايلك', s2: 'على العنوان ده:', orPhone: 'أو الموبايل:', s3: 'اكتب الرقم ده في خانة الملاحظات:', s4: 'ارجع هنا واكتب رقم العملية اللي ظهرلك.',
    ref: 'رقم العملية', refHint: 'زي ما ظاهر في إيصال التحويل: ٦ أرقام أو حروف أو أكتر', amount: 'المبلغ اللي حوّلته', shot: 'صورة الإيصال (اختياري)', shotOk: 'الصورة اتضافت', badShot: 'الملف ده مش صورة', send: 'أنا حوّلت', late: 'الوقت خلص، بس لو حوّلت فعلاً ابعت رقم العملية وإحنا هنلاقيها.',
    again: 'الفلوس اتخصمت ومحدش ردّ؟', push: 'استعجلهم', checking: 'استلمنا رقم العملية. الاستقبال بيراجعها، ومكانك محجوز لحد ما يأكدوا.', recon: 'الفلوس خرجت من عندك ومستنيين تأكيدها. حجزك محفوظ، متحوّلش تاني. لو الموضوع طوّل قدّم شكوى.',
    cash: 'ادفع كاش في المكان أو للمندوب. الإيصال هيظهر هنا أول ما يستلموا.', other: 'ادفع بطريقة تانية', switch: 'كمّل بالطريقة دي', failed: 'الدفع منجحش ومفيش حاجة اتخصمت. اختار طريقة تانية؛ حجزك أو طلبك محفوظ.',
    open: 'افتح صفحة الدفع', fawry: 'كود فوري: ادفع بيه من أي محل فوري', unclear: 'شركة الدفع لسه مردّتش بنتيجة واضحة. متدفعش تاني دلوقتي، بنسألهم كل دقيقة.', ask: 'اسألهم تاني',
    refused: 'التحويل اللي بعته متلقاش. راجع رقم العملية وابعته تاني، ولو فلوسك اتخصمت فعلًا قدّم شكوى من تحت.',
    sandbox: 'صفحة دفع تجريبية', sandboxNote: 'مفيش شركة دفع حقيقية وراها. اختار النتيجة اللي عايز تجرّبها.', approve: 'الدفع ينجح', decline: 'الكارت يترفض', timeout_paid: 'النت يقطع (والفلوس اتدفعت)', timeout_failed: 'النت يقطع (ومتدفعتش)',
    refund: 'فلوس راجعالك', refundWhere: 'تحب المبلغ يرجعلك فين؟', ipa: 'على إنستاباي', credit: 'رصيد تستخدمه المرة الجاية', cashBack: 'كاش من المكان', yourIpa: 'عنوان إنستاباي بتاعك', confirm: 'تأكيد',
    refundState: { needs_destination: 'مستني اختيارك', pending: 'هيتبعت قريب', done: 'اتبعت' }, transfers: 'التحويلات', tState: { pending: 'بيتراجع', accepted: 'مقبول', rejected: 'مرفوض', voided: 'اتلغى' },
    tKind: { instapay: 'إنستاباي', cash: 'كاش', gateway: 'شركة الدفع', credit: 'رصيد' }, why: 'السبب', dispute: 'قدّم شكوى', disputeAbout: 'الشكوى عن إيه؟', tell: 'احكيلنا اللي حصل', disputeOpen: 'شكوتك مفتوحة. المكان والإدارة شايفينها.', disputeDone: 'الشكوى اتقفلت', until: 'ينفع تقدّم شكوى لحد',
    cats: { not_received: 'دفعت وبيقولوا موصلش', wrong_amount: 'المبلغ غلط', double_charge: 'اتخصم مرتين', rejected_proof: 'رفضوا إيصال صحيح', item_problem: 'مشكلة في الأدوية', service_not_given: 'الكشف أو الخدمة متعملتش', other: 'حاجة تانية' }, cancel: 'الغي الدفع', cancelQ: 'متأكد إنك عايز تلغي الدفع؟ الحجز أو الطلب مش هيتلغي.',
  },
  {
    to: 'To', due: 'Due', paid: 'Paid', back: 'Refunded', left: 'Remaining', reference: 'Payment number', copied: 'Copied', copy: 'Copy', receipt: 'Receipt', refresh: 'Refresh',
    how: 'Transfer with InstaPay', s1: 'Open your bank app or InstaPay and send exactly:', link: 'Pay in the InstaPay app', linkQr: 'or scan this code with your phone', s2: 'to this address:', orPhone: 'or to the mobile:', s3: 'Write this number in the note of the transfer:', s4: 'Come back here and enter the transaction number you got.',
    ref: 'Transaction number', refHint: 'As on the transfer receipt: 6 or more letters or digits', amount: 'Amount you sent', shot: 'Picture of the receipt (optional)', shotOk: 'Picture added', badShot: 'This file is not a picture', send: 'I sent it', late: 'The time is over, but if you did send the money, enter the transaction number and we will find it.',
    again: 'The money left your account and nobody answered?', push: 'Remind them', checking: 'We have your transaction number. The desk is checking it and your place is kept until they confirm.', recon: 'The money left your account and we wait for confirmation. Your booking is kept, do not send it again. If it takes long, open a dispute.',
    cash: 'Pay in cash on the spot or to the courier. The receipt appears here as soon as they take it.', other: 'Pay another way', switch: 'Continue with this', failed: 'The payment did not go through and nothing was taken. Choose another way; your booking or order is kept.',
    open: 'Open the payment page', fawry: 'Fawry code: pay with it at any Fawry shop', unclear: 'The payment company has not given a clear answer yet. Do not pay again now; we ask them every minute.', ask: 'Ask them again',
    refused: 'The transfer you sent was not found. Check its number and send it again. If the money really left your account, open a dispute below.',
    sandbox: 'Test payment page', sandboxNote: 'There is no real payment company behind it. Choose the result you want to try.', approve: 'Payment succeeds', decline: 'Card is declined', timeout_paid: 'Connection drops (money was paid)', timeout_failed: 'Connection drops (not paid)',
    refund: 'Money coming back to you', refundWhere: 'Where should it go?', ipa: 'To InstaPay', credit: 'Credit for next time', cashBack: 'Cash at the desk', yourIpa: 'Your InstaPay address', confirm: 'Confirm',
    refundState: { needs_destination: 'Waiting for your choice', pending: 'Will be sent soon', done: 'Sent' }, transfers: 'Transfers', tState: { pending: 'Being checked', accepted: 'Accepted', rejected: 'Refused', voided: 'Cancelled' },
    tKind: { instapay: 'InstaPay', cash: 'Cash', gateway: 'Payment company', credit: 'Credit' }, why: 'Reason', dispute: 'Open a dispute', disputeAbout: 'What is it about?', tell: 'Tell us what happened', disputeOpen: 'Your dispute is open. The desk and the administration see it.', disputeDone: 'The dispute is closed', until: 'You can open a dispute until',
    cats: { not_received: 'I paid and they say nothing arrived', wrong_amount: 'The amount is wrong', double_charge: 'I was charged twice', rejected_proof: 'A correct receipt was refused', item_problem: 'A problem with the medicines', service_not_given: 'The visit or service did not happen', other: 'Something else' }, cancel: 'Cancel the payment', cancelQ: 'Cancel this payment? The booking or order itself is not cancelled.',
  },
);

export function CopyValue({ value, testId }: { value: string; testId?: string }) {
  const t = useText(TEXT);
  const [done, setDone] = useState(false);
  return (
    <span className="flex items-center gap-2">
      <bdi data-testid={testId} className="clinical-num break-all text-base font-extrabold text-foreground">{value}</bdi>
      <button
        type="button"
        data-icon-only
        aria-label={`${t.copy} ${value}`}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border hover:bg-muted"
        onClick={() => void navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }).catch(() => undefined)}
      >
        <Copy className="h-4 w-4" aria-hidden="true" />
      </button>
      <span role="status" className="text-xs font-semibold text-success">{done ? t.copied : ''}</span>
    </span>
  );
}

function ProofForm({ p, onSend, busy }: { p: PaymentDto; onSend: (body: object) => void; busy: boolean }) {
  const t = useText(TEXT);
  const [ref, setRef] = useState('');
  const [amount, setAmount] = useState(p.remaining_egp || p.due_egp);
  const [image, setImage] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  return (
    <form className="grid gap-3 sm:grid-cols-2" data-testid="proof-form" data-guide="proof" onSubmit={(e) => { e.preventDefault(); onSend({ reference: ref.trim(), amount_egp: amount, ...(image ? { image } : {}) }); }}>
      <Field label={t.ref} hint={t.refHint}><input dir="ltr" data-testid="proof-ref" required minLength={6} maxLength={40} pattern="[A-Za-z0-9\-]{6,40}" autoComplete="off" value={ref} onChange={(e) => setRef(e.target.value)} className={`${FIELD} clinical-num uppercase`} /></Field>
      <Field label={t.amount}><input type="number" inputMode="decimal" data-testid="proof-amount" required min="0.01" step="0.01" value={Number.isNaN(amount) ? '' : amount} onChange={(e) => setAmount(e.target.valueAsNumber)} className={`${FIELD} clinical-num`} /></Field>
      <label className={`${BTN_SECONDARY} cursor-pointer`}>
        <ImagePlus className="h-4 w-4" aria-hidden="true" />
        {image ? t.shotOk : t.shot}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            setBad(false);
            if (f) void smallDataUrl(f, 1100, 0.7).then(setImage).catch(() => setBad(true));
          }}
        />
      </label>
      <button type="submit" data-testid="proof-send" className={BTN_PRIMARY} disabled={busy}>{t.send}</button>
      {bad ? <p role="alert" className="text-sm font-semibold text-destructive">{t.badShot}</p> : null}
    </form>
  );
}

function RefundChoice({ p, onSend, busy }: { p: PaymentDto; onSend: (body: object) => void; busy: boolean }) {
  const t = useText(TEXT);
  const [to, setTo] = useState<'ipa' | 'credit' | 'cash'>('ipa');
  const [ipa, setIpa] = useState('');
  return (
    <form data-testid="refund-choice" className="space-y-3 rounded-2xl border border-warning/40 bg-warning-surface p-4" onSubmit={(e) => { e.preventDefault(); onSend({ destination: to, ...(to === 'ipa' ? { ipa: ipa.trim() } : {}) }); }}>
      <p className="text-sm font-bold text-foreground">{t.refundWhere}</p>
      <div className="flex flex-wrap gap-2">
        {([['ipa', t.ipa], ['credit', t.credit], ['cash', t.cashBack]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={to === id} data-testid={`refund-${id}`} onClick={() => setTo(id)} className={to === id ? BTN_PRIMARY : BTN_SECONDARY}>{label}</button>
        ))}
      </div>
      {to === 'ipa' ? <Field label={t.yourIpa}><input dir="ltr" data-testid="refund-ipa" required placeholder="name@instapay" value={ipa} onChange={(e) => setIpa(e.target.value)} className={FIELD} /></Field> : null}
      <button type="submit" data-testid="refund-send" className={BTN_PRIMARY} disabled={busy || p.status === 'REFUNDED'}>{t.confirm}</button>
    </form>
  );
}

/** One payment, from the first step to the receipt. Every amount on it comes from the server. */
export function PaymentView({ id }: { id: string }) {
  const t = useText(TEXT);
  const { locale, pick, prefix } = useLang();
  const fmt = cairoFormat(locale);
  const methodName = useMethodName();
  const router = useRouter();
  const q = useGet<PaymentDto>(`/v1/payments/${id}`, { every: 20_000 });
  const p = q.data;
  const act = useSend<PaymentDto>({ refresh: ['/v1/payments', '/v1/orders'] });
  const [switching, setSwitching] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [disputing, setDisputing] = useState(false);
  const [dispute, setDispute] = useState({ category: 'not_received', reason: '' });
  const options = useGet<PaymentOptionsResponse>(switching && p ? `/v1/payments/options?subject_type=${p.subject_type}&subject_id=${p.subject_id}` : null);
  if (q.error && !p) return <ProblemAlert error={q.error} onRetry={() => void q.refetch()} />;
  if (!p) return <SkeletonRows shape="card" />;

  const send = (path: string, body: object = {}) => act.mutate({ path: `/v1/payments/${id}/${path}`, body });
  const busy = act.isPending;
  /** The test company sends the browser back to the same page as the real one. */
  const playSandbox = (outcome: SandboxOutcome) =>
    act.mutate(
      { path: `/v1/payments/${id}/sandbox`, body: { outcome } },
      { onSuccess: () => { if (!outcome.startsWith('timeout')) router.push(`${prefix}/payment/callback?pid=${id}` as never); } },
    );
  const pending = p.transfers.some((x) => x.status === 'pending');
  const canProve = p.pay_to !== null && ['AWAITING_PROOF', 'PARTIALLY_PAID', 'EXPIRED', 'FAILED'].includes(p.status);
  const refused = canProve && p.status === 'FAILED' ? p.transfers.filter((x) => x.status === 'rejected').at(-1) : undefined;
  const canSwitch = p.remaining_egp > 0 && !pending && !p.gateway?.unresolved && !['CANCELLED', 'REFUNDED', 'REFUND_PENDING', 'DISPUTED'].includes(p.status);
  const canDispute = p.dispute?.status !== 'open' && (p.paid_egp > 0 || p.transfers.some((x) => x.status === 'rejected' || x.status === 'pending')) && (!p.dispute_until || p.dispute_until > new Date().toISOString());
  const switcher = switching || (p.status === 'FAILED' && !canProve);

  return (
    <div className="mx-auto max-w-3xl space-y-5" data-testid="payment" data-status={p.status}>
      <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6" data-guide="summary">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 flex-1 text-lg font-extrabold text-foreground">{t.to} {p.payee.name}</h1>
          <PayChip status={p.status} />
          <TestNote show={p.is_test} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{t.reference} <bdi data-testid="pay-reference" className="clinical-num font-bold text-foreground">{p.reference}</bdi> · {methodName(p)}</p>
        <div className="mt-4 border-t border-border pt-3">
          {p.breakdown.map((b, i) => <Row key={i} label={pick(b.label)}>{money(b.amount_egp, locale)}</Row>)}
          <Row label={t.due} strong>{money(p.due_egp, locale)}</Row>
          {p.paid_egp > 0 ? <Row label={t.paid}>{money(p.paid_egp, locale)}</Row> : null}
          {p.refunded_egp > 0 ? <Row label={t.back}>{money(p.refunded_egp, locale)}</Row> : null}
          {p.remaining_egp > 0 && p.paid_egp > 0 ? <Row label={t.left} strong><span data-testid="remaining">{money(p.remaining_egp, locale)}</span></Row> : null}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {p.receipt_no ? <Link data-testid="open-receipt" className={BTN_PRIMARY} href={`${prefix}/print/receipts/${p.id}` as never}><FileText className="h-4 w-4" aria-hidden="true" />{t.receipt}</Link> : null}
          {p.expires_at ? <Countdown until={p.expires_at} onOver={() => void q.refetch()} /> : null}
        </div>
      </section>

      {act.error ? <ProblemAlert error={act.error} /> : null}

      {p.refunds.some((r) => r.status === 'needs_destination') ? <RefundChoice p={p} busy={busy} onSend={(b) => send('refund-choice', b)} /> : null}

      {canProve && p.pay_to ? (
        <Section icon={Landmark} title={t.how} testId="instapay-steps">
          {p.status === 'EXPIRED' ? <p className="mb-3 rounded-xl bg-warning-surface p-3 text-sm font-semibold text-foreground">{t.late}</p> : null}
          {p.status === 'FAILED' ? <p data-testid="refused" className="mb-3 rounded-xl bg-warning-surface p-3 text-sm font-semibold text-foreground">{t.refused}{refused?.reason ? ` ${t.why}: ${refused.reason}` : ''}</p> : null}
          <ol className="mb-5 list-decimal space-y-2 ps-5 text-sm text-foreground">
            <li>{t.s1} <CopyValue testId="pay-amount" value={String(p.remaining_egp || p.due_egp)} /></li>
            <li>{t.s2} {p.pay_to.ipa ? <CopyValue testId="pay-ipa" value={p.pay_to.ipa} /> : null}{p.pay_to.phone ? <>{t.orPhone} <CopyValue value={p.pay_to.phone} /></> : null}
              {p.pay_to.link ? (
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  <a data-testid="instapay-link" className={BTN_PRIMARY} href={p.pay_to.link} target="_blank" rel="noopener noreferrer"><Landmark className="h-4 w-4" aria-hidden="true" />{t.link}</a>
                  <figure className="hidden items-center gap-3 sm:flex"><Qr value={p.pay_to.link} size={112} label={t.link} /><figcaption className="text-xs text-muted-foreground">{t.linkQr}</figcaption></figure>
                </div>
              ) : null}
            </li>
            <li>{t.s3} <CopyValue value={p.reference} /></li>
            <li>{t.s4}</li>
          </ol>
          <ProofForm key={p.remaining_egp} p={p} busy={busy} onSend={(b) => send('proof', b)} />
        </Section>
      ) : null}

      {p.status === 'AWAITING_VERIFICATION' || p.status === 'PENDING_RECONCILIATION' ? (
        <Section icon={RefreshCw} title={p.status === 'PENDING_RECONCILIATION' ? t.again : t.transfers} testId="verifying">
          <p className="text-sm text-foreground">{p.status === 'PENDING_RECONCILIATION' ? t.recon : t.checking}</p>
          {p.status === 'AWAITING_VERIFICATION' ? (
            <div className="mt-3 flex flex-wrap items-center gap-3"><span className="text-sm text-muted-foreground">{t.again}</span><button type="button" data-testid="reconcile" className={BTN_SECONDARY} disabled={busy} onClick={() => send('reconcile')}>{t.push}</button></div>
          ) : null}
        </Section>
      ) : null}

      {p.status === 'PENDING_AT_DESK' ? <p data-testid="cash-note" className="rounded-2xl border border-border bg-card p-4 text-sm font-semibold text-foreground">{t.cash}</p> : null}

      {p.status === 'PROCESSING_GATEWAY' && p.gateway ? (
        <Section icon={Wallet} title={p.gateway.is_test ? t.sandbox : methodName(p)} testId="gateway">
          {p.gateway.unresolved ? (
            <div className="space-y-3">
              <p className="flex items-start gap-2 text-sm font-semibold text-foreground"><AlertTriangle className="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />{t.unclear}</p>
              <button type="button" data-testid="ask-gateway" className={BTN_SECONDARY} disabled={busy} onClick={() => send('reconcile')}><RefreshCw className="h-4 w-4" aria-hidden="true" />{t.ask}</button>
            </div>
          ) : (
            <div className="space-y-4">
              {p.gateway.fawry_code ? <div><p className="text-sm text-muted-foreground">{t.fawry}</p><CopyValue testId="fawry-code" value={p.gateway.fawry_code} /></div> : null}
              {p.gateway.checkout_url ? <a className={BTN_PRIMARY} href={p.gateway.checkout_url} rel="noopener noreferrer">{t.open}</a> : null}
              {p.gateway.is_test ? (
                <>
                  <p className="text-sm text-muted-foreground">{t.sandboxNote}</p>
                  <div className="flex flex-wrap gap-2">
                    {(['approve', 'decline', 'timeout_paid', 'timeout_failed'] as SandboxOutcome[]).map((o) => (
                      <button key={o} type="button" data-testid={`sandbox-${o}`} className={o === 'approve' ? BTN_PRIMARY : BTN_SECONDARY} disabled={busy} onClick={() => playSandbox(o)}>{t[o]}</button>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          )}
        </Section>
      ) : null}

      {canSwitch ? (
        switcher ? (
          <section className="space-y-4 rounded-3xl border border-border bg-card p-5">
            {p.status === 'FAILED' ? <p className="text-sm font-semibold text-foreground">{t.failed}</p> : null}
            {!switching ? <button type="button" data-testid="switch-method" className={BTN_PRIMARY} onClick={() => setSwitching(true)}>{t.other}</button> : null}
            {options.error ? <ProblemAlert error={options.error} /> : null}
            {options.data ? (
              <>
                <MethodPicker methods={options.data.methods} value={choice} onChange={setChoice} except={p.status === 'FAILED' || p.status === 'EXPIRED' ? undefined : { method: p.method, ...(p.channel ? { channel: p.channel } : {}) }} />
                <button type="button" data-testid="switch-send" className={BTN_PRIMARY} disabled={!choice || busy} onClick={() => { send('method', choice!); setSwitching(false); setChoice(null); }}>{t.switch}</button>
              </>
            ) : null}
          </section>
        ) : <button type="button" data-testid="switch-method" className={BTN_SECONDARY} onClick={() => setSwitching(true)}>{t.other}</button>
      ) : null}

      {p.transfers.length ? (
        <Section icon={Landmark} title={t.transfers} testId="transfers">
          <ul className="divide-y divide-border">
            {p.transfers.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                <span className="min-w-0 flex-1 text-foreground">{t.tKind[x.kind]} {x.reference ? <bdi className="clinical-num text-muted-foreground">{x.reference}</bdi> : null}<span className="block text-xs text-muted-foreground">{fmt.when(x.submitted_at)}{x.reason ? ` · ${t.why}: ${x.reason}` : ''}</span></span>
                <span className="clinical-num font-bold text-foreground">{money(x.received_egp ?? x.claimed_egp, locale)}</span>
                <Chip tone={x.status === 'accepted' ? 'good' : x.status === 'pending' ? 'info' : 'bad'}>{t.tState[x.status]}</Chip>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {p.refunds.length ? (
        <Section icon={Undo2} title={t.refund} testId="refunds">
          <ul className="divide-y divide-border">
            {p.refunds.map((r) => (
              <li key={r.id} data-testid="refund" data-status={r.status} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                <span className="min-w-0 flex-1 text-foreground">{r.destination === 'ipa' ? <bdi>{r.ipa ?? t.ipa}</bdi> : r.destination === 'credit' ? t.credit : r.destination === 'cash' ? t.cashBack : r.destination === 'gateway' ? methodName(p) : '—'}</span>
                <span className="clinical-num font-bold text-foreground">{money(r.amount_egp, locale)}</span>
                <Chip tone={r.status === 'done' ? 'good' : 'warn'}>{t.refundState[r.status]}</Chip>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {p.dispute ? (
        <p data-testid="dispute" data-status={p.dispute.status} className="rounded-2xl border border-border bg-card p-4 text-sm text-foreground"><b>{p.dispute.status === 'open' ? t.disputeOpen : t.disputeDone}</b><span className="mt-1 block text-muted-foreground">{t.cats[p.dispute.category]} · {p.dispute.reason}{p.dispute.resolution ? ` · ${p.dispute.resolution}` : ''}</span></p>
      ) : null}
      {canDispute && !disputing ? <button type="button" data-testid="open-dispute" className={BTN_SECONDARY} onClick={() => setDisputing(true)}><Scale className="h-4 w-4" aria-hidden="true" />{t.dispute}</button> : null}
      {canDispute && disputing ? (
        <form className="space-y-3 rounded-3xl border border-border bg-card p-5" onSubmit={(e) => { e.preventDefault(); send('dispute', { category: dispute.category, reason: dispute.reason.trim() }); setDisputing(false); }}>
          <Field label={t.disputeAbout}>
            <select data-testid="dispute-category" value={dispute.category} onChange={(e) => setDispute({ ...dispute, category: e.target.value })} className={FIELD}>
              {Object.entries(t.cats).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label={t.tell} hint={p.dispute_until ? `${t.until} ${fmt.day(p.dispute_until)}` : undefined}><textarea data-testid="dispute-reason" required minLength={5} maxLength={300} rows={3} value={dispute.reason} onChange={(e) => setDispute({ ...dispute, reason: e.target.value })} className={FIELD} /></Field>
          <button type="submit" data-testid="dispute-send" className={BTN_PRIMARY} disabled={busy || dispute.reason.trim().length < 5}>{t.dispute}</button>
        </form>
      ) : null}
      {p.paid_egp === 0 && ['AWAITING_PROOF', 'PENDING_AT_DESK', 'FAILED'].includes(p.status) && p.subject_type === 'appointment' ? (
        <AskButton danger label={t.cancel} question={t.cancelQ} reason={false} disabled={busy} testId="cancel-payment" onSend={() => send('cancel')} />
      ) : null}
    </div>
  );
}
