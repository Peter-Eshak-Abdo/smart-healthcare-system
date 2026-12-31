import { BackupPanel } from '@/components/admin/BackupPanel';
import { HealthMonitor } from '@/components/admin/HealthMonitor';

export default function AdminSystemPage() {
  return (
    <div className="space-y-8">
      <HealthMonitor />
      <BackupPanel />
    </div>
  );
}
