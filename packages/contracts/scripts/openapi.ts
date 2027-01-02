import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import type { z } from 'zod';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { ErrorCodeEnum, FieldErrorSchema, ProblemDetailsSchema } from '../src/errors.js';
import {
  AccessGrantsResponseSchema,
  AccessLogQuerySchema,
  AccessLogResponseSchema,
  CreateShareCodeRequestSchema,
  CreateShareCodeResponseSchema,
  GrantIdParamSchema,
} from '../src/schemas/access.js';
import {
  AdminAddFacilityMemberRequestSchema,
  AdminAddFacilityMemberResponseSchema,
  AdminApprovalResponseSchema,
  AdminAuditEventsResponseSchema,
  AdminAuditIntegrityQuerySchema,
  AdminAuditIntegrityResponseSchema,
  AdminAuditQuerySchema,
  AdminEmergencySessionsQuerySchema,
  AdminEmergencySessionsResponseSchema,
  AdminFacilitiesResponseSchema,
  AdminFacilityDtoSchema,
  AdminFacilityInputSchema,
  AdminFacilityPatchSchema,
  AdminInviteUserRequestSchema,
  AdminInviteUserResponseSchema,
  AdminMetricsResponseSchema,
  AdminResolveDrugRequestSchema,
  AdminResolveDrugResponseSchema,
  AdminReviewEmergencySessionRequestSchema,
  AdminReviewEmergencySessionResponseSchema,
  AdminSecurityFlagsResponseSchema,
  AdminSetLicenseStatusRequestSchema,
  AdminSetLicenseStatusResponseSchema,
  AdminSetUserRoleRequestSchema,
  AdminSetUserRoleResponseSchema,
  AdminSetUserStatusRequestSchema,
  AdminSetUserStatusResponseSchema,
  AdminUsersQuerySchema,
  AdminUsersResponseSchema,
} from '../src/schemas/admin.js';
import {
  DeviceIdParamSchema,
  PasskeyDtoSchema,
  PasskeyIdParamSchema,
  PasskeyOptionsResponseSchema,
  PasskeyRegisterRequestSchema,
  PasskeysResponseSchema,
  PasskeyStepUpOptionsRequestSchema,
  PasskeyStepUpVerifyRequestSchema,
  RegisterAccountRequestSchema,
  RegisterAccountResponseSchema,
  RegisterDeviceRequestSchema,
  RegisterDeviceResponseSchema,
  StepUpChallengeRequestSchema,
  StepUpChallengeResponseSchema,
  StepUpVerifyRequestSchema,
  StepUpVerifyResponseSchema,
} from '../src/schemas/auth.js';
import {
  BiometricChallengeQuerySchema,
  BiometricChallengeResponseSchema,
  BiometricEnrollResponseSchema,
  BiometricFaceStatusSchema,
} from '../src/schemas/biometric.js';
import {
  AppRoleSchema,
  BloodTypeSchema,
  HealthResponseSchema,
  IdParamSchema,
  LocalizedTextSchema,
  PageMetaSchema,
  PaginationQuerySchema,
  SexSchema,
} from '../src/schemas/common.js';
import {
  ConditionDtoSchema,
  CreateAddendumRequestSchema,
  CreateAddendumResponseSchema,
  CreateConditionRequestSchema,
  CreateDiagnosisRequestSchema,
  CreateDiagnosisResponseSchema,
  CreateEncounterRequestSchema,
  CreateEncounterResponseSchema,
  DoctorPatientsQuerySchema,
  DoctorPatientsResponseSchema,
  DoctorPatientSummaryResponseSchema,
  DoctorUpdateBloodTypeRequestSchema,
  EnteredInErrorRequestSchema,
  EnteredInErrorResponseSchema,
  PatchConditionRequestSchema,
  PatchEncounterRequestSchema,
  PatchEncounterResponseSchema,
  PatientAllergyParamSchema,
  PatientConditionParamSchema,
  PatientIdParamSchema,
  RedeemShareCodeRequestSchema,
  RedeemShareCodeResponseSchema,
  VerifyAllergyRequestSchema,
} from '../src/schemas/doctor.js';
import {
  AppointmentDtoSchema,
  AppointmentIdParamSchema,
  AppointmentStatusResponseSchema,
  BookAppointmentRequestSchema,
  DoctorDayQuerySchema,
  DoctorDayResponseSchema,
  DoctorIdParamSchema,
  DoctorScheduleInputSchema,
  DoctorScheduleResponseSchema,
  DoctorSearchQuerySchema,
  DoctorSearchResponseSchema,
  DoctorSlotsQuerySchema,
  DoctorSlotsResponseSchema,
  FollowUpEligibilitySchema,
  FollowUpQuerySchema,
  MyAppointmentsResponseSchema,
  RescheduleAppointmentRequestSchema,
  SetAppointmentStatusRequestSchema,
} from '../src/schemas/appointments.js';
import {
  AdherenceResponseSchema,
  CreateMedicationScheduleRequestSchema,
  DosesQuerySchema,
  DosesResponseSchema,
  MedicationScheduleDtoSchema,
  MedicationScheduleIdParamSchema,
  MedicationSchedulesResponseSchema,
  PatchMedicationScheduleRequestSchema,
  RecordDoseRequestSchema,
  SnoozeDoseRequestSchema,
  SnoozeDoseResponseSchema,
} from '../src/schemas/medications.js';
import {
  MeResponseSchema,
  PatchMePendingResponseSchema,
  PatchMeRequestSchema,
  PreferencesResponseSchema,
  PreferencesSchema,
} from '../src/schemas/me.js';
import {
  AllergyDtoSchema,
  ConsentRequestSchema,
  ConsentResponseSchema,
  CreateAllergyRequestSchema,
  CriticalInfoResponseSchema,
  EmergencyCardResponseSchema,
  EmergencyContactDtoSchema,
  EmergencyContactInputSchema,
  EmergencyContactPatchSchema,
  EmergencyContactsResponseSchema,
  EncounterIdParamSchema,
  MedicalHistoryQuerySchema,
  MedicalHistoryResponseSchema,
  PatientEncounterDetailSchema,
  PatientOnboardingRequestSchema,
  PatientOnboardingResponseSchema,
  PatientPrescriptionsQuerySchema,
  PatientPrescriptionsResponseSchema,
  UpdateBloodTypeRequestSchema,
  UpdateBloodTypeResponseSchema,
  UpdateEncounterVisibilityRequestSchema,
  UpdateEncounterVisibilityResponseSchema,
} from '../src/schemas/patients.js';
import {
  RefAllergensResponseSchema,
  RefDrugsQuerySchema,
  RefDrugsResponseSchema,
  RefIcd10ResponseSchema,
  RefSearchQuerySchema,
  RefSpecialtiesResponseSchema,
} from '../src/schemas/ref.js';
import {
  JwksResponseSchema,
  MobileConfigResponseSchema,
  ReadyResponseSchema,
} from '../src/schemas/system.js';
import {
  CancelPrescriptionRequestSchema,
  CheckPrescriptionsRequestSchema,
  CheckPrescriptionsResponseSchema,
  DoctorPrescriptionsQuerySchema,
  DoctorPrescriptionsResponseSchema,
  IssuePrescriptionRequestSchema,
  PickupTokenResponseSchema,
  PrescriptionDetailSchema,
} from '../src/schemas/prescriptions.js';
import {
  AiLocaleQuerySchema,
  ChronicAnomaliesRequestSchema,
  PatientAiSummaryParamSchema,
  PrescriptionExplainParamSchema,
  SmartSearchQuerySchema,
  SoapScribeRequestSchema,
  VisionLabReportResponseSchema,
  VisionMedicineBoxResponseSchema,
  VisionPrescriptionOcrResponseSchema,
  VisionUploadRequestSchema,
} from '../src/schemas/ai.js';
import {
  AcquireLeaseRequestSchema,
  AcquireLeaseResponseSchema,
  DispenseRequestSchema,
  DispenseResponseSchema,
  PharmacyFaceVerifyResponseSchema,
  PharmacyGetPrescriptionResponseSchema,
  PharmacyHistoryQuerySchema,
  PharmacyHistoryResponseSchema,
  PharmacyPrescriptionQuerySchema,
  VerifyPrescriptionRequestSchema,
  ReportForgedRxRequestSchema,
  VerifyPrescriptionResponseSchema,
} from '../src/schemas/pharmacy.js';
import {
  EmergencyConfirmCandidateRequestSchema,
  EmergencyIdentifyCardRequestSchema,
  EmergencyIdentifyManualRequestSchema,
  EmergencyIdentifyResponseSchema,
  EmergencyProfileResponseSchema,
  EmergencySessionContactsResponseSchema,
  EmergencySessionParamSchema,
  ExtendEmergencySessionRequestSchema,
  ExtendEmergencySessionResponseSchema,
  OfflineEmergencyEventsRequestSchema,
  OfflineEmergencyEventsResponseSchema,
} from '../src/schemas/emergency.js';
import {
  AssistantMessageResponseSchema,
  AssistantSessionDetailResponseSchema,
  AssistantSessionParamSchema,
  CreateAssistantSessionRequestSchema,
  CreateAssistantSessionResponseSchema,
  SendAssistantMessageRequestSchema,
} from '../src/schemas/assistant.js';

