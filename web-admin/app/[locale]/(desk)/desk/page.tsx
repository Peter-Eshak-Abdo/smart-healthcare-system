'use client';

import { QueueBoard } from '@/components/clinic/QueueBoard';
import { DeskStrip } from '@/components/home/RoleHome';

export default function DeskPage() {
  return (
    <>
      <DeskStrip />
      <QueueBoard canPay />
    </>
  );
}
