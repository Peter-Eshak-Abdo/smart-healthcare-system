'use client';

import { Beat } from '@/components/skeletons/HoloSkeleton';
import type { RegisterAccountRequest, RegisterAccountResponse } from '@smarthealth/contracts';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { Ambulance, Pill, Stethoscope, UserRound, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent, type ReactNode } from 'react';
import { MedicalScene } from '@/components/auth/MedicalScene';
import { PasswordField } from '@/components/common/PasswordField';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { apiFetch } from '@/lib/api/client';
import { ApiRequestError } from '@/lib/api/errors';
import { AuthFlowError, localePrefix } from '@/lib/auth/portal';
import { completeSignIn } from '@/lib/auth/session-client';
import { getFirebaseBrowserAuth, isFirebaseConfigured } from '@/lib/firebase/client';
import { WidgetBoundary } from '@/components/common/WidgetBoundary';

const STEP1_FIELDS = new Set(['email', 'phone', 'password', 'confirm_password', 'full_name']);

type SelfRole = RegisterAccountRequest['role'];
type BloodType = NonNullable<RegisterAccountRequest['blood_type']>;

const BLOOD_TYPES: BloodType[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const SPECIALTIES: Array<{ code: string; ar: string; en: string }> = [
  { code: 'general_practice', ar: 'طب عام', en: 'General Practice' },
  { code: 'internal_medicine', ar: 'باطنة', en: 'Internal Medicine' },
  { code: 'cardiology', ar: 'قلب وأوعية دموية', en: 'Cardiology' },
  { code: 'emergency_medicine', ar: 'طب الطوارئ', en: 'Emergency Medicine' },
];

const inputCls =
  'w-full rounded-xl sh-field sh-field-focus px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring';

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

export default function RegisterPage() {
  const locale = useLocale() as 'ar' | 'en';
  const prefix = localePrefix(locale);
  const router = useRouter();
  const tApp = useTranslations('app');
  const tAuth = useTranslations('auth');
  const tLegal = useTranslations('legal');

  const [step, setStep] = useState<1 | 2>(1);
  const [role, setRole] = useState<SelfRole>('patient');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [sex, setSex] = useState<'male' | 'female'>('male');
  const [bloodType, setBloodType] = useState<BloodType | 'unknown'>('unknown');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [specialtyCode, setSpecialtyCode] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(
    isFirebaseConfigured() ? null : new AuthFlowError('FIREBASE_NOT_CONFIGURED'),
  );
  const [emailLeft, setEmailLeft] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  const passwordError = password !== '' && password.length < 8 ? tAuth('passwordShort') : null;
  const confirmError = confirmPassword !== '' && !password.startsWith(confirmPassword) ? tAuth('passwordMismatch') : null;
  const emailError = emailLeft && email !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) ? tAuth('emailInvalid') : null;
  const isStaff = role !== 'patient';
  const roles: Array<{ value: SelfRole; label: string; icon: ReactNode }> = [
    { value: 'patient', label: tAuth('rolePatient'), icon: <UserRound className="h-5 w-5" /> },
    { value: 'doctor', label: tAuth('roleDoctor'), icon: <Stethoscope className="h-5 w-5" /> },
    { value: 'pharmacist', label: tAuth('rolePharmacist'), icon: <Pill className="h-5 w-5" /> },
    { value: 'paramedic', label: tAuth('roleParamedic'), icon: <Ambulance className="h-5 w-5" /> },
  ];

  const handleNext = (e: FormEvent) => {
    e.preventDefault();
    setHint(null);
    if (password.length < 8) return setHint(tAuth('passwordTooShort'));
    if (password !== confirmPassword) return setHint(tAuth('passwordMismatch'));
    setStep(2);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setHint(null);
    setError(null);
    const nid = nationalId.trim();
    if ((role === 'patient' || nid) && !/^\d{14}$/.test(nid)) {
      return setHint(tAuth('nationalIdInvalid'));
    }
    if (isStaff && licenseNumber.trim().length < 3) return setHint(tAuth('licenseRequired'));
    if (!acceptTerms) return setHint(tAuth('termsRequired'));

    const auth = getFirebaseBrowserAuth();
    if (!auth) {
      setError(new AuthFlowError('FIREBASE_NOT_CONFIGURED'));
      return;
    }

    const payload: RegisterAccountRequest = {
      role,
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      password,
      confirm_password: confirmPassword,
      full_name: fullName.trim(),
      date_of_birth: dateOfBirth,
      sex,
      preferred_locale: locale,
      accept_terms: true,
      ...(nid ? { national_id: nid } : {}),
      ...(role === 'patient' ? { blood_type: bloodType } : {}),
      ...(isStaff ? { license_number: licenseNumber.trim() } : {}),
      ...(isStaff && specialtyCode ? { specialty_code: specialtyCode } : {}),
    };

    setSubmitting(true);
    try {
      await apiFetch<RegisterAccountResponse>('/v1/auth/register', {
        method: 'POST',
        body: payload,
        locale,
      });
      // Account + claims already exist server-side, so the first token carries the role.
      const cred = await signInWithEmailAndPassword(auth, payload.email, password);
      const { destination } = await completeSignIn(cred.user, locale);
      router.replace(destination as never);
    } catch (err) {
      setError(err);
      setSubmitting(false);
      // If the server points at a field from step 1 (email, phone, password, name), go back there
      // so the user sees the field next to the explanation instead of a dead end on step 2.
      const fields = err instanceof ApiRequestError ? (err.problem.errors ?? []).map((e) => e.path) : [];
      const detail = err instanceof ApiRequestError ? err.problem.detail : undefined;
      if (
        fields.some((f) => STEP1_FIELDS.has(f)) ||
        detail === 'email_already_registered' ||
        detail === 'phone_already_registered' ||
        detail === 'invalid_phone' ||
        detail === 'weak_password'
      ) {
        setStep(1);
      }
    }
  };

  return (
    <main className="sh-lattice flex min-h-screen flex-col items-center justify-center bg-background p-4 pb-24 sm:p-6 sm:pb-24">
      <WidgetBoundary fallback={null}><MedicalScene role={role} compact /></WidgetBoundary>
      <div className="w-full max-w-lg sh-glass rounded-2xl p-6 shadow-md sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <UserPlus className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold text-primary">{tApp('name')}</p>
            <h1 className="text-lg font-bold text-foreground">{tAuth('registerTitle')}</h1>
          </div>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{tAuth('registerSubtitle')}</p>

        <ol className="mt-6 flex items-center gap-3" aria-label="steps">
          {[tAuth('stepCredentials'), tAuth('stepPersonal')].map((label, i) => {
            const active = step >= i + 1;
            return (
              <li key={label} className="flex flex-1 items-center gap-2">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {i + 1}
                </span>
                <span className="text-xs font-semibold text-foreground">{label}</span>
              </li>
            );
          })}
        </ol>

        {(hint || error !== null) && (
          <div className="mt-4 space-y-2" data-testid="register-error">
            {hint ? (
              <p role="alert" className="rounded-xl border border-destructive/40 bg-danger-surface p-3 text-sm font-semibold text-destructive">
                {hint}
              </p>
            ) : null}
            {error !== null ? (
              <ProblemAlert
                error={error}
                onRetry={
                  step === 2 && !submitting
                    ? () => void handleSubmit({ preventDefault: () => undefined } as FormEvent)
                    : undefined
                }
              />
            ) : null}
          </div>
        )}

        {step === 1 ? (
          <form method="post" onSubmit={handleNext} className="mt-5 space-y-4">
            <fieldset data-guide="role">
              <legend className="mb-2 text-sm font-medium text-foreground">{tAuth('accountType')}</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {roles.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    aria-pressed={role === r.value}
                    data-role={r.value}
                    onClick={() => setRole(r.value)}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-3 text-xs font-semibold transition-colors ${
                      role === r.value
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    {r.icon}
                    {r.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <Field id="reg-name" label={tAuth('fullName')}>
              <input id="reg-name" name="full_name" required minLength={2} value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputCls} autoComplete="name" />
            </Field>
            <Field id="reg-email" label={tAuth('email')}>
              <input id="reg-email" name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => setEmailLeft(true)} aria-invalid={emailError !== null} className={inputCls} dir="ltr" autoComplete="email" />
              {emailError ? <p role="alert" className="text-xs font-semibold text-destructive">{emailError}</p> : null}
            </Field>
            <Field id="reg-phone" label={tAuth('phone')}>
              <input id="reg-phone" name="phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01001234567" className={inputCls} dir="ltr" autoComplete="tel" />
            </Field>
            <div className="grid gap-4">
              <Field id="reg-password" label={tAuth('password')}>
                <PasswordField id="reg-password" name="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} error={passwordError} autoComplete="new-password" />
              </Field>
              <Field id="reg-confirm" label={tAuth('confirmPassword')}>
                <PasswordField id="reg-confirm" name="confirm_password" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} error={confirmError} autoComplete="new-password" />
              </Field>
            </div>
            <button type="submit" className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-95">
              {tAuth('next')}
            </button>
          </form>
        ) : (
          <form method="post" onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            <Field id="reg-nid" label={isStaff ? tAuth('nationalIdOptional') : tAuth('nationalId')}>
              <input id="reg-nid" name="national_id" inputMode="numeric" required={!isStaff} maxLength={14} value={nationalId} onChange={(e) => setNationalId(e.target.value.replace(/\D/g, ''))} className={`${inputCls} clinical-num`} dir="ltr" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="reg-dob" label={tAuth('dateOfBirth')}>
                <input id="reg-dob" name="date_of_birth" type="date" required value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className={inputCls} dir="ltr" />
              </Field>
              <Field id="reg-sex" label={tAuth('sex')}>
                <select id="reg-sex" name="sex" value={sex} onChange={(e) => setSex(e.target.value as 'male' | 'female')} className={inputCls}>
                  <option value="male">{tAuth('male')}</option>
                  <option value="female">{tAuth('female')}</option>
                </select>
              </Field>
            </div>
            {!isStaff ? (
              <Field id="reg-blood" label={tAuth('bloodType')}>
                <select id="reg-blood" name="blood_type" value={bloodType} onChange={(e) => setBloodType(e.target.value as BloodType)} className={inputCls}>
                  <option value="unknown">{tAuth('bloodUnknown')}</option>
                  {BLOOD_TYPES.map((b) => (
                    <option key={b} value={b} dir="ltr">
                      {b}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <>
                <Field id="reg-license" label={tAuth('licenseNumber')}>
                  <input id="reg-license" name="license_number" required value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} className={inputCls} dir="ltr" />
                </Field>
                <Field id="reg-specialty" label={tAuth('specialty')}>
                  <select id="reg-specialty" name="specialty_code" value={specialtyCode} onChange={(e) => setSpecialtyCode(e.target.value)} className={inputCls}>
                    <option value="">{tAuth('specialtyNone')}</option>
                    {SPECIALTIES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {locale === 'ar' ? s.ar : s.en}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            )}
            <label className="flex items-start gap-2 text-sm text-foreground">
              <input type="checkbox" id="terms-consent" name="accept_terms" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className="mt-1" />
              <span data-testid="terms-consent">
                {tLegal('acceptPrefix')}{' '}
                <a href={`${prefix}/terms`} target="_blank" rel="noopener" className="font-semibold text-primary underline-offset-2 hover:underline">
                  {tLegal('readTerms')}
                </a>{' '}
                {tLegal('and')}{' '}
                <a href={`${prefix}/privacy`} target="_blank" rel="noopener" className="font-semibold text-primary underline-offset-2 hover:underline">
                  {tLegal('readPrivacy')}
                </a>
              </span>
            </label>
            <div className="flex gap-3 pt-1">
              <button type="button" disabled={submitting} onClick={() => setStep(1)} className="rounded-xl border border-border px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50">
                {tAuth('back')}
              </button>
              <button type="submit" disabled={submitting} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-95 disabled:opacity-50">
                {submitting ? <Beat className="h-4 w-4" /> : null}
                <span>{submitting ? tAuth('registering') : tAuth('submitRegister')}</span>
              </button>
            </div>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {tAuth('haveAccount')}{' '}
          <Link href={`${prefix}/login` as never} className="font-bold text-primary hover:underline">
            {tAuth('signIn')}
          </Link>
        </p>
      </div>
    </main>
  );
}
