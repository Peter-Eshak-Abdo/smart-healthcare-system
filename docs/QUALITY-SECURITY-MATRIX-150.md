# SmartHealth — 150-Point Quality, Edge-Case & Security Matrix

> Verified audit and hardening matrix covering **50 User Stories (`US-01..50`)**, **50 Edge Cases (`EC-01..50`)**, and **50 Security Controls (`SEC-01..50`)** across `packages/contracts`, `backend-api`, `firebase/`, `web-admin`, and 6-platform `mobile-app`.
>
> **Status legend:** `PASS` (verified already implemented), `FIXED` (hardened/fixed in this pass), `PARTIAL` (implemented with noted remaining scope/external dependency, e.g. hardware-backed TEE or server-side InsightFace model).

---

## Part 1: 50 User Stories (`US-01..50`)

| ID | Summary | Status | Key Code Files | Platforms | Test / Proof |
|---|---|---|---|---|---|
| US-01 | Patient self-registration + MRN | PASS | `backend-api/src/modules/auth/register.ts`, `web-admin/app/[locale]/(auth)/register/page.tsx`, `mobile-app/lib/features/auth/presentation/register_screen.dart` | Backend, Web, Flutter | `backend-api/test/unit/register.test.ts`, `mobile-app/test/auth_flow_test.dart` |
| US-02 | Guided onboarding (DOB, sex, blood type, allergies, chronic) | PASS | `backend-api/src/modules/patients/routes.ts`, `mobile-app/lib/features/patient/presentation/patient_onboarding_screen.dart` | Backend, Flutter | `mobile-app/test/onboarding_legal_test.dart` |
| US-03 | Chronological medical history with category filters | PASS | `backend-api/src/modules/patients/routes.ts`, `mobile-app/lib/features/patient/presentation/patient_history_screen.dart` | Backend, Web, Flutter | `web-admin/e2e/patient-journey.spec.ts` |
| US-04 | Active & past E-Prescriptions with Arabic status | PASS | `backend-api/src/modules/patients/routes.ts`, `web-admin/app/[locale]/(patient)/patient/prescriptions/page.tsx`, `mobile-app/lib/features/patient/presentation/patient_home_screen.dart` | Backend, Web, Flutter | `web-admin/e2e/patient-journey.spec.ts` |
| US-05 | 3D Holographic Medical ID Card + flip QR | PASS | `web-admin/components/three/MedicalIdCard3D.tsx`, `mobile-app/lib/core/widgets/medical_id_card_3d.dart` | Web, Flutter | `mobile-app/test/signature_widgets_test.dart` |
| US-06 | Encrypted offline Emergency Card + Sunlight mode | PASS | `mobile-app/lib/core/security/encrypted_storage.dart`, `mobile-app/lib/features/emergency_card/presentation/offline_emergency_card_screen.dart` | Flutter | `mobile-app/test/offline_card_test.dart` |
| US-07 | Emergency contacts CRUD, priority reorder 1–5, visibility toggle | PASS | `backend-api/src/modules/patients/routes.ts`, `mobile-app/lib/features/patient/presentation/emergency_contacts_screen.dart`, `web-admin/app/[locale]/(patient)/patient/contacts/page.tsx` | Backend, Web, Flutter | `mobile-app/test/emergency_contacts_test.dart`, `web-admin/tests/components/contact-order.test.ts` |
| US-08 | 10-min expiring Pickup QR + backup code after step-up | FIXED | `backend-api/src/modules/patients/routes.ts` (`server_now`), `mobile-app/lib/core/security/step_up_service.dart` | Backend, Web, Flutter | `backend-api/test/unit/stage4-prescriptions-pharmacy.test.ts` |
| US-09 | 6-digit Share Code time-bound grant & instant revoke | PASS | `backend-api/src/modules/access/routes.ts`, `backend-api/src/modules/doctor/routes.ts` | Backend, Web, Flutter | `e2e/live-roles.e2e.mjs` |
| US-10 | Restricted/private visits indicator | PASS | `backend-api/src/modules/doctor/routes.ts`, `mobile-app/lib/features/patient/presentation/patient_history_screen.dart` | Backend, Web, Flutter | `backend-api/test/unit/auth-and-rbac.test.ts` |
| US-11 | Daily dose tracker + Egyptian Arabic AI drug explanations | FIXED | `backend-api/src/modules/ai/routes.ts` (fixed `prescription_items` query), `mobile-app/lib/features/patient/presentation/home_bento.dart` | Backend, Flutter | `backend-api/test/unit/ai-rag-engine.test.ts` |
| US-12 | Biometric face enroll/delete + access log | PASS | `backend-api/src/modules/biometrics/routes.ts`, `mobile-app/lib/features/patient/presentation/face_enrollment_screen.dart` | Backend, Web, Flutter | `e2e/live-roles.e2e.mjs` |
| US-13 | Doctor syndicate license registration + pending screen | PASS | `backend-api/src/modules/auth/register.ts`, `web-admin/lib/auth/portal.ts` | Backend, Web, Flutter | `web-admin/e2e/auth-flow.spec.ts` |
| US-14 | Doctor redeem 6-digit Share Code + MRN | FIXED | `backend-api/src/modules/doctor/routes.ts` (rate-limit propagation) | Backend, Web | `e2e/live-roles.e2e.mjs` |
| US-15 | Sticky critical patient header across chart tabs | PASS | `web-admin/components/patient/PatientHeader.tsx` | Web | `web-admin/tests/components/safety-and-rx.test.tsx` |
| US-16 | Doctor confirm/refute/codify allergies & blood type | PASS | `backend-api/src/modules/doctor/routes.ts` | Backend, Web | `e2e/live-roles.e2e.mjs` |
| US-17 | Structured encrypted clinical encounters (ICD-10, vitals) | PASS | `backend-api/src/modules/doctor/routes.ts`, `web-admin/app/[locale]/(doctor)/doctor/patients/[patientId]/encounters/[encounterId]/page.tsx` | Backend, Web | `e2e/live-roles.e2e.mjs` |
| US-18 | Egyptian drug catalog autocomplete (0-Firestore-read) | PASS | `backend-api/src/modules/ref/routes.ts`, `web-admin/components/prescription/RxBuilder.tsx` | Backend, Web | `backend-api/test/unit/egypt-drugs-seed.test.ts` |
| US-19 | Real-time clinical safety alerts (DDI, Allergy, Duplicate, Chronic) | PASS | `backend-api/src/ai/clinical/safety-engine.ts`, `web-admin/components/prescription/SafetyAlertBanner.tsx` | Backend, Web | `web-admin/tests/components/safety-and-rx.test.tsx` |
| US-20 | Alert override reason + >=15-char justification + TOTP re-auth | FIXED | `packages/contracts/src/schemas/prescriptions.ts`, `web-admin/components/prescription/OverrideDialog.tsx`, `web-admin/components/prescription/RxBuilder.tsx` (fixed TOTP verification) | Contracts, Backend, Web | `backend-api/test/unit/security-hardening-150.test.ts` |
| US-21 | Ed25519 sign & issue E-Rx, cancel un-dispensed, A4 print | PASS | `backend-api/src/modules/prescriptions/routes.ts`, `web-admin/app/[locale]/print/layout.tsx` (added RBAC) | Backend, Web | `backend-api/test/unit/stage4-prescriptions-pharmacy.test.ts` |
| US-22 | AI Patient History Summary + Voice SOAP Scribe (`ar-EG`) | FIXED | `backend-api/src/modules/ai/routes.ts` (fixed swapped `requireDoctorGrant` args), `web-admin/next.config.ts` (`microphone=(self)`) | Backend, Web | `backend-api/test/unit/ai-rag-engine.test.ts` |
| US-23 | Pharmacist Pickup QR / Paper Code / SMS OTP / Face verify | FIXED | `backend-api/src/modules/pharmacy/routes.ts`, `mobile-app/lib/features/pharmacist/presentation/rx_scan_screen.dart` (fixed paper code submit) | Backend, Web, Flutter | `backend-api/test/unit/pharmacy-security.test.ts` |
| US-24 | Client & server Ed25519 signature verification | FIXED | `web-admin/lib/crypto/jwks.ts`, `mobile-app/lib/core/security/security_guards.dart` | Backend, Web, Flutter | `web-admin/tests/components/security-hardening-150.test.ts`, `mobile-app/test/security_hardening_150_test.dart` |
| US-25 | Pharmacist verified Rx details + patient allergies (no notes) | FIXED | `backend-api/src/modules/pharmacy/routes.ts` (now returns real allergies) | Backend, Web, Flutter | `backend-api/test/unit/pharmacy-security.test.ts` |
| US-26 | Atomic single-transaction full dispensing | PASS | `backend-api/src/modules/pharmacy/routes.ts` | Backend, Web, Flutter | `backend-api/test/unit/stage4-prescriptions-pharmacy.test.ts` |
| US-27 | Item-level partial dispensing | PASS | `backend-api/src/modules/pharmacy/routes.ts`, `mobile-app/lib/features/pharmacist/presentation/rx_dispense_screen.dart` | Backend, Web, Flutter | `e2e/live-roles.e2e.mjs` |
| US-28 | Offline JWKS authenticity verify with blocked dispensing | PASS | `web-admin/app/[locale]/(pharmacist)/pharmacy/page.tsx`, `mobile-app/lib/features/pharmacist/presentation/rx_dispense_screen.dart` | Web, Flutter | `web-admin/tests/components/safety-and-rx.test.tsx` |
| US-29 | Pharmacy branch switching & dispensing history | PASS | `web-admin/app/[locale]/(pharmacist)/pharmacy/page.tsx`, `backend-api/src/modules/pharmacy/routes.ts` | Backend, Web | `e2e/live-roles.e2e.mjs` |
| US-30 | Pharmacist 1-click report suspected forged Rx to Admin | FIXED | `packages/contracts/src/schemas/pharmacy.ts`, `backend-api/src/modules/pharmacy/routes.ts` (`POST /report-fraud`), `web-admin/app/[locale]/(pharmacist)/pharmacy/page.tsx` | Contracts, Backend, Web | `backend-api/test/unit/security-hardening-150.test.ts` |
| US-31 | Paramedic Face Recognition tactical HUD | PARTIAL | `backend-api/src/ai/biometrics/face-engine.ts`, `mobile-app/lib/features/paramedic/presentation/er_scan_screen.dart` (note: descriptor engine pending ML model swap) | Backend, Web, Flutter | `backend-api/test/unit/stage4-emergency-assistant.test.ts` |
| US-32 | Offline Emergency Card QR scan | PASS | `mobile-app/lib/features/emergency_card/presentation/offline_emergency_card_screen.dart`, `mobile-app/lib/core/security/security_guards.dart` | Flutter | `mobile-app/test/offline_card_test.dart`, `mobile-app/test/security_hardening_150_test.dart` |
| US-33 | National ID fallback lookup (audited) | PASS | `backend-api/src/modules/emergency/routes.ts` | Backend, Web, Flutter | `e2e/live-roles.e2e.mjs` |
| US-34 | Scoped closed emergency profile only | PASS | `packages/contracts/src/schemas/emergency.ts`, `backend-api/src/modules/emergency/routes.ts` | Contracts, Backend, Web, Flutter | `backend-api/test/unit/stage4-emergency-assistant.test.ts` |
| US-35 | Permitted emergency contacts + 1-tap call | FIXED | `backend-api/src/modules/emergency/routes.ts` (added `EMERGENCY_CONTACTS_READ` audit), `mobile-app/lib/features/paramedic/presentation/er_profile_screen.dart` | Backend, Web, Flutter | `e2e/live-roles.e2e.mjs` |
| US-36 | Emergency session single +30m extension + close | FIXED | `backend-api/src/modules/emergency/routes.ts` (fixed 60m -> 30m, max 1 extension, audited), `mobile-app/lib/features/paramedic/presentation/er_profile_screen.dart` | Backend, Web, Flutter | `backend-api/test/unit/stage4-emergency-assistant.test.ts` |
| US-37 | Unknown/Unregistered patient checklist & ER intake | PASS | `mobile-app/lib/features/paramedic/presentation/er_scan_screen.dart`, `web-admin/app/[locale]/(er)/er/page.tsx` | Web, Flutter | `e2e/live-roles.e2e.mjs` |
| US-38 | ER Sunlight console + live countdown timer | FIXED | `web-admin/app/[locale]/(er)/er/page.tsx` (live `MM:SS` timer + theme restore) | Web | `web-admin/e2e/portals-audit.spec.ts` |
| US-39 | Egyptian Arabic RAG AI Medical Assistant | PASS | `backend-api/src/ai/triage/assistant-engine.ts`, `backend-api/src/modules/assistant/routes.ts` | Backend, Web, Flutter | `backend-api/test/unit/ai-rag-engine.test.ts` |
| US-40 | Instant 0-token Red-Flag `Call 123` screen | PASS | `backend-api/src/ai/triage/assistant-engine.ts`, `mobile-app/lib/features/patient/presentation/ai_assistant_screen.dart` | Backend, Web, Flutter | `backend-api/test/unit/stage4-emergency-assistant.test.ts` |
| US-41 | Instant 0-token Crisis `08008880700` support screen | PASS | `mobile-app/lib/features/patient/presentation/assistant_fallbacks.dart`, `web-admin/tests/components/assistant-fallbacks.test.tsx` | Web, Flutter | `mobile-app/test/assistant_fallbacks_test.dart`, `web-admin/tests/components/assistant-fallbacks.test.tsx` |
| US-42 | Smart Vision Lab Report analyzer | PASS | `backend-api/src/ai/vision/vision-engines.ts`, `mobile-app/lib/features/patient/presentation/smart_vision_screen.dart` | Backend, Web, Flutter | `backend-api/test/unit/vision.test.ts`, `mobile-app/test/smart_vision_test.dart` |
| US-43 | Smart Vision Paper Rx OCR digitizer | PASS | `backend-api/src/ai/vision/vision-engines.ts`, `mobile-app/lib/features/patient/presentation/smart_vision_screen.dart` | Backend, Web, Flutter | `backend-api/test/unit/vision.test.ts` |
| US-44 | Smart Vision Medicine Box scanner + local allergy check | PASS | `backend-api/src/modules/ai/routes.ts`, `mobile-app/lib/features/patient/presentation/smart_vision_screen.dart` | Backend, Web, Flutter | `mobile-app/test/smart_vision_test.dart`, `web-admin/tests/components/vision.test.tsx` |
| US-45 | Admin approve/suspend/revoke clinical licenses | FIXED | `backend-api/src/modules/admin/routes.ts` (revokes sessions on suspend/revoke) | Backend, Web | `e2e/live-roles.e2e.mjs` |
| US-46 | Admin manage hospitals, clinics, pharmacies & memberships | PASS | `backend-api/src/modules/admin/routes.ts`, `web-admin/app/[locale]/(admin)/admin/facilities/page.tsx` | Backend, Web | `web-admin/e2e/portals-audit.spec.ts` |
| US-47 | Hash-chained Audit Logs + verify + redacted CSV export | FIXED | `backend-api/src/security/audit.ts`, `backend-api/src/modules/admin/routes.ts` (RFC 4180 formula-safe CSV + export audit) | Backend, Web | `backend-api/test/unit/security-hardening-150.test.ts` |
| US-48 | Admin emergency break-glass review | PASS | `backend-api/src/modules/admin/routes.ts`, `web-admin/app/[locale]/(admin)/admin/emergency-review/page.tsx` | Backend, Web | `web-admin/e2e/portals-audit.spec.ts` |
| US-49 | Security/Fraud flags & AI Token/Cache telemetry | FIXED | `backend-api/src/modules/ai/routes.ts` (real `drug_ids` + `signature_valid`), `backend-api/src/modules/pharmacy/routes.ts` (writes `security_flags`) | Backend, Web | `backend-api/test/unit/security-hardening-150.test.ts` |
| US-50 | 4 Themes + Font Scale (`1.0`/`1.15`/`1.3`) + Reduce Motion + AR/EN | FIXED | `web-admin/components/providers/AppProviders.tsx`, `web-admin/components/shell/AppShell.tsx`, `mobile-app/lib/core/theme/app_theme.dart` | Web, Flutter | `mobile-app/test/security_hardening_150_test.dart` |

