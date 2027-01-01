'use client';

import { PharmacyBoard } from '@/components/home/RoleHome';
import { VerifyRx } from '@/components/pharmacy/VerifyRx';
import { useCurrentRole, useRights } from '@/lib/auth/current-role';

/** A pharmacist starts at the counter. The manager and the staff start with the day, and the counter is below it. */
export default function PharmacyHomePage() {
  const role = useCurrentRole();
  const rights = useRights();
  if (!role) return null;
  if (role === 'pharmacist') {
    return (
      <div className="space-y-6">
        <VerifyRx />
        {rights.includes('pharmacy:orders') ? <PharmacyBoard short /> : null}
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <PharmacyBoard />
      {rights.includes('prescription:verify') ? <VerifyRx /> : null}
    </div>
  );
}
