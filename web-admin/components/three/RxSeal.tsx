'use client';

import { RxAuthenticitySeal, type RxSealState } from '@/components/three/RxAuthenticitySeal';

const MAP: Record<'verifying' | 'valid' | 'invalid' | 'expired', RxSealState> = {
  verifying: 'verifying',
  valid: 'authentic',
  invalid: 'failed',
  expired: 'grey',
};

/**
 * Pharmacist-facing signature badge. Same props as before; now renders the animated Ed25519
 * authenticity seal next to the verification details.
 */
export function RxSeal({
  status,
  kid,
  rxNumber,
}: {
  status: 'verifying' | 'valid' | 'invalid' | 'expired';
  kid?: string;
  rxNumber?: string;
}) {
  const isValid = status === 'valid';
  const isInvalid = status === 'invalid';

  return (
    <div
      className={`inline-flex items-center gap-4 rounded-2xl border px-4 py-3 ${
        isValid
          ? 'border-success/50 bg-success-surface text-foreground'
          : isInvalid
            ? 'border-destructive bg-danger-surface text-destructive'
            : 'border-border bg-muted text-foreground'
      }`}
    >
      <RxAuthenticitySeal state={MAP[status]} size={84} arabic />
      <div className="text-start">
        <p className="text-sm font-bold">
          {isValid
            ? 'Ed25519 Signature Verified'
            : isInvalid
              ? 'Signature Tamper Detected'
              : status === 'expired'
                ? 'Expired Artifact'
                : 'Verifying Signature'}
        </p>
        <p className="clinical-num font-mono text-xs text-muted-foreground">
          {rxNumber ? `${rxNumber} · ` : ''}
          {kid ? `kid=${kid}` : 'EdDSA'}
        </p>
      </div>
    </div>
  );
}
