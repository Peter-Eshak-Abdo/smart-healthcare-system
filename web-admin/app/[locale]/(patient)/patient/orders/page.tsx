'use client';

import type { OrderDto } from '@smarthealth/contracts';
import { ChevronLeft, PackageSearch, ShoppingCart } from 'lucide-react';
import Link from 'next/link';
import { BTN_PRIMARY } from '@/components/common/controls';
import { EmptyState } from '@/components/common/EmptyState';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Section, SkeletonRows } from '@/components/patient/ui';
import { OrderChip } from '@/components/shop/order-status';
import { useGet } from '@/lib/api/hooks';
import { cairoFormat } from '@/lib/cairo';
import { defineText, money, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  { title: 'طلباتي', empty: 'لسه مطلبتش أدوية', hint: 'اطلب أدوية روشتتك من أقرب صيدلية وتابعها لحد ما توصل.', order: 'اطلب دواك', items: 'أصناف' },
  { title: 'My orders', empty: 'No medicine orders yet', hint: 'Order your prescribed medicines from a pharmacy near you and follow them to your door.', order: 'Order medicine', items: 'items' },
);

export default function OrdersPage() {
  const t = useText(TEXT);
  const { locale, prefix } = useLang();
  const fmt = cairoFormat(locale);
  const q = useGet<{ data: OrderDto[] }>('/v1/orders');
  const shop = <Link data-testid="go-shop" className={BTN_PRIMARY} href={`${prefix}/patient/pharmacies` as never}><ShoppingCart className="h-4 w-4" aria-hidden="true" />{t.order}</Link>;
  return (
    <div className="mx-auto max-w-4xl">
      <Section icon={PackageSearch} title={t.title} testId="orders" action={q.data?.data.length ? shop : undefined}>
        {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
        {q.isLoading ? <SkeletonRows /> : null}
        {q.data?.data.length === 0 ? <EmptyState title={t.empty} description={t.hint} action={shop} /> : null}
        <ul className="space-y-3" data-guide="list">
          {q.data?.data.map((o) => (
            <li key={o.id}>
              <Link data-testid="order-row" href={`${prefix}/patient/orders/${o.id}` as never} className="flex items-center gap-3 rounded-2xl border border-border bg-background p-4 hover:bg-muted">
                <span className="min-w-0 flex-1"><span className="block truncate font-bold text-foreground">{o.pharmacy.name}</span><span className="block text-xs text-muted-foreground"><bdi className="clinical-num">{o.number}</bdi> · <span className="clinical-num">{o.items.length}</span> {t.items} · {fmt.when(o.created_at)}</span></span>
                <span className="flex flex-col items-end gap-1"><b className="clinical-num text-sm">{money(o.total_egp, locale)}</b><OrderChip status={o.status} /></span>
                <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground ltr:rotate-180" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
