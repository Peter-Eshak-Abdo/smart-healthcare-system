import { BackupPanel } from '@/components/admin/BackupPanel';
import { HealthMonitor } from '@/components/admin/HealthMonitor';
import { MessagesPanel } from '@/components/admin/MessagesPanel';

export default function AdminSystemPage() {
  return (
    <div className="space-y-8">
      <HealthMonitor />
      <MessagesPanel />
      <BackupPanel />
    </div>
  );
}
