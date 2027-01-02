'use client';

import { HeartPulse } from 'lucide-react';
import { useState } from 'react';
import { BTN_SECONDARY } from '@/components/common/controls';
import { Section } from '@/components/patient/ui';
import { useText } from '@/lib/i18n/text';
import { LabReports } from './LabReports';
import { HEALTH } from './text';
import { VitalsView } from './Vitals';

/** For a doctor with access. Loaded on request only, because the patient is told about every look. */
export function PatientHealth({ patientId }: { patientId: string }) {
  const t = useText(HEALTH);
  const [open, setOpen] = useState(false);
  if (open)
    return (
      <div className="space-y-5">
        <VitalsView path={`/v1/doctor/patients/${patientId}/vitals`} />
        <LabReports path={`/v1/doctor/patients/${patientId}/lab-reports`} />
      </div>
    );
  return (
    <Section icon={HeartPulse} title={t.fromPatient} testId="patient-health">
      <p className="mb-4 text-sm leading-7 text-muted-foreground">{t.fromPatientHint}</p>
      <button type="button" data-testid="show-health" className={BTN_SECONDARY} onClick={() => setOpen(true)}>{t.show}</button>
    </Section>
  );
}
