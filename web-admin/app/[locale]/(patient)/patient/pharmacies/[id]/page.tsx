'use client';

import { useParams } from 'next/navigation';
import { Checkout } from '@/components/shop/Checkout';

export default function OrderFromPharmacyPage() {
  const { id } = useParams<{ id: string }>();
  return <Checkout key={id} pharmacyId={id} />;
}
