'use client';

import { useParams } from 'next/navigation';
import { OrderView } from '@/components/shop/OrderView';

export default function OrderPage() {
  return <OrderView id={useParams<{ id: string }>().id} />;
}