import {
  MarkNotificationsReadRequestSchema,
  NotificationsQuerySchema,
  NotificationsResponseSchema,
  NotificationsUnreadResponseSchema,
  PushTokenIdParamSchema,
  RegisterPushTokenRequestSchema,
  PushConfigResponseSchema,
  AdminNotificationsResponseSchema,
  RegisterPushTokenResponseSchema,
} from '../src/schemas/notifications.js';
import {
  AdminSystemHealthResponseSchema,
  BackupDtoSchema,
  BackupIdParamSchema,
  BackupsResponseSchema,
  CreateBackupRequestSchema,
  VerifyBackupResponseSchema,
} from '../src/schemas/operations.js';
import { registerClinicAndCommerce } from './openapi-clinic-commerce.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../openapi');
const outFile = path.join(outDir, 'smarthealth.v1.yaml');

const PROBLEM_RESPONSE = {
  description: 'RFC 9457 Problem Details error',
  content: { 'application/problem+json': { schema: { $ref: '#/components/schemas/ProblemDetails' } } },
};

const jsonBody = (schema: z.ZodTypeAny) => ({
  content: { 'application/json': { schema } },
});

export function buildOpenApiDocument(): Record<string, unknown> {
  const registry = new OpenAPIRegistry();

  registry.registerComponent('securitySchemes', 'BearerAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
  });

  registry.register('ErrorCode', ErrorCodeEnum);
  registry.register('FieldError', FieldErrorSchema);
  registry.register('ProblemDetails', ProblemDetailsSchema);
  registry.register('LocalizedText', LocalizedTextSchema);
  registry.register('AppRole', AppRoleSchema);
  registry.register('Sex', SexSchema);
  registry.register('BloodType', BloodTypeSchema);
  registry.register('PageMeta', PageMetaSchema);
  registry.register('HealthResponse', HealthResponseSchema);

  const authSec = [{ BearerAuth: [] }];

  // System endpoints
  registry.registerPath({
    method: 'get',
    path: '/v1/health',
    summary: 'Service liveness check',
    tags: ['System'],
    responses: {
      200: { description: 'Service is alive', ...jsonBody(HealthResponseSchema) },
      500: PROBLEM_RESPONSE,
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/ready',
    summary: 'Service dependency readiness check',
    tags: ['System'],
    responses: {
      200: { description: 'Ready', ...jsonBody(ReadyResponseSchema) },
      503: PROBLEM_RESPONSE,
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/.well-known/rx-jwks.json',
    summary: 'Ed25519 JWKS for verifying prescriptions and pickup tokens',
    tags: ['System'],
    responses: { 200: { description: 'JWKS', ...jsonBody(JwksResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/.well-known/emergency-card-jwks.json',
    summary: 'Ed25519 JWKS for verifying offline emergency medical ID cards',
    tags: ['System'],
    responses: { 200: { description: 'JWKS', ...jsonBody(JwksResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/config/mobile',
    summary: 'Mobile client minimum versions and feature flags',
    tags: ['System'],
    responses: { 200: { description: 'Mobile config', ...jsonBody(MobileConfigResponseSchema) } },
  });

  // Auth & Step-up
  registry.registerPath({
    method: 'post',
    path: '/v1/auth/register',
    summary: 'Self-service account registration (patient active immediately; clinical staff pending licence review)',
    tags: ['Auth'],
    request: { body: jsonBody(RegisterAccountRequestSchema) },
    responses: {
      201: { description: 'Account created', ...jsonBody(RegisterAccountResponseSchema) },
      409: PROBLEM_RESPONSE,
      422: PROBLEM_RESPONSE,
      429: PROBLEM_RESPONSE,
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/auth/devices',
    summary: 'Register device P-256 public key for biometric step-up',
    tags: ['Auth'],
    security: authSec,
    request: { body: jsonBody(RegisterDeviceRequestSchema) },
    responses: {
      201: { description: 'Device registered', ...jsonBody(RegisterDeviceResponseSchema) },
      403: PROBLEM_RESPONSE,
      409: PROBLEM_RESPONSE,
      422: PROBLEM_RESPONSE,
    },
  });
  registry.registerPath({
    method: 'delete',
    path: '/v1/auth/devices/{deviceId}',
    summary: 'Revoke registered device',
    tags: ['Auth'],
    security: authSec,
    request: { params: DeviceIdParamSchema },
    responses: { 204: { description: 'Revoked' }, 404: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/auth/step-up/challenge',
    summary: 'Request biometric step-up signing challenge',
    tags: ['Auth'],
    security: authSec,
    request: { body: jsonBody(StepUpChallengeRequestSchema) },
    responses: { 200: { description: 'Challenge', ...jsonBody(StepUpChallengeResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/auth/step-up/verify',
    summary: 'Verify device signature and obtain step-up token',
    tags: ['Auth'],
    security: authSec,
    request: { body: jsonBody(StepUpVerifyRequestSchema) },
    responses: { 200: { description: 'Step-up token', ...jsonBody(StepUpVerifyResponseSchema) }, 401: PROBLEM_RESPONSE, 410: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/auth/passkeys',
    summary: 'List my passkeys (fingerprint, face or PIN of a device)',
    tags: ['Auth'],
    security: authSec,
    responses: { 200: { description: 'Passkeys', ...jsonBody(PasskeysResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/auth/passkeys/options',
    summary: 'WebAuthn creation options (needs a sign-in within the last 5 minutes)',
    tags: ['Auth'],
    security: authSec,
    responses: { 200: { description: 'Options', ...jsonBody(PasskeyOptionsResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/auth/passkeys',
    summary: 'Verify and store a new passkey',
    tags: ['Auth'],
    security: authSec,
    request: { body: jsonBody(PasskeyRegisterRequestSchema) },
    responses: {
      201: { description: 'Passkey stored', ...jsonBody(PasskeyDtoSchema) },
      401: PROBLEM_RESPONSE,
      403: PROBLEM_RESPONSE,
      409: PROBLEM_RESPONSE,
    },
  });
  registry.registerPath({
    method: 'delete',
    path: '/v1/auth/passkeys/{passkeyId}',
    summary: 'Remove a passkey',
    tags: ['Auth'],
    security: authSec,
    request: { params: PasskeyIdParamSchema },
    responses: { 204: { description: 'Removed' }, 404: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/auth/step-up/passkey/options',
    summary: 'WebAuthn request options for a step-up',
    tags: ['Auth'],
    security: authSec,
    request: { body: jsonBody(PasskeyStepUpOptionsRequestSchema) },
    responses: { 200: { description: 'Options', ...jsonBody(PasskeyOptionsResponseSchema) }, 404: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/auth/step-up/passkey/verify',
    summary: 'Verify a passkey signature and obtain a step-up token',
    tags: ['Auth'],
    security: authSec,
    request: { body: jsonBody(PasskeyStepUpVerifyRequestSchema) },
    responses: { 200: { description: 'Step-up token', ...jsonBody(StepUpVerifyResponseSchema) }, 401: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/auth/logout',
    summary: 'Revoke all sessions across devices',
    tags: ['Auth'],
    security: authSec,
    responses: { 204: { description: 'All sessions revoked' }, 403: PROBLEM_RESPONSE },
  });

  // Me
  registry.registerPath({
    method: 'get',
    path: '/v1/me',
    summary: 'Get authenticated user profile, roles, and permissions',
    tags: ['Account'],
    security: authSec,
    responses: { 200: { description: 'Account summary', ...jsonBody(MeResponseSchema) }, 401: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/me/preferences',
    summary: 'How the apps look, speak and remind for this account; null before the first choice',
    tags: ['Account'],
    security: authSec,
    responses: { 200: { description: 'Saved choices', ...jsonBody(PreferencesResponseSchema) } },
  });
  registry.registerPath({
    method: 'put',
    path: '/v1/me/preferences',
    summary: 'Save the display, voice and notification choices',
    tags: ['Account'],
    security: authSec,
    request: { body: jsonBody(PreferencesSchema) },
    responses: { 200: { description: 'Saved choices', ...jsonBody(PreferencesResponseSchema) }, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'patch',
    path: '/v1/me',
    summary: 'Update self profile fields',
    tags: ['Account'],
    security: authSec,
    request: { body: jsonBody(PatchMeRequestSchema) },
    responses: {
      200: { description: 'Updated profile', ...jsonBody(MeResponseSchema) },
      202: { description: 'Phone change pending OTP', ...jsonBody(PatchMePendingResponseSchema) },
      422: PROBLEM_RESPONSE,
    },
  });

  // Patient endpoints
  registry.registerPath({
    method: 'post',
    path: '/v1/patients/me/onboarding',
    summary: 'Complete patient identity onboarding',
    tags: ['Patient'],
    security: authSec,
    request: { body: jsonBody(PatientOnboardingRequestSchema) },
    responses: { 201: { description: 'Onboarded', ...jsonBody(PatientOnboardingResponseSchema) }, 409: PROBLEM_RESPONSE, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/patients/me/consents',
    summary: 'Grant or withdraw patient consent',
    tags: ['Patient'],
    security: authSec,
    request: { body: jsonBody(ConsentRequestSchema) },
    responses: { 201: { description: 'Recorded', ...jsonBody(ConsentResponseSchema) }, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/critical-info',
    summary: 'Read own critical health summary',
    tags: ['Patient'],
    security: authSec,
    responses: { 200: { description: 'Critical info', ...jsonBody(CriticalInfoResponseSchema) } },
  });
  registry.registerPath({
    method: 'put',
    path: '/v1/patients/me/blood-type',
    summary: 'Update patient-reported blood type',
    tags: ['Patient'],
    security: authSec,
    request: { body: jsonBody(UpdateBloodTypeRequestSchema) },
    responses: { 200: { description: 'Updated', ...jsonBody(UpdateBloodTypeResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/patients/me/allergies',
    summary: 'Report an allergy',
    tags: ['Patient'],
    security: authSec,
    request: { body: jsonBody(CreateAllergyRequestSchema) },
    responses: { 201: { description: 'Created', ...jsonBody(AllergyDtoSchema) }, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'delete',
    path: '/v1/patients/me/allergies/{id}',
    summary: 'Delete patient-reported allergy',
    tags: ['Patient'],
    security: authSec,
    request: { params: IdParamSchema },
    responses: { 204: { description: 'Deleted' }, 403: PROBLEM_RESPONSE, 404: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/medical-history',
    summary: 'List patient medical history timeline',
    tags: ['Patient'],
    security: authSec,
    request: { query: MedicalHistoryQuerySchema },
    responses: { 200: { description: 'History page', ...jsonBody(MedicalHistoryResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/encounters/{encounterId}',
    summary: 'Get encounter detail (excludes notes_internal)',
    tags: ['Patient'],
    security: authSec,
    request: { params: EncounterIdParamSchema },
    responses: { 200: { description: 'Encounter detail', ...jsonBody(PatientEncounterDetailSchema) }, 404: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'patch',
    path: '/v1/patients/me/encounters/{encounterId}/visibility',
    summary: 'Toggle encounter restricted visibility',
    tags: ['Patient'],
    security: authSec,
    request: { params: EncounterIdParamSchema, body: jsonBody(UpdateEncounterVisibilityRequestSchema) },
    responses: { 200: { description: 'Updated', ...jsonBody(UpdateEncounterVisibilityResponseSchema) }, 404: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/prescriptions',
    summary: 'List patient prescriptions',
    tags: ['Patient'],
    security: authSec,
    request: { query: PatientPrescriptionsQuerySchema },
    responses: { 200: { description: 'Prescriptions page', ...jsonBody(PatientPrescriptionsResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/emergency-contacts',
    summary: 'List emergency contacts',
    tags: ['Patient'],
    security: authSec,
    responses: { 200: { description: 'Contacts', ...jsonBody(EmergencyContactsResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/patients/me/emergency-contacts',
    summary: 'Create emergency contact',
    tags: ['Patient'],
    security: authSec,
    request: { body: jsonBody(EmergencyContactInputSchema) },
    responses: { 201: { description: 'Created', ...jsonBody(EmergencyContactDtoSchema) }, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'patch',
    path: '/v1/patients/me/emergency-contacts/{id}',
    summary: 'Update emergency contact',
    tags: ['Patient'],
    security: authSec,
    request: { params: IdParamSchema, body: jsonBody(EmergencyContactPatchSchema) },
    responses: { 200: { description: 'Updated', ...jsonBody(EmergencyContactDtoSchema) }, 404: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'delete',
    path: '/v1/patients/me/emergency-contacts/{id}',
    summary: 'Soft-delete emergency contact',
    tags: ['Patient'],
    security: authSec,
    request: { params: IdParamSchema },
    responses: { 204: { description: 'Deleted' }, 404: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/emergency-card',
    summary: 'Issue signed offline Emergency Medical ID card JWS',
    tags: ['Patient'],
    security: authSec,
    responses: { 200: { description: 'Signed emergency card', ...jsonBody(EmergencyCardResponseSchema) } },
  });

  // Access & Biometric
  registry.registerPath({
    method: 'post',
    path: '/v1/patients/me/share-codes',
    summary: 'Create short-lived doctor share code',
    tags: ['Access'],
    security: authSec,
    request: { body: jsonBody(CreateShareCodeRequestSchema) },
    responses: { 201: { description: 'Share code', ...jsonBody(CreateShareCodeResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/access-grants',
    summary: 'List patient access grants',
    tags: ['Access'],
    security: authSec,
    responses: { 200: { description: 'Grants', ...jsonBody(AccessGrantsResponseSchema) } },
  });
  registry.registerPath({
    method: 'delete',
    path: '/v1/patients/me/access-grants/{grantId}',
    summary: 'Revoke doctor access grant',
    tags: ['Access'],
    security: authSec,
    request: { params: GrantIdParamSchema },
    responses: { 204: { description: 'Revoked' }, 404: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/access-log',
    summary: 'Read patient privacy audit log',
    tags: ['Access'],
    security: authSec,
    request: { query: AccessLogQuerySchema },
    responses: { 200: { description: 'Access log', ...jsonBody(AccessLogResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/biometric/challenge',
    summary: 'Issue biometric active liveness challenge',
    tags: ['Biometrics'],
    security: authSec,
    request: { query: BiometricChallengeQuerySchema },
    responses: { 200: { description: 'Challenge', ...jsonBody(BiometricChallengeResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/biometrics/face',
    summary: 'Whether my face is enrolled for emergency identification',
    tags: ['Biometrics'],
    security: authSec,
    responses: { 200: { description: 'Status', ...jsonBody(BiometricFaceStatusSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/patients/me/biometrics/face',
    summary: 'Enroll patient face template via liveness frames',
    tags: ['Biometrics'],
    security: authSec,
    responses: { 201: { description: 'Enrolled', ...jsonBody(BiometricEnrollResponseSchema) }, 403: PROBLEM_RESPONSE, 409: PROBLEM_RESPONSE, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'delete',
    path: '/v1/patients/me/biometrics/face',
    summary: 'Delete patient face biometric templates',
    tags: ['Biometrics'],
    security: authSec,
    responses: { 204: { description: 'Deleted' }, 403: PROBLEM_RESPONSE },
  });

  // Doctor endpoints
  registry.registerPath({
    method: 'post',
    path: '/v1/doctor/access/redeem',
    summary: 'Redeem patient share code for access grant',
    tags: ['Doctor'],
    security: authSec,
    request: { body: jsonBody(RedeemShareCodeRequestSchema) },
    responses: { 201: { description: 'Grant issued', ...jsonBody(RedeemShareCodeResponseSchema) }, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/doctor/patients',
    summary: 'Search patients with active grants for current doctor',
    tags: ['Doctor'],
    security: authSec,
    request: { query: DoctorPatientsQuerySchema },
    responses: { 200: { description: 'Patients', ...jsonBody(DoctorPatientsResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/doctor/patients/{patientId}/summary',
    summary: 'Read clinical patient summary',
    tags: ['Doctor'],
    security: authSec,
    request: { params: PatientIdParamSchema },
    responses: { 200: { description: 'Patient summary', ...jsonBody(DoctorPatientSummaryResponseSchema) }, 403: PROBLEM_RESPONSE, 404: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/doctor/patients/{patientId}/history',
    summary: 'Read clinical medical history (masks external restricted records)',
    tags: ['Doctor'],
    security: authSec,
    request: { params: PatientIdParamSchema, query: MedicalHistoryQuerySchema },
    responses: { 200: { description: 'History', ...jsonBody(MedicalHistoryResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/doctor/patients/{patientId}/encounters',
    summary: 'Create new encounter',
    tags: ['Doctor'],
    security: authSec,
    request: { params: PatientIdParamSchema, body: jsonBody(CreateEncounterRequestSchema) },
    responses: { 201: { description: 'Encounter created', ...jsonBody(CreateEncounterResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'patch',
    path: '/v1/doctor/encounters/{encounterId}',
    summary: 'Update or close encounter',
    tags: ['Doctor'],
    security: authSec,
    request: { params: EncounterIdParamSchema, body: jsonBody(PatchEncounterRequestSchema) },
    responses: { 200: { description: 'Updated', ...jsonBody(PatchEncounterResponseSchema) }, 409: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/doctor/encounters/{encounterId}/addenda',
    summary: 'Append immutable addendum to encounter',
    tags: ['Doctor'],
    security: authSec,
    request: { params: EncounterIdParamSchema, body: jsonBody(CreateAddendumRequestSchema) },
    responses: { 201: { description: 'Addendum added', ...jsonBody(CreateAddendumResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/doctor/encounters/{encounterId}/entered-in-error',
    summary: 'Mark encounter entered in error',
    tags: ['Doctor'],
    security: authSec,
    request: { params: EncounterIdParamSchema, body: jsonBody(EnteredInErrorRequestSchema) },
    responses: { 200: { description: 'Marked entered in error', ...jsonBody(EnteredInErrorResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/doctor/encounters/{encounterId}/diagnoses',
    summary: 'Record encounter diagnosis',
    tags: ['Doctor'],
    security: authSec,
    request: { params: EncounterIdParamSchema, body: jsonBody(CreateDiagnosisRequestSchema) },
    responses: { 201: { description: 'Diagnosis created', ...jsonBody(CreateDiagnosisResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/doctor/patients/{patientId}/conditions',
    summary: 'Record clinician-confirmed chronic condition',
    tags: ['Doctor'],
    security: authSec,
    request: { params: PatientIdParamSchema, body: jsonBody(CreateConditionRequestSchema) },
    responses: { 201: { description: 'Condition created', ...jsonBody(ConditionDtoSchema) } },
  });
  registry.registerPath({
    method: 'patch',
    path: '/v1/doctor/patients/{patientId}/conditions/{id}',
    summary: 'Update condition status',
    tags: ['Doctor'],
    security: authSec,
    request: { params: PatientConditionParamSchema, body: jsonBody(PatchConditionRequestSchema) },
    responses: { 200: { description: 'Condition updated', ...jsonBody(ConditionDtoSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/doctor/patients/{patientId}/allergies',
    summary: 'Record clinician-confirmed allergy',
    tags: ['Doctor'],
    security: authSec,
    request: { params: PatientIdParamSchema, body: jsonBody(CreateAllergyRequestSchema) },
    responses: { 201: { description: 'Allergy created', ...jsonBody(AllergyDtoSchema) } },
  });
  registry.registerPath({
    method: 'patch',
    path: '/v1/doctor/patients/{patientId}/allergies/{id}',
    summary: 'Confirm or refute patient allergy',
    tags: ['Doctor'],
    security: authSec,
    request: { params: PatientAllergyParamSchema, body: jsonBody(VerifyAllergyRequestSchema) },
    responses: { 200: { description: 'Allergy updated', ...jsonBody(AllergyDtoSchema) } },
  });
  registry.registerPath({
    method: 'put',
    path: '/v1/doctor/patients/{patientId}/blood-type',
    summary: 'Confirm patient blood type',
    tags: ['Doctor'],
    security: authSec,
    request: { params: PatientIdParamSchema, body: jsonBody(DoctorUpdateBloodTypeRequestSchema) },
    responses: { 200: { description: 'Updated', ...jsonBody(UpdateBloodTypeResponseSchema) } },
  });

  // Reference data
  registry.registerPath({
    method: 'get',
    path: '/v1/ref/drugs',
    summary: 'Search active drug catalog or generic equivalents',
    tags: ['Reference'],
    security: authSec,
    request: { query: RefDrugsQuerySchema },
    responses: { 200: { description: 'Drugs', ...jsonBody(RefDrugsResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/ref/icd10',
    summary: 'Search ICD-10 diagnostic codes',
    tags: ['Reference'],
    security: authSec,
    request: { query: RefSearchQuerySchema },
    responses: { 200: { description: 'ICD-10 codes', ...jsonBody(RefIcd10ResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/ref/allergens',
    summary: 'Search ingredients and drug classes for allergy coding',
    tags: ['Reference'],
    security: authSec,
    request: { query: RefSearchQuerySchema },
    responses: { 200: { description: 'Allergens', ...jsonBody(RefAllergensResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/ref/specialties',
    summary: 'List medical specialties',
    tags: ['Reference'],
    security: authSec,
    responses: { 200: { description: 'Specialties', ...jsonBody(RefSpecialtiesResponseSchema) } },
  });

  // Admin endpoints
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/users',
    summary: 'List platform users (non-PHI)',
    tags: ['Admin'],
    security: authSec,
    request: { query: AdminUsersQuerySchema },
    responses: { 200: { description: 'Users', ...jsonBody(AdminUsersResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/admin/users',
    summary: 'Invite clinical staff or admin user',
    tags: ['Admin'],
    security: authSec,
    request: { body: jsonBody(AdminInviteUserRequestSchema) },
    responses: { 201: { description: 'Invited', ...jsonBody(AdminInviteUserResponseSchema) }, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'patch',
    path: '/v1/admin/users/{id}/status',
    summary: 'Suspend, reactivate, or deactivate user',
    tags: ['Admin'],
    security: authSec,
    request: { params: IdParamSchema, body: jsonBody(AdminSetUserStatusRequestSchema) },
    responses: { 200: { description: 'Updated', ...jsonBody(AdminSetUserStatusResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'patch',
    path: '/v1/admin/users/{id}/role',
    summary: 'Change user role (two-person approval for admin promotion)',
    tags: ['Admin'],
    security: authSec,
    request: { params: IdParamSchema, body: jsonBody(AdminSetUserRoleRequestSchema) },
    responses: {
      200: { description: 'Role updated', ...jsonBody(AdminSetUserRoleResponseSchema) },
      202: { description: 'Pending second admin approval', ...jsonBody(AdminSetUserRoleResponseSchema) },
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/admin/approvals/{id}/approve',
    summary: 'Approve sensitive pending admin action',
    tags: ['Admin'],
    security: authSec,
    request: { params: IdParamSchema },
    responses: { 200: { description: 'Approved', ...jsonBody(AdminApprovalResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'patch',
    path: '/v1/admin/practitioners/{id}/license',
    summary: 'Update practitioner license status',
    tags: ['Admin'],
    security: authSec,
    request: { params: IdParamSchema, body: jsonBody(AdminSetLicenseStatusRequestSchema) },
    responses: { 200: { description: 'Updated', ...jsonBody(AdminSetLicenseStatusResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/facilities',
    summary: 'List facilities',
    tags: ['Admin'],
    security: authSec,
    responses: { 200: { description: 'Facilities', ...jsonBody(AdminFacilitiesResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/admin/facilities',
    summary: 'Create facility',
    tags: ['Admin'],
    security: authSec,
    request: { body: jsonBody(AdminFacilityInputSchema) },
    responses: { 201: { description: 'Facility created', ...jsonBody(AdminFacilityDtoSchema) } },
  });
  registry.registerPath({
    method: 'patch',
    path: '/v1/admin/facilities/{id}',
    summary: 'Update facility',
    tags: ['Admin'],
    security: authSec,
    request: { params: IdParamSchema, body: jsonBody(AdminFacilityPatchSchema) },
    responses: { 200: { description: 'Facility updated', ...jsonBody(AdminFacilityDtoSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/admin/facilities/{id}/members',
    summary: 'Add practitioner membership to facility',
    tags: ['Admin'],
    security: authSec,
    request: { params: IdParamSchema, body: jsonBody(AdminAddFacilityMemberRequestSchema) },
    responses: { 201: { description: 'Member added', ...jsonBody(AdminAddFacilityMemberResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/audit-events',
    summary: 'Search immutable system audit log',
    tags: ['Admin'],
    security: authSec,
    request: { query: AdminAuditQuerySchema },
    responses: { 200: { description: 'Audit log page', ...jsonBody(AdminAuditEventsResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/audit-events/export',
    summary: 'Export non-PHI audit events CSV',
    tags: ['Admin'],
    security: authSec,
    request: { query: AdminAuditQuerySchema },
    responses: { 200: { description: 'CSV export' } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/audit-integrity',
    summary: 'Verify SHA-256 hash chain integrity of audit log',
    tags: ['Admin'],
    security: authSec,
    request: { query: AdminAuditIntegrityQuerySchema },
    responses: { 200: { description: 'Integrity result', ...jsonBody(AdminAuditIntegrityResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/emergency-sessions',
    summary: 'List break-glass emergency sessions for compliance review',
    tags: ['Admin'],
    security: authSec,
    request: { query: AdminEmergencySessionsQuerySchema },
    responses: { 200: { description: 'Emergency sessions', ...jsonBody(AdminEmergencySessionsResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/admin/emergency-sessions/{id}/review',
    summary: 'Record compliance review on emergency session',
    tags: ['Admin'],
    security: authSec,
    request: { params: IdParamSchema, body: jsonBody(AdminReviewEmergencySessionRequestSchema) },
    responses: { 200: { description: 'Reviewed', ...jsonBody(AdminReviewEmergencySessionResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/security-flags',
    summary: 'List active abuse/liveness security flags',
    tags: ['Admin'],
    security: authSec,
    request: { query: PaginationQuerySchema },
    responses: { 200: { description: 'Security flags', ...jsonBody(AdminSecurityFlagsResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/admin/drug-requests/{id}/resolve',
    summary: 'Resolve missing drug catalogue request',
    tags: ['Admin'],
    security: authSec,
    request: { params: IdParamSchema, body: jsonBody(AdminResolveDrugRequestSchema) },
    responses: { 200: { description: 'Resolved', ...jsonBody(AdminResolveDrugResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/metrics',
    summary: 'Aggregate platform metrics',
    tags: ['Admin'],
    security: authSec,
    responses: { 200: { description: 'KPI metrics', ...jsonBody(AdminMetricsResponseSchema) } },
  });

  // Notifications
  registry.registerPath({
    method: 'get',
    path: '/v1/notifications',
    summary: 'Newest notifications of the signed-in user',
    tags: ['Notifications'],
    security: authSec,
    request: { query: NotificationsQuerySchema },
    responses: { 200: { description: 'Notifications', ...jsonBody(NotificationsResponseSchema) }, 401: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/notifications/unread-count',
    summary: 'How many notifications are unread (cheap enough to poll)',
    tags: ['Notifications'],
    security: authSec,
    responses: { 200: { description: 'Unread count', ...jsonBody(NotificationsUnreadResponseSchema) }, 401: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/notifications/read',
    summary: 'Mark notifications as read',
    tags: ['Notifications'],
    security: authSec,
    request: { body: jsonBody(MarkNotificationsReadRequestSchema) },
    responses: { 200: { description: 'Unread count', ...jsonBody(NotificationsUnreadResponseSchema) }, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/notifications/push-config',
    summary: 'Through which service this browser or phone should receive push messages',
    tags: ['Notifications'],
    security: authSec,
    responses: { 200: { description: 'Public identifiers only', ...jsonBody(PushConfigResponseSchema) }, 401: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/notifications',
    summary: 'The newest messages and what happened to them, without who they were for',
    tags: ['Admin'],
    security: authSec,
    responses: { 200: { description: 'Messages', ...jsonBody(AdminNotificationsResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'put',
    path: '/v1/notifications/push-tokens',
    summary: 'Link this browser or phone to the signed-in user for push messages',
    tags: ['Notifications'],
    security: authSec,
    request: { body: jsonBody(RegisterPushTokenRequestSchema) },
    responses: { 200: { description: 'Linked', ...jsonBody(RegisterPushTokenResponseSchema) }, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'delete',
    path: '/v1/notifications/push-tokens/{tokenId}',
    summary: 'Unlink a browser or phone',
    tags: ['Notifications'],
    security: authSec,
    request: { params: PushTokenIdParamSchema },
    responses: { 204: { description: 'Unlinked (also when it was not linked)' } },
  });

  // Operations: health monitor and backups
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/system-health',
    summary: 'State of every service the platform depends on',
    tags: ['Admin'],
    security: authSec,
    responses: { 200: { description: 'Health', ...jsonBody(AdminSystemHealthResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/backups',
    summary: 'Backup history and retention policy',
    tags: ['Admin'],
    security: authSec,
    responses: { 200: { description: 'Backups', ...jsonBody(BackupsResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/admin/backups',
    summary: 'Start an encrypted backup now (it finishes in the background)',
    tags: ['Admin'],
    security: authSec,
    request: { body: jsonBody(CreateBackupRequestSchema) },
    responses: {
      202: { description: 'Started', ...jsonBody(BackupDtoSchema) },
      403: PROBLEM_RESPONSE,
      409: PROBLEM_RESPONSE,
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/admin/backups/{backupId}/verify',
    summary: 'Read a backup back, decrypt it and compare it with its manifest',
    tags: ['Admin'],
    security: authSec,
    request: { params: BackupIdParamSchema },
    responses: { 200: { description: 'Result', ...jsonBody(VerifyBackupResponseSchema) }, 404: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/backups/{backupId}/download',
    summary: 'Download the encrypted backup file',
    tags: ['Admin'],
    security: authSec,
    request: { params: BackupIdParamSchema },
    responses: {
      200: {
        description: 'Encrypted file (.shbk)',
        content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
      },
      403: PROBLEM_RESPONSE,
      404: PROBLEM_RESPONSE,
    },
  });

  // Patient Prescriptions detail + pickup token
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/prescriptions/{id}',
    summary: 'Get patient prescription details',
    tags: ['Patient'],
    security: authSec,
    request: { params: IdParamSchema },
    responses: { 200: { description: 'Prescription detail', ...jsonBody(PrescriptionDetailSchema) }, 404: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/patients/me/prescriptions/{id}/pickup-tokens',
    summary: 'Generate signed single-use prescription pickup QR token',
    tags: ['Patient'],
    security: authSec,
    request: { params: IdParamSchema },
    responses: { 201: { description: 'Pickup token', ...jsonBody(PickupTokenResponseSchema) }, 403: PROBLEM_RESPONSE, 409: PROBLEM_RESPONSE },
  });

  // Prescriptions (Doctor)
  registry.registerPath({
    method: 'post',
    path: '/v1/prescriptions/check',
    summary: 'Run deterministic drug interaction & allergy check on draft Rx',
    tags: ['Prescriptions'],
    security: authSec,
    request: { body: jsonBody(CheckPrescriptionsRequestSchema) },
    responses: { 200: { description: 'Safety alerts', ...jsonBody(CheckPrescriptionsResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/prescriptions',
    summary: 'Issue signed E-Prescription',
    tags: ['Prescriptions'],
    security: authSec,
    request: { body: jsonBody(IssuePrescriptionRequestSchema) },
    responses: { 201: { description: 'Issued prescription', ...jsonBody(PrescriptionDetailSchema) }, 422: PROBLEM_RESPONSE, 409: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/prescriptions/{id}/cancel',
    summary: 'Cancel remaining prescription items',
    tags: ['Prescriptions'],
    security: authSec,
    request: { params: IdParamSchema, body: jsonBody(CancelPrescriptionRequestSchema) },
    responses: { 200: { description: 'Updated prescription', ...jsonBody(PrescriptionDetailSchema) }, 409: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/doctor/prescriptions',
    summary: 'List doctor issued prescriptions',
    tags: ['Prescriptions'],
    security: authSec,
    request: { query: DoctorPrescriptionsQuerySchema },
    responses: { 200: { description: 'Prescriptions', ...jsonBody(DoctorPrescriptionsResponseSchema) } },
  });

  // Pharmacy
  registry.registerPath({
    method: 'post',
    path: '/v1/pharmacy/prescriptions/verify',
    summary: 'Verify prescription via pickup token or paper code + presence proof',
    tags: ['Pharmacy'],
    security: authSec,
    request: { body: jsonBody(VerifyPrescriptionRequestSchema) },
    responses: { 200: { description: 'Verification result', ...jsonBody(VerifyPrescriptionResponseSchema) }, 401: PROBLEM_RESPONSE, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/pharmacy/prescriptions/{id}',
    summary: 'Read verified prescription for dispensing',
    tags: ['Pharmacy'],
    security: authSec,
    request: { params: IdParamSchema, query: PharmacyPrescriptionQuerySchema },
    responses: { 200: { description: 'Pharmacy Rx context', ...jsonBody(PharmacyGetPrescriptionResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/pharmacy/prescriptions/{id}/lease',
    summary: 'Acquire soft dispensing lease',
    tags: ['Pharmacy'],
    security: authSec,
    request: { params: IdParamSchema, body: jsonBody(AcquireLeaseRequestSchema) },
    responses: { 201: { description: 'Lease acquired', ...jsonBody(AcquireLeaseResponseSchema) }, 409: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'delete',
    path: '/v1/pharmacy/prescriptions/{id}/lease',
    summary: 'Release dispensing lease',
    tags: ['Pharmacy'],
    security: authSec,
    request: { params: IdParamSchema },
    responses: { 204: { description: 'Released' } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/pharmacy/prescriptions/{id}/dispensations',
    summary: 'Dispense full or partial prescription items atomically',
    tags: ['Pharmacy'],
    security: authSec,
    request: { params: IdParamSchema, body: jsonBody(DispenseRequestSchema) },
    responses: { 201: { description: 'Dispensed', ...jsonBody(DispenseResponseSchema) }, 409: PROBLEM_RESPONSE, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/ai/vision/lab-report',
    summary: 'Smart Vision: analyse a lab report photo (abnormal values + Egyptian Arabic explanation)',
    description: 'Mode `lab_report`. Image is hashed (SHA-256) and the AI cache is checked first (a repeated image costs 0 tokens); output is capped at 400 tokens; counted against the daily vision quota; audit-logged without the image.',
    tags: ['AI'],
    security: authSec,
    request: { body: { content: { 'multipart/form-data': { schema: VisionUploadRequestSchema } } } },
    responses: {
      200: { description: 'Structured analysis', ...jsonBody(VisionLabReportResponseSchema) },
      401: PROBLEM_RESPONSE,
      403: PROBLEM_RESPONSE,
      422: PROBLEM_RESPONSE,
      429: PROBLEM_RESPONSE,
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/ai/vision/prescription-ocr',
    summary: 'Smart Vision: digitise a paper prescription photo',
    description: 'Mode `paper_rx`. Image is hashed (SHA-256) and the AI cache is checked first (a repeated image costs 0 tokens); output is capped at 400 tokens; counted against the daily vision quota; audit-logged without the image.',
    tags: ['AI'],
    security: authSec,
    request: { body: { content: { 'multipart/form-data': { schema: VisionUploadRequestSchema } } } },
    responses: {
      200: { description: 'Structured analysis', ...jsonBody(VisionPrescriptionOcrResponseSchema) },
      401: PROBLEM_RESPONSE,
      403: PROBLEM_RESPONSE,
      422: PROBLEM_RESPONSE,
      429: PROBLEM_RESPONSE,
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/ai/vision/medicine-box',
    summary: 'Smart Vision: identify a medicine box and cross-check allergies and active medications locally',
    description: 'Mode `medicine_box`. Image is hashed (SHA-256) and the AI cache is checked first (a repeated image costs 0 tokens); output is capped at 400 tokens; counted against the daily vision quota; audit-logged without the image.',
    tags: ['AI'],
    security: authSec,
    request: { body: { content: { 'multipart/form-data': { schema: VisionUploadRequestSchema } } } },
    responses: {
      200: { description: 'Structured analysis', ...jsonBody(VisionMedicineBoxResponseSchema) },
      401: PROBLEM_RESPONSE,
      403: PROBLEM_RESPONSE,
      422: PROBLEM_RESPONSE,
      429: PROBLEM_RESPONSE,
    },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/pharmacy/face-verifications',
    summary: '1:1 presence face check at pharmacy counter',
    tags: ['Pharmacy'],
    security: authSec,
    responses: { 200: { description: 'Face verification result', ...jsonBody(PharmacyFaceVerifyResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/pharmacy/dispensations',
    summary: 'List pharmacy dispensing history',
    tags: ['Pharmacy'],
    security: authSec,
    request: { query: PharmacyHistoryQuerySchema },
    responses: { 200: { description: 'History', ...jsonBody(PharmacyHistoryResponseSchema) } },
  });

  // Emergency
  registry.registerPath({
    method: 'post',
    path: '/v1/emergency/identify',
    summary: 'Identify unresponsive patient via face biometrics',
    tags: ['Emergency'],
    security: authSec,
    responses: { 200: { description: 'Identification outcome', ...jsonBody(EmergencyIdentifyResponseSchema) }, 422: PROBLEM_RESPONSE, 503: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/emergency/identify/confirm',
    summary: 'Confirm candidate from possible_match tokens',
    tags: ['Emergency'],
    security: authSec,
    request: { body: jsonBody(EmergencyConfirmCandidateRequestSchema) },
    responses: { 200: { description: 'Session opened', ...jsonBody(EmergencyIdentifyResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/emergency/identify/card',
    summary: 'Identify patient via signed Emergency Medical ID QR card',
    tags: ['Emergency'],
    security: authSec,
    request: { body: jsonBody(EmergencyIdentifyCardRequestSchema) },
    responses: { 200: { description: 'Session opened', ...jsonBody(EmergencyIdentifyResponseSchema) }, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/emergency/identify/manual',
    summary: 'Identify patient via national ID or passport fallback',
    tags: ['Emergency'],
    security: authSec,
    request: { body: jsonBody(EmergencyIdentifyManualRequestSchema) },
    responses: { 200: { description: 'Match or no_match', ...jsonBody(EmergencyIdentifyResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/emergency/sessions/{sessionId}/profile',
    summary: 'Read strict closed Emergency Profile for active session',
    tags: ['Emergency'],
    security: authSec,
    request: { params: EmergencySessionParamSchema },
    responses: { 200: { description: 'Closed emergency profile', ...jsonBody(EmergencyProfileResponseSchema) }, 410: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/emergency/sessions/{sessionId}/contacts',
    summary: 'Read emergency contacts for active session (audited)',
    tags: ['Emergency'],
    security: authSec,
    request: { params: EmergencySessionParamSchema },
    responses: { 200: { description: 'Contacts', ...jsonBody(EmergencySessionContactsResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/emergency/sessions/{sessionId}/extend',
    summary: 'Extend emergency session once during active transport',
    tags: ['Emergency'],
    security: authSec,
    request: { params: EmergencySessionParamSchema, body: jsonBody(ExtendEmergencySessionRequestSchema) },
    responses: { 200: { description: 'Extended', ...jsonBody(ExtendEmergencySessionResponseSchema) }, 409: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/emergency/sessions/{sessionId}/close',
    summary: 'Close active emergency session',
    tags: ['Emergency'],
    security: authSec,
    request: { params: EmergencySessionParamSchema },
    responses: { 204: { description: 'Closed' } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/emergency/offline-events',
    summary: 'Sync offline signed emergency card access audit events',
    tags: ['Emergency'],
    security: authSec,
    request: { body: jsonBody(OfflineEmergencyEventsRequestSchema) },
    responses: { 202: { description: 'Accepted', ...jsonBody(OfflineEmergencyEventsResponseSchema) } },
  });

  // Assistant
  registry.registerPath({
    method: 'post',
    path: '/v1/assistant/sessions',
    summary: 'Start patient symptom guidance session',
    tags: ['Assistant'],
    security: authSec,
    request: { body: jsonBody(CreateAssistantSessionRequestSchema) },
    responses: { 201: { description: 'Session created', ...jsonBody(CreateAssistantSessionResponseSchema) }, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/assistant/sessions/{sessionId}/messages',
    summary: 'Send symptom message for red-flag check and AI guidance',
    tags: ['Assistant'],
    security: authSec,
    request: { params: AssistantSessionParamSchema, body: jsonBody(SendAssistantMessageRequestSchema) },
    responses: { 200: { description: 'Triage response', ...jsonBody(AssistantMessageResponseSchema) }, 429: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/assistant/sessions/{sessionId}',
    summary: 'Read assistant session transcript',
    tags: ['Assistant'],
    security: authSec,
    request: { params: AssistantSessionParamSchema },
    responses: { 200: { description: 'Session transcript', ...jsonBody(AssistantSessionDetailResponseSchema) } },
  });
  registry.registerPath({
    method: 'delete',
    path: '/v1/assistant/sessions/{sessionId}',
    summary: 'Hard-delete assistant session and messages',
    tags: ['Assistant'],
    security: authSec,
    request: { params: AssistantSessionParamSchema },
    responses: { 204: { description: 'Deleted' } },
  });

  registry.registerPath({
    method: 'get',
    path: '/v1/doctors',
    summary: 'Search doctors by name, specialty and governorate',
    tags: ['Appointments'],
    security: authSec,
    request: { query: DoctorSearchQuerySchema },
    responses: { 200: { description: 'Doctors open for booking', ...jsonBody(DoctorSearchResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/doctors/{doctorId}/slots',
    summary: 'Free and taken times for a doctor',
    tags: ['Appointments'],
    security: authSec,
    request: { params: DoctorIdParamSchema, query: DoctorSlotsQuerySchema },
    responses: { 200: { description: 'Times per day', ...jsonBody(DoctorSlotsResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/appointments/followup-eligibility',
    summary: 'Whether I may book a follow-up with this doctor, until when, and why not',
    tags: ['Appointments'],
    security: authSec,
    request: { query: FollowUpQuerySchema },
    responses: { 200: { description: 'The right to a follow-up', ...jsonBody(FollowUpEligibilitySchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/appointments',
    summary: 'My appointments',
    tags: ['Appointments'],
    security: authSec,
    responses: { 200: { description: 'Upcoming and past appointments', ...jsonBody(MyAppointmentsResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/appointments',
    summary: 'Book an appointment (Idempotency-Key required)',
    tags: ['Appointments'],
    security: authSec,
    request: { body: { content: { 'application/json': { schema: BookAppointmentRequestSchema } } } },
    responses: { 201: { description: 'Booked', ...jsonBody(AppointmentDtoSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/appointments/{appointmentId}/reschedule',
    summary: 'Move an appointment to another time',
    tags: ['Appointments'],
    security: authSec,
    request: { params: AppointmentIdParamSchema, body: { content: { 'application/json': { schema: RescheduleAppointmentRequestSchema } } } },
    responses: { 200: { description: 'Moved', ...jsonBody(AppointmentDtoSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/appointments/{appointmentId}/cancel',
    summary: 'Cancel an appointment',
    tags: ['Appointments'],
    security: authSec,
    request: { params: AppointmentIdParamSchema },
    responses: { 200: { description: 'Cancelled', ...jsonBody(AppointmentDtoSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/appointments/{appointmentId}/check-in',
    summary: 'Check in on the day and join the queue',
    tags: ['Appointments'],
    security: authSec,
    request: { params: AppointmentIdParamSchema },
    responses: { 200: { description: 'Checked in with a queue number', ...jsonBody(AppointmentDtoSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/doctor/appointments',
    summary: "The doctor's day with the waiting queue",
    tags: ['Appointments'],
    security: authSec,
    request: { query: DoctorDayQuerySchema },
    responses: { 200: { description: 'Appointments of the day', ...jsonBody(DoctorDayResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/doctor/appointments/{appointmentId}/status',
    summary: 'Move a visit along: waiting, in consultation, completed, no-show',
    tags: ['Appointments'],
    security: authSec,
    request: { params: AppointmentIdParamSchema, body: { content: { 'application/json': { schema: SetAppointmentStatusRequestSchema } } } },
    responses: { 200: { description: 'New status', ...jsonBody(AppointmentStatusResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/doctor/schedule',
    summary: 'My clinic hours',
    tags: ['Appointments'],
    security: authSec,
    responses: { 200: { description: 'Clinic hours', ...jsonBody(DoctorScheduleResponseSchema) } },
  });
  registry.registerPath({
    method: 'put',
    path: '/v1/doctor/schedule',
    summary: 'Set my clinic hours',
    tags: ['Appointments'],
    security: authSec,
    request: { body: { content: { 'application/json': { schema: DoctorScheduleInputSchema } } } },
    responses: { 200: { description: 'Saved clinic hours', ...jsonBody(DoctorScheduleResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/medication-schedules',
    summary: 'My medicine reminders',
    tags: ['Medications'],
    security: authSec,
    responses: { 200: { description: 'Reminders', ...jsonBody(MedicationSchedulesResponseSchema) } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/patients/me/medication-schedules',
    summary: 'Add a medicine reminder',
    tags: ['Medications'],
    security: authSec,
    request: { body: { content: { 'application/json': { schema: CreateMedicationScheduleRequestSchema } } } },
    responses: { 201: { description: 'Created', ...jsonBody(MedicationScheduleDtoSchema) } },
  });
  registry.registerPath({
    method: 'patch',
    path: '/v1/patients/me/medication-schedules/{scheduleId}',
    summary: 'Change or pause a reminder',
    tags: ['Medications'],
    security: authSec,
    request: { params: MedicationScheduleIdParamSchema, body: { content: { 'application/json': { schema: PatchMedicationScheduleRequestSchema } } } },
    responses: { 200: { description: 'Updated', ...jsonBody(MedicationScheduleDtoSchema) } },
  });
  registry.registerPath({
    method: 'delete',
    path: '/v1/patients/me/medication-schedules/{scheduleId}',
    summary: 'Delete a reminder and its dose log',
    tags: ['Medications'],
    security: authSec,
    request: { params: MedicationScheduleIdParamSchema },
    responses: { 204: { description: 'Deleted' } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/doses',
    summary: 'Doses due on a day',
    tags: ['Medications'],
    security: authSec,
    request: { query: DosesQuerySchema },
    responses: { 200: { description: 'Doses with their status', ...jsonBody(DosesResponseSchema) } },
  });
  registry.registerPath({
    method: 'put',
    path: '/v1/patients/me/doses',
    summary: 'Mark a dose as taken or skipped',
    tags: ['Medications'],
    security: authSec,
    request: { body: { content: { 'application/json': { schema: RecordDoseRequestSchema } } } },
    responses: { 204: { description: 'Recorded' } },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/patients/me/doses/snooze',
    summary: 'Ask to be reminded of a dose again',
    tags: ['Medications'],
    security: authSec,
    request: { body: { content: { 'application/json': { schema: SnoozeDoseRequestSchema } } } },
    responses: { 200: { description: 'When the reminder comes again', ...jsonBody(SnoozeDoseResponseSchema) } },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/adherence',
    summary: 'Doses planned and taken over the last seven days',
    tags: ['Medications'],
    security: authSec,
    responses: { 200: { description: 'One entry per day', ...jsonBody(AdherenceResponseSchema) } },
  });

  // Local rules and AI helpers. Without the patient's AI consent the answer is built on this server.
  registry.registerPath({
    method: 'get',
    path: '/v1/ai/smart-search',
    summary: 'Turn a plain-language question into a medicine search',
    tags: ['AI'],
    security: authSec,
    request: { query: SmartSearchQuerySchema },
    responses: { 200: { description: 'Search terms and filters' }, 401: PROBLEM_RESPONSE, 403: PROBLEM_RESPONSE, 422: PROBLEM_RESPONSE, 429: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/{patientId}/ai-summary',
    summary: 'Short summary of a patient record for a doctor with access',
    tags: ['AI'],
    security: authSec,
    request: { params: PatientAiSummaryParamSchema, query: AiLocaleQuerySchema },
    responses: { 200: { description: 'Summary, always marked as AI output' }, 401: PROBLEM_RESPONSE, 403: PROBLEM_RESPONSE, 422: PROBLEM_RESPONSE, 429: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/patients/me/prescriptions/{prescriptionId}/explain',
    summary: 'Explain my prescription in simple words',
    tags: ['AI'],
    security: authSec,
    request: { params: PrescriptionExplainParamSchema, query: AiLocaleQuerySchema },
    responses: { 200: { description: 'Explanation' }, 401: PROBLEM_RESPONSE, 403: PROBLEM_RESPONSE, 404: PROBLEM_RESPONSE, 429: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/ai/scribe/soap',
    summary: 'Draft SOAP notes from a consultation transcript',
    tags: ['AI'],
    security: authSec,
    request: { body: jsonBody(SoapScribeRequestSchema) },
    responses: { 200: { description: 'Draft for the doctor to review' }, 401: PROBLEM_RESPONSE, 403: PROBLEM_RESPONSE, 422: PROBLEM_RESPONSE, 429: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/patients/me/chronic-anomalies',
    summary: 'Check home readings (pressure, sugar) against fixed limits',
    tags: ['AI'],
    security: authSec,
    request: { body: jsonBody(ChronicAnomaliesRequestSchema) },
    responses: { 200: { description: 'Alerts' }, 401: PROBLEM_RESPONSE, 403: PROBLEM_RESPONSE, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/ai-metrics',
    summary: 'AI token use and cache efficiency',
    tags: ['Admin'],
    security: authSec,
    responses: { 200: { description: 'Totals per feature' }, 401: PROBLEM_RESPONSE, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/admin/fraud-alerts',
    summary: 'Unusual prescriptions found by fixed rules',
    tags: ['Admin'],
    security: authSec,
    responses: { 200: { description: 'Alerts' }, 401: PROBLEM_RESPONSE, 403: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'post',
    path: '/v1/pharmacy/prescriptions/report-fraud',
    summary: 'Report a suspected forged prescription',
    tags: ['Pharmacy'],
    security: authSec,
    request: { body: jsonBody(ReportForgedRxRequestSchema) },
    responses: { 201: { description: 'Flag created for the administrators' }, 401: PROBLEM_RESPONSE, 403: PROBLEM_RESPONSE, 422: PROBLEM_RESPONSE },
  });
  registry.registerPath({
    method: 'get',
    path: '/v1/prescriptions/{id}',
    summary: 'Read a prescription as its prescriber',
    tags: ['Prescriptions'],
    security: authSec,
    request: { params: IdParamSchema },
    responses: { 200: { description: 'Prescription detail', ...jsonBody(PrescriptionDetailSchema) }, 401: PROBLEM_RESPONSE, 403: PROBLEM_RESPONSE, 404: PROBLEM_RESPONSE },
  });

  registerClinicAndCommerce(registry);

  const generator = new OpenApiGeneratorV31(registry.definitions);
  return generator.generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'SmartHealth API',
      version: '1.0.0',
      description: 'SmartHealth Digital Healthcare Platform API v1',
    },
    servers: [
      { url: 'http://localhost:4000', description: 'Local dev' },
      { url: 'https://api-staging.smarthealth.app', description: 'Staging' },
    ],
  }) as unknown as Record<string, unknown>;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(outDir, { recursive: true });
  const doc = buildOpenApiDocument();
  fs.writeFileSync(outFile, yaml.dump(doc, { noRefs: true, sortKeys: false }), 'utf8');
  process.stdout.write(`Generated ${outFile}\n`);
}
