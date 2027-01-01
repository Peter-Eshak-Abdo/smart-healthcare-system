'use client';

import { DeskPayments } from '@/components/pay/DeskPayments';
import { useCurrentRole } from '@/lib/auth/current-role';

export default function PharmacyPaymentsPage() {
  const role = useCurrentRole();
  return <DeskPayments mayResolve={role === 'pharmacist' || role === 'pharmacy_manager'} />;
}