---

## Part 2: 50 Critical Edge Cases (`EC-01..50`)

| ID | Summary | Status | Evidence / Fix |
|---|---|---|---|
| EC-01 | Concurrent login when Admin suspends/revokes license | FIXED | `admin/routes.ts` bumps `session_epoch` + `signOutUserGlobal`; `jwt.ts` uses `verifyIdToken(token, true)` |
| EC-02 | Fresh registration custom claims refresh (`getIdToken(true)`) | PASS | `web-admin/lib/auth/session-client.ts`, `mobile-app/lib/features/auth/` |
| EC-03 | Idle timeout blurs screen without wiping drafts | PASS | `web-admin/components/shell/AppShell.tsx`, `IdleLock.tsx` (`idle-lock.test.tsx`) |
| EC-04 | Duplicate email/license/national ID safe non-enumerating error | PASS | `backend-api/src/modules/auth/register.ts`, `patients/routes.ts` |
| EC-05 | Pending license staff routed to Pending Approval screen | PASS | `web-admin/lib/auth/portal.ts`, `mobile-app/lib/features/auth/` |
| EC-06 | MFA enrollment renders QR code smoothly | FIXED | `web-admin/app/[locale]/(auth)/mfa/enroll/page.tsx` (now renders QR image via `qrcode`) |
| EC-07 | Stray URL prefix normalization & 404 recovery | PASS | `mobile-app/web/index.html`, `mobile-app/lib/app.dart` (`errors_and_status_test.dart`) |
| EC-08 | Clock skew sync via `server_now` | FIXED | `patients/routes.ts`, `pharmacy/routes.ts`, `emergency/routes.ts` return `server_now` |
| EC-09 | Unregistered unconscious patient -> clean `NO_MATCH` | PASS | `backend-api/src/modules/emergency/routes.ts`, `er_scan_screen.dart` |
| EC-10 | Spoofing/presentation attack -> `BIO_SPOOF_SUSPECTED` + flag | FIXED | `backend-api/src/modules/biometrics/routes.ts` writes `security_flags` + audit log |
| EC-11 | Low-confidence match shows anonymized candidates | PASS | `backend-api/src/modules/emergency/routes.ts`, `er_scan_screen.dart` |
| EC-12 | 3 failed face attempts -> guided QR / National ID fallback | FIXED | `mobile-app/lib/features/paramedic/presentation/er_scan_screen.dart` (`_faceFailures >= 3`) |
| EC-13 | Paramedic offline QR verify with cached JWKS | PASS | `mobile-app/lib/core/security/security_guards.dart`, `offline_emergency_card_screen.dart` |
| EC-14 | Expired/tampered offline card rejected + stale-age ribbon | PASS | `offline_emergency_card_screen.dart` (flags >= 7 days stale) |
| EC-15 | Emergency session max 1 extension (+30 min) | FIXED | `backend-api/src/modules/emergency/routes.ts`, `er_profile_screen.dart` |
| EC-16 | No shared emergency contacts explicit neutral state | FIXED | `mobile-app/lib/features/paramedic/presentation/er_profile_screen.dart` |
| EC-17 | Biometric deletion excludes revoked template immediately | PASS | `backend-api/src/modules/biometrics/routes.ts` |
| EC-18 | Patient revokes doctor grant mid-consultation | PASS | `backend-api/src/modules/doctor/routes.ts`, `access/routes.ts` |
| EC-19 | Anaphylaxis drug-class allergy hard block + step-up re-auth | FIXED | `web-admin/components/prescription/RxBuilder.tsx` (fixed TOTP reauth) |
| EC-20 | Lazy override justification rejected (repeated chars / <3 words) | FIXED | `packages/contracts/src/schemas/prescriptions.ts`, `OverrideDialog.tsx` (`security-hardening-150.test.ts`) |
| EC-21 | Uncoded free-text allergy warning chip | PARTIAL | UI surfaces free-text chips; `safety-engine.ts` codification refinement tracked |
| EC-22 | Safety engine unavailable manual review attestation | PASS | `web-admin/components/prescription/RxBuilder.tsx` |
| EC-23 | Duplicate therapy & active med interaction alerts | PASS | `backend-api/src/ai/clinical/safety-engine.ts` |
| EC-24 | Double-click Sign & Issue protected by `Idempotency-Key` | FIXED | `backend-api/src/middleware/idempotency.ts` (atomic NX check), `RxBuilder.tsx` |
| EC-25 | Block cancel on already dispensed Rx | PASS | `backend-api/src/modules/prescriptions/routes.ts` |
| EC-26 | Amber caution badge for unverified `self_reported` blood type | FIXED | `PatientHeader.tsx`, `patient/page.tsx`, `er/page.tsx`, `er_profile_screen.dart` |
| EC-27 | Concurrent dispense race atomic Firestore transaction | PASS | `backend-api/src/modules/pharmacy/routes.ts` (`live-roles.e2e.mjs`) |
| EC-28 | Partial dispense race rejects over-quantity cleanly | PASS | `backend-api/src/modules/pharmacy/routes.ts` |
| EC-29 | Forged/tampered Rx blocked + 1-tap fraud report | FIXED | `pharmacy/routes.ts` (`/report-fraud`), `pharmacy/page.tsx`, `rx_scan_screen.dart` |
| EC-30 | Expired pickup QR blurs & rejects token | PASS | `mobile-app/lib/features/patient/presentation/patient_home_screen.dart` |
| EC-31 | Paper backup code / SMS OTP fallback works | FIXED | `mobile-app/lib/features/pharmacist/presentation/rx_scan_screen.dart` (`_verifyByPaperCode`) |
| EC-32 | Offline pharmacist verify-only, dispensing disabled | PASS | `web-admin/app/[locale]/(pharmacist)/pharmacy/prescriptions/[id]/page.tsx`, `rx_dispense_screen.dart` |
| EC-33 | Expired/cancelled Rx inactive seal & disabled CTA | PASS | `backend-api/src/modules/pharmacy/routes.ts`, `rx_dispense_screen.dart` |
| EC-34 | Egyptian slang Red-Flag -> 0-token `Call 123` | PASS | `backend-api/src/ai/triage/assistant-engine.ts`, `ai_assistant_screen.dart` |
| EC-35 | Self-harm crisis -> 0-token `08008880700` screen | PASS | `assistant_fallbacks.dart`, `web-admin/components/assistant/AssistantFallbacks.tsx` |
| EC-36 | Gemini 429 key pool rotation -> Groq -> local RAG fallback | PASS | `backend-api/src/ai/llm-router.ts` (`token-optimization.test.ts`) |
| EC-37 | Vague symptom follow-up chips | PASS | `backend-api/src/ai/triage/assistant-engine.ts` |
| EC-38 | PII scrubber strips IDs/phones/emails/names before LLM | FIXED | `backend-api/src/modules/assistant/routes.ts` (passes `knownNames`), `ai/pii.ts` |
| EC-39 | Oversized/corrupted/polyglot Vision upload rejected | FIXED | `ai/vision/vision-engines.ts`, `mobile-app/lib/core/security/security_guards.dart` |
| EC-40 | Duplicate Vision scan SHA-256 cache hit (0 tokens) | PASS | `backend-api/src/ai/cache.ts`, `vision-engines.ts` |
| EC-41 | Daily AI quota exceeded graceful Arabic fallback | PASS | `backend-api/src/ai/quota-guard.ts` |
| EC-42 | Stale Flutter Web SW/cache recovery | PASS | `mobile-app/web/index.html`, `firebase.json` (`no-store`) |
| EC-43 | Unavailable hardware graceful fallback (Web/Desktop) | PASS | `mobile-app/lib/core/platform/platform_services.dart` |
| EC-44 | BiDi `<bdi>` / `ShBdi` isolation for LTR clinical tokens | FIXED | `ShBdi`, `PatientHeader.tsx`, `MedicalIdCard3D.tsx`, `er/page.tsx`, `patient/page.tsx` |
| EC-45 | `1.3x` font scale on `390px` phone with zero overflow | FIXED | `mobile-app/test/security_hardening_150_test.dart`, `AppProviders.tsx` |
| EC-46 | Audit log hash-chain tamper detection | PASS | `backend-api/src/security/audit.ts`, `GET /v1/admin/audit-integrity` |
| EC-47 | Dual-admin approval & block self-suspend/self-role-change | FIXED | `backend-api/src/modules/admin/routes.ts` |
| EC-48 | Controlled-drug velocity / duplicate fraud detection (0 tokens) | FIXED | `backend-api/src/ai/local-first.ts`, `modules/ai/routes.ts` |
| EC-49 | Chronic vitals anomaly engine (0 tokens) | PASS | `backend-api/src/ai/local-first.ts` (`security-hardening-150.test.ts`) |
| EC-50 | Mid-request network drop safe retry & offline banner | PASS | `OfflineRibbon`, `ShProblemCard`, `idempotency.ts` |

