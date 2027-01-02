import { LabReports } from '@/components/health/LabReports';
import { AddVital, VitalsView } from '@/components/health/Vitals';

/** Blood pressure, sugar and the rest, measured at home, and lab reports. */
export default function PatientHealthPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <AddVital />
      <VitalsView own />
      <LabReports own />
    </div>
  );
}
