'use client';

import { useParams } from 'next/navigation';
import { PaymentView } from '@/components/pay/PaymentView';

export default function PaymentPage() {
  return <PaymentView id={useParams<{ id: string }>().id} />;
}
