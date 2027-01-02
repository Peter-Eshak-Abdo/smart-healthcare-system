'use client';

import type { QuoteLine } from '@smarthealth/contracts';
import { AlertTriangle, FileText, Minus, Pill, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { Chip } from '@/components/care/ui';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';
import { cn } from '@/lib/utils';

const TEXT = defineText(
  {
    less: 'قلّل', more: 'زوّد', remove: 'شيل', rx: 'بروشتة', controlled: 'دوا خاضع للرقابة', approval: 'محتاج موافقة الصيدلي', approvalWhy: 'أكتر من المكتوب في الروشتة أو كمية كبيرة', prescribed: 'المكتوب في الروشتة', pack: 'علبة', each: 'للعلبة', left: 'المتاح',
    blocked: { out_of_stock: 'الكمية مش موجودة', rx_required: 'لازم روشتة', rx_expired: 'الروشتة انتهت. اطلب من الدكتور يجددها', rx_cancelled: 'الدكتور لغى الروشتة', rx_dispensed: 'الدوا ده اتصرف قبل كده', rx_in_other_order: 'موجود في طلب تاني مفتوح', controlled_over_limit: 'مينفعش أكتر من المكتوب في الروشتة', not_sold_here: 'مش موجود في الصيدلية دي' },
  },
  {
    less: 'Less', more: 'More', remove: 'Remove', rx: 'Prescription', controlled: 'Controlled medicine', approval: 'Requires pharmacist approval', approvalWhy: 'More than prescribed, or a large amount', prescribed: 'Prescribed', pack: 'packs', each: 'a pack', left: 'Available',
    blocked: { out_of_stock: 'Not enough in stock', rx_required: 'Needs a prescription', rx_expired: 'The prescription has expired. Ask the doctor to renew it', rx_cancelled: 'The doctor cancelled the prescription', rx_dispensed: 'Already dispensed', rx_in_other_order: 'Already in another open order', controlled_over_limit: 'Not more than prescribed', not_sold_here: 'Not sold at this pharmacy' },
  },
);

/** One medicine in the cart: what it is, how much, and every reason to stop and look. */
export function CartLine({ line, onQuantity }: { line: QuoteLine; onQuantity: (n: number) => void }) {
  const t = useText(TEXT);
  const { locale, en } = useLang();
  const name = en ? line.name : line.name_ar || line.name;
  const step = 'flex h-11 w-11 items-center justify-center hover:bg-muted';
  return (
    <li data-testid="cart-line" data-blocked={line.blocked ?? ''} className={cn('rounded-2xl border bg-background p-4', line.blocked ? 'border-destructive/50' : 'border-border')}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary"><Pill className="h-5 w-5" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-foreground">{name}</p>
          <p className="text-xs text-muted-foreground"><bdi>{line.strength}</bdi>{line.pack_size ? <> · <bdi>{line.pack_size}</bdi></> : null} · <span className="clinical-num">{money(line.unit_price_egp, locale)}</span> {t.each}</p>
        </div>
        <p className="clinical-num shrink-0 font-extrabold text-foreground">{money(line.line_total_egp, locale)}</p>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {line.rx_number ? <Chip tone="info"><FileText className="h-3.5 w-3.5" aria-hidden="true" />{t.rx} <bdi className="clinical-num">{line.rx_number}</bdi></Chip> : null}
        {line.is_controlled ? <Chip tone="bad"><ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />{t.controlled}</Chip> : null}
        {line.needs_approval && !line.blocked ? <Chip tone="warn" testId="needs-approval"><AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />{t.approval}</Chip> : null}
      </div>
      {line.needs_approval && !line.blocked ? <p className="mt-1 text-xs text-muted-foreground">{t.approvalWhy}</p> : null}
      {line.blocked ? <p role="alert" className="mt-2 text-sm font-semibold text-destructive">{t.blocked[line.blocked]}{line.blocked === 'out_of_stock' ? <> · {t.left}: <span className="clinical-num">{line.available}</span></> : null}</p> : null}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center overflow-hidden rounded-xl border border-border">
          <button type="button" data-testid="less" data-icon-only aria-label={`${t.less} ${name}`} className={step} onClick={() => onQuantity(line.quantity - 1)}><Minus className="h-4 w-4" aria-hidden="true" /></button>
          <span data-testid="quantity" aria-live="polite" className="clinical-num min-w-9 text-center text-sm font-extrabold">{line.quantity}</span>
          <button type="button" data-testid="more" data-icon-only aria-label={`${t.more} ${name}`} className={step} onClick={() => onQuantity(line.quantity + 1)}><Plus className="h-4 w-4" aria-hidden="true" /></button>
        </div>
        {line.prescribed_packs !== null ? <span className="text-xs text-muted-foreground">{t.prescribed}: <span className="clinical-num">{line.prescribed_packs}</span> {t.pack}</span> : null}
        <button type="button" data-testid="remove" aria-label={`${t.remove} ${name}`} className="ms-auto inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-destructive hover:bg-danger-surface" onClick={() => onQuantity(0)}><Trash2 className="h-4 w-4" aria-hidden="true" />{t.remove}</button>
      </div>
    </li>
  );
}