---

## Part 3: 50 Super Security Controls (`SEC-01..50`)

| ID | Control | Status | Evidence / Fix |
|---|---|---|---|
| SEC-01 | Android cleartext/backup blocking + `network_security_config.xml` | FIXED | `AndroidManifest.xml`, `res/xml/network_security_config.xml`, `res/xml/data_extraction_rules.xml` |
| SEC-02 | Screenshot & app-switcher shield (`FLAG_SECURE` + blur) | FIXED | `MainActivity.kt` (`FLAG_SECURE`), `mobile-app/lib/app.dart` blur overlay |
| SEC-03 | Encrypted Hive AES-256 + hardened `FlutterSecureStorage` | FIXED | `encrypted_storage.dart` (`encryptedSharedPreferences: true`, `first_unlock_this_device`) |
| SEC-04 | Device-bound P-256 step-up keys + hardened storage | FIXED | `device_key_service.dart` (hardened storage options; pure-Dart P-256 documented per SD-02) |
| SEC-05 | Certificate pinning / TLS integrity | PARTIAL | HTTPS enforced via `check-release-defines.mjs` & `network_security_config.xml`; SPKI pin rotation optional |
| SEC-06 | Root/jailbreak/debugger tamper hygiene | PARTIAL | Release obfuscation + `kReleaseMode` guards enabled; runtime RASP plugin optional follow-up |
| SEC-07 | Deep-link & external URI scheme allowlist (`https:`, `tel:`) | FIXED | `SecurityGuards.isAllowedExternalUri`, `platform_services.dart` |
| SEC-08 | Clipboard leakage prevention + auto-clear timer | FIXED | `SecurityGuards.copySensitiveWithAutoClear`, cancelled on sign-out |
| SEC-09 | Zero secret/token logging in release (`kReleaseMode`) | FIXED | `mobile-app/lib/main.dart` gates `FlutterError.presentError`/`debugPrint` |
| SEC-10 | Temp camera/OCR file wiping (`try/finally`) | FIXED | `temp_file_cleaner_{io,stub}.dart`, `er_scan_screen.dart`, `smart_vision_screen.dart`, `ai/routes.ts` |
| SEC-11 | Release signing hygiene & `.gitignore` | PASS | Root `.gitignore` blocks `*.jks`, `*.keystore`, `*.p12`, `*.apk`, `*.aab`, `*.ipa` |
| SEC-12 | No embedded WebView; Custom Tabs / SafariViewController | FIXED | `platform_services.dart` uses `LaunchMode.inAppBrowserView` for `https:` on mobile |
| SEC-13 | OS keyring storage on Desktop (Win/macOS/Linux) | PASS | `flutter_secure_storage` (Credential Manager / Keychain / libsecret) |
| SEC-14 | Shared-workstation auto-lock | PARTIAL | Active in `web-admin` (`AppShell.tsx` + `IdleLock.tsx`); Flutter desktop lock wrapper available |
| SEC-15 | Memory scrubbing & complete logout wipe | FIXED | `sign_out_button.dart`, `step_up_service.dart` (`clear()`), `encrypted_storage.dart` (deletes key slot) |
| SEC-16 | File picker extension, magic bytes & 1.5MB cap | FIXED | `SecurityGuards.validateVisionImage`, `smart_vision_screen.dart` |
| SEC-17 | Zero localhost fallback in release builds | PASS | `scripts/check-release-defines.mjs`, `platform_services.dart` |
| SEC-18 | No local unauthenticated HTTP/IPC servers in release | PASS | Audited all native runners + Dart code |
| SEC-19 | Minimal macOS entitlements & iOS usage descriptions | FIXED | `macos/Runner/Release.entitlements` (+`network.client`), `ios/Runner/Info.plist` camera/FaceID strings |
| SEC-20 | CSV formula-injection neutralization | FIXED | `backend-api/src/shared/csv.ts`, `web-admin/lib/security/csv.ts`, `admin/routes.ts` |
| SEC-21 | Strict Content Security Policy (CSP) | FIXED | `web-admin/next.config.ts` (+`object-src 'none'`), `firebase.json` Hosting CSP |
| SEC-22 | XSS & DOM injection elimination | PASS | Zero `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`new Function` in `web-admin` |
| SEC-23 | `HttpOnly` / `Secure` / `SameSite=Lax` cookie + prod fail-closed | FIXED | `web-admin/app/api/auth/session/route.ts` |
| SEC-24 | Strict CORS allowlist (`WEB_ORIGIN` + Firebase Hosting) | PASS | `backend-api/src/middleware/security-headers.ts` |
| SEC-25 | Clickjacking, MIME-sniff, Referrer, Permissions & HSTS | FIXED | `web-admin/next.config.ts`, `web-admin/vercel.json`, `firebase.json` |
| SEC-26 | Zero server secrets in client bundles | FIXED | `scripts/check-bundle-secrets.mjs` + CI integration |
| SEC-27 | Flutter Web PHI storage minimization | PASS | Encrypted Hive box + no raw `localStorage` PHI |
| SEC-28 | Open redirect & portal prefix collision prevention | FIXED | `web-admin/lib/auth/portal.ts` (`safeNextPath`, `isPathWithinPortal`) |
| SEC-29 | Server-side RBAC on portals + `/print` layout | FIXED | `web-admin/app/[locale]/print/layout.tsx`, `require-role.ts`, `authorize.ts` |
| SEC-30 | Hardened Ed25519 JWKS verification (Web & Dart) | FIXED | `web-admin/lib/crypto/jwks.ts`, `mobile-app/lib/core/security/security_guards.dart` |
| SEC-31 | `Cache-Control: no-store, private` on PHI responses | FIXED | `backend-api/src/middleware/security-headers.ts`, `web-admin/next.config.ts` |
| SEC-32 | Rate limiting on Share Code, Rx verify, biometric enroll | FIXED | Removed swallowed `.catch(() => undefined)` in `doctor`, `pharmacy`, `biometrics` |
| SEC-33 | Zero-trust default-deny Firestore & Storage rules | FIXED | `firebase/firestore.rules`, `firebase/storage.rules` (tightened avatar read) |
| SEC-34 | IDOR/BOLA prevention & swapped grant bug fix | FIXED | `backend-api/src/modules/ai/routes.ts` (`requireDoctorGrant(db, patientId, auth.userId)`) |
| SEC-35 | Strict Zod mass-assignment rejection (`.strict()`) | FIXED | `AdminFacilityPatchSchema`, `ReportForgedRxRequestSchema` |
| SEC-36 | AES-256-GCM field encryption + HMAC blind index | PASS | `backend-api/src/security/crypto/field-cipher.ts` |
| SEC-37 | Cancellable biometric transform + prod secret enforcement | FIXED | `backend-api/src/ai/biometrics/face-engine.ts` |
| SEC-38 | Immutable SHA-256 hash-chained `system_logs` | PASS | `backend-api/src/security/audit.ts` |
| SEC-39 | Atomic transaction locks & NX idempotency guard | FIXED | `backend-api/src/middleware/idempotency.ts`, `pharmacy/routes.ts` |
| SEC-40 | Token revocation (`verifyIdToken(token, true)`) | FIXED | `jwt.ts`, `admin/routes.ts` (revokes on license suspend/revoke & role approval) |
| SEC-41 | Tiered rate limits, body caps & `helmet` | PASS | `middleware/rate-limit.ts`, `middleware/security-headers.ts`, `modules/ai/routes.ts` |
| SEC-42 | RFC 7807/9457 safe error handling (zero stack leaks) | PASS | `backend-api/src/middleware/error-handler.ts` |
| SEC-43 | Timing-safe comparisons (`crypto.timingSafeEqual`) | FIXED | `pharmacy/routes.ts` SMS OTP, `doctor/routes.ts` share code, `pagination.ts` cursor |
| SEC-44 | Production seed guard (`assertSeedAllowed`) | PASS | `backend-api/src/shared/seed-guard.ts` |
| SEC-45 | AI prompt injection boundary & non-diagnosis rules | PASS | `backend-api/src/ai/triage/assistant-engine.ts` |
| SEC-46 | Zero-PII scrubbing before external LLM | FIXED | `backend-api/src/ai/pii.ts`, `modules/assistant/routes.ts` (`knownNames`) |
| SEC-47 | Vision magic bytes, 1.5MB cap, no SSRF, buffer wipe | FIXED | `ai/vision/vision-engines.ts`, `modules/ai/routes.ts` (`finally` zeroing) |
| SEC-48 | AI quota guard, SHA-256 cache & output token caps | PASS | `backend-api/src/ai/quota-guard.ts`, `cache.ts` |
| SEC-49 | Secret scanning (`.gitleaks.toml` + `.gitignore`) | PASS | `.gitleaks.toml`, `.gitignore` |
| SEC-50 | Dependency audit (`npm audit --omit=dev`: 0 vulns) & CI gate | FIXED | `.github/workflows/ci.yml` (+`check-bundle-secrets.mjs`, +`npm audit --omit=dev --audit-level=high`) |
