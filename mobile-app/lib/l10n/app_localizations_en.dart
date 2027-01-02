// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appName => 'SmartHealth';

  @override
  String get appTagline => 'One identity. One record. Fully secure.';

  @override
  String get navCommonLanguage => 'العربية';

  @override
  String get navCommonBack => 'Back';

  @override
  String get navCommonRetry => 'Try again';

  @override
  String get navCommonCancel => 'Cancel';

  @override
  String get navCommonSave => 'Save';

  @override
  String get navCommonLogout => 'Sign out';

  @override
  String get navCommonTheme => 'Toggle light/dark theme';

  @override
  String get authLoginTitle => 'Welcome to SmartHealth';

  @override
  String get authPhoneOrEmail => 'Email or mobile number';

  @override
  String get authPassword => 'Password';

  @override
  String get authSignInBtn => 'Sign in';

  @override
  String get authOfflineCardBtn => 'Open Offline Emergency Card';

  @override
  String get authSecureBadge => 'Secure sign-in';

  @override
  String get authShowcaseKicker => 'Unified Medical ID';

  @override
  String get authShowcaseTitle => 'One sign-in for all your health services';

  @override
  String get authShowcaseBody =>
      'Digitally verified prescriptions, instant drug-interaction alerts, and secure emergency access in seconds.';

  @override
  String get authTrustEncrypted => 'Full medical-grade encryption';

  @override
  String get authTrustSigned => 'Digitally signed prescriptions';

  @override
  String get authTrustAudit => 'Tamper-proof audit trail';

  @override
  String get modePatient => 'Patient';

  @override
  String get modeParamedic => 'Paramedic ER';

  @override
  String get modePharmacist => 'Pharmacist';

  @override
  String get tabHome => 'Home';

  @override
  String get tabHistory => 'History';

  @override
  String get tabAssistant => 'AI Care';

  @override
  String get tabProfile => 'Profile';

  @override
  String get patientGenerateCode => 'Generate Doctor Share Code';

  @override
  String get patientCodeValidity =>
      'Valid for 15 minutes with clinical chart access.';

  @override
  String get patientRevokeGrant => 'Revoke';

  @override
  String get patientFaceBanner =>
      'Enroll face recognition for emergency paramedic lookup';

  @override
  String get patientFaceEnrolCta => 'Enroll Face ID';

  @override
  String get patientFaceHint =>
      'Hold the phone at eye level, in good light, with no mask or sunglasses';

  @override
  String get patientActiveRx => 'Active Prescriptions';

  @override
  String get patientShowQr => 'Show Pickup QR';

  @override
  String get patientEmergencyContacts => 'Emergency Contacts';

  @override
  String get patientLargeFont => 'Large Accessible Font';

  @override
  String get patientHistoryAll => 'All';

  @override
  String get patientHistoryVisits => 'Visits';

  @override
  String get patientHistoryDiagnoses => 'Diagnoses';

  @override
  String get patientHistoryMeds => 'Medications';

  @override
  String get patientRestrictedToggle => 'Hide from doctors (Restricted)';

  @override
  String get assistantTitle => 'AI Medical Guidance';

  @override
  String get assistantDisclaimer =>
      'Initial guidance only, not a medical diagnosis. See a doctor if symptoms worsen.';

  @override
  String get assistantPlaceholder => 'Describe what you feel today...';

  @override
  String get assistantSend => 'Send';

  @override
  String get assistantRecommendedSpecialty => 'Recommended Specialty';

  @override
  String get emergencyTakeoverTitle =>
      'Emergency Alert — Call Ambulance 123 Now';

  @override
  String get emergencyCall123 => 'Call 123 Immediately';

  @override
  String get emergencyOfflineCardTitle => 'Medical Emergency ID Card';

  @override
  String get emergencyOfflineNotice =>
      'Offline — displaying encrypted locally cached emergency data';

  @override
  String get erModeFace => 'Face AI Scan';

  @override
  String get erModeQr => 'Emergency QR';

  @override
  String get erModeId => 'National ID';

  @override
  String get erScanButton => 'Capture & Identify';

  @override
  String get erCloseSession => 'Close ER Session';

  @override
  String get erExtendSession => 'Extend Session';

  @override
  String get erCallContact => 'Call Contact';

  @override
  String get erUnregisteredTitle => 'Unregistered Patient — ER Intake Protocol';

  @override
  String get erUnregisteredBody =>
      'No matching SmartHealth profile. Proceed with emergency ID fallback or direct stabilization.';

  @override
  String get rxVerifyScan => 'Scan SH1. Pickup QR';

  @override
  String get rxManualTitle => 'Manual Rx Verification';

  @override
  String get rxTamperBlock => 'Signature Invalid — Do NOT Dispense';

  @override
  String get rxAlreadyDispensed => 'Prescription already fully dispensed';

  @override
  String get rxOfflineWarn => 'Offline: dispensing requires a live connection.';

  @override
  String get rxDispenseBtn => 'Confirm Dispense';

  @override
  String get authDownloadAndroidApk => 'Download Android App (APK)';

  @override
  String get platformCameraUnavailable =>
      'Camera preview is unavailable on this device. Use National ID or run on mobile/web.';

  @override
  String get platformScannerUnavailable =>
      'Live QR camera scanner is unavailable on this platform. Enter the SH1. token manually below.';

  @override
  String get authForgotPassword => 'Forgot your password?';

  @override
  String get authResetTitle => 'Reset your password';

  @override
  String get authResetBody =>
      'Enter your email address and we will send you a link to choose a new password.';

  @override
  String get authResetSend => 'Send the link';

  @override
  String get authResetSent =>
      'If this address has an account, a link will arrive within a few minutes. Check your spam folder too.';

  @override
  String get authResetAgain => 'Send again';

  @override
  String get authBackToLogin => 'Back to sign in';

  @override
  String get authNoAccount => 'Don\'t have an account?';

  @override
  String get authCreateAccount => 'Create a new account';

  @override
  String get authHaveAccount => 'Have an account? Sign in';

  @override
  String get authEmail => 'Email';

  @override
  String get authRegisterTitle => 'Create a new account';

  @override
  String get authStepCredentials => 'Sign-in details';

  @override
  String get authStepPersonal => 'Personal details';

  @override
  String get authAccountType => 'Account type';

  @override
  String get authRoleDoctor => 'Doctor';

  @override
  String get authFullName => 'Full name';

  @override
  String get authPhone => 'Mobile number';

  @override
  String get authConfirmPassword => 'Confirm password';

  @override
  String get authNationalId => 'National ID (14 digits)';

  @override
  String get authNationalIdOptional => 'National ID (optional)';

  @override
  String get authDateOfBirth => 'Date of birth';

  @override
  String get authSex => 'Sex';

  @override
  String get authMale => 'Male';

  @override
  String get authFemale => 'Female';

  @override
  String get authBloodType => 'Blood type';

  @override
  String get authBloodUnknown => 'Don\'t know';

  @override
  String get authLicenseNumber => 'Professional licence number';

  @override
  String get authSpecialty => 'Specialty (optional)';

  @override
  String get authAcceptTerms =>
      'I accept the terms of service and privacy policy';

  @override
  String get authNext => 'Next';

  @override
  String get authBack => 'Back';

  @override
  String get authSubmitRegister => 'Create account';

  @override
  String get authErrRequired => 'This field is required';

  @override
  String get authErrEmail => 'Enter a valid email';

  @override
  String get authErrPhone => 'Enter a valid mobile number, e.g. 01001234567';

  @override
  String get authErrPasswordShort => 'Password must be at least 8 characters';

  @override
  String get authErrPasswordMismatch => 'Passwords do not match';

  @override
  String get authErrNationalId => 'National ID must be 14 digits';

  @override
  String get authErrLicense => 'Licence number is required for clinical staff';

  @override
  String get authErrTerms => 'You must accept the terms first';

  @override
  String get authPendingTitle => 'Your account is under review';

  @override
  String get authPendingBody =>
      'We received your licence details. You can sign in as soon as an administrator verifies your licence.';

  @override
  String get authCheckAgain => 'Check again';

  @override
  String get authWebOnlyTitle => 'Use the web portal';

  @override
  String get authWebOnlyBody =>
      'Doctor and admin accounts work from the web portal. Open it in a browser and sign in with the same details.';

  @override
  String get errInvalidCredentials => 'Wrong email or password.';

  @override
  String get errTooManyAttempts =>
      'Too many attempts. Please wait and try again.';

  @override
  String get errOffline =>
      'No internet connection or the server is unreachable.';

  @override
  String get errFirebaseNotConfigured =>
      'Firebase is not configured in this build (dart-define).';

  @override
  String get errEmailTaken =>
      'This email is already registered. Try signing in.';

  @override
  String get errPhoneTaken => 'This mobile number is already registered.';

  @override
  String get errNationalIdTaken =>
      'This National ID belongs to another account.';

  @override
  String get errNationalIdInvalid =>
      'National ID is invalid or does not match the date of birth.';

  @override
  String get errValidation =>
      'Some fields are missing or invalid. Please review them.';

  @override
  String get errProfileMissing =>
      'This account is not registered yet. Please create an account first.';

  @override
  String get errSuspended =>
      'This account is suspended. Contact the administrator.';

  @override
  String get errSessionEnded => 'Your session ended. Please sign in again.';

  @override
  String get errGeneric => 'Something went wrong. Please try again.';

  @override
  String get onboardingTitle => 'Complete your profile';

  @override
  String get onboardingSubmit => 'Save and continue';

  @override
  String get authDobFormatHint => 'e.g. 1999-01-31';

  @override
  String get erSelectCandidate => 'Select';

  @override
  String get contactNameHint => 'Contact name';

  @override
  String get rxScanHint => 'SH1 token or RX-...';

  @override
  String get rxPaperCodeHint => 'Paper code (optional)';

  @override
  String get rxCounsellingGiven => 'Patient counselling provided';

  @override
  String get errWhatNow => 'What can you do?';

  @override
  String get errSupportDetails => 'Details for support';

  @override
  String get errReference => 'Reference:';

  @override
  String get errCopy => 'Copy';

  @override
  String get errCopied => 'Copied';

  @override
  String get errActionRetry => 'Try again';

  @override
  String get errActionLogin => 'Sign in';

  @override
  String get errActionRegister => 'Create account';

  @override
  String get errActionHome => 'Home page';

  @override
  String get errActionWait => 'Wait a minute';

  @override
  String get errFieldRequired => 'required';

  @override
  String get errFieldTooShort => 'too short';

  @override
  String get errFieldTooLong => 'too long';

  @override
  String get errFieldInvalidFormat => 'not in the right format';

  @override
  String get errFieldMustAccept => 'must be accepted';

  @override
  String get errFieldInvalid => 'not valid, please check it';

  @override
  String get errDatabaseQuota => 'The system has reached its daily limit';

  @override
  String get errEncryptionNotConfigured => 'Sign-up is temporarily unavailable';

  @override
  String get errOfflineTitle => 'You are offline right now';

  @override
  String get errDobMismatch => 'Date of birth does not match the National ID.';

  @override
  String get errServerTitle => 'Server error. Please try again shortly.';

  @override
  String get errUnreachableTitle =>
      'Cannot reach the server. Make sure the backend is running.';

  @override
  String get errForbiddenTitle => 'You are not allowed to do this.';

  @override
  String get errNotFoundTitle => 'The requested data was not found.';

  @override
  String get errConflictTitle => 'This data is already registered.';

  @override
  String get errLicenseTitle =>
      'Your licence is not verified yet or is suspended.';

  @override
  String get helpNetwork =>
      'Check your internet connection (Wi-Fi or mobile data), then press “Try again”. What you typed is still here.';

  @override
  String get helpAuth =>
      'Sign in again with the same email and password to continue.';

  @override
  String get helpForbidden =>
      'If you think this is a mistake, contact your facility’s system administrator.';

  @override
  String get helpValidation =>
      'Fix the fields listed below, then submit again.';

  @override
  String get helpConflict =>
      'This was already saved or changed by someone else. Refresh and try again.';

  @override
  String get helpNotFound =>
      'The link may be outdated or the data was removed. Go back to the home page.';

  @override
  String get helpRateLimit =>
      'Wait a minute, then try again — this protects your account.';

  @override
  String get helpMaintenance =>
      'We know about it and are fixing it. Try again shortly; your data is safe.';

  @override
  String get helpServer =>
      'This is on our side, not yours. Try again shortly; if it keeps happening, send the reference to support.';

  @override
  String get helpGeneric =>
      'Try again shortly. If it keeps happening, send the reference number to support.';

  @override
  String get helpOffline =>
      'As soon as you are back online you can continue — what you typed is still here.';

  @override
  String get helpApiUnreachable =>
      'We can’t reach the server right now. Check your connection and retry — a sleeping server can take a minute to wake up.';

  @override
  String get helpInvalidCredentials =>
      'Check the email, and make sure your keyboard is in English and Caps Lock is off for the password. No account yet? Create one.';

  @override
  String get helpTooManyAttempts => 'Wait a couple of minutes, then try again.';

  @override
  String get helpEmailTaken =>
      'You already have an account with this email — sign in instead of creating a new one.';

  @override
  String get helpPhoneTaken =>
      'This mobile number belongs to another account. Sign in with it or use a different number.';

  @override
  String get helpNationalIdTaken =>
      'This National ID is linked to an existing account. Sign in with it; if it isn’t yours, contact support.';

  @override
  String get helpDobMismatch =>
      'Your National ID encodes your birth date. Make sure the date you picked matches your ID card.';

  @override
  String get helpNationalIdInvalid =>
      'Enter all 14 digits exactly as on your ID card, without spaces or dashes.';

  @override
  String get helpInvalidPhone =>
      'Enter an Egyptian mobile number like 01001234567.';

  @override
  String get helpWeakPassword =>
      'Use 8+ characters; mixing letters, numbers and symbols is best.';

  @override
  String get helpDatabaseQuota =>
      'The free database plan has a daily limit and it was passed. Your data is safe and nothing was deleted. The limit starts anew every day at 10:00 in the morning, Cairo time.';

  @override
  String get helpEncryption =>
      'A server setting is missing on our side — it has nothing to do with your data. Nothing was saved, so you can retry shortly with the same details.';

  @override
  String get helpProfileMissing =>
      'This email isn’t linked to a SmartHealth account. Create one in under a minute.';

  @override
  String get helpFirebaseNotConfigured =>
      'The app is missing its sign-in settings. Please tell support.';

  @override
  String get helpSuspended =>
      'Contact the system administrators to review your account.';

  @override
  String get helpLicense =>
      'An administrator must verify your licence first — you can sign in as soon as it is verified.';

  @override
  String get helpSessionEnded =>
      'Your session ended to keep your data safe. Sign in again to continue.';

  @override
  String get statusHelp =>
      'Need help? Contact your facility’s system administrator.';

  @override
  String get statusEmergency =>
      'In an emergency, call an ambulance on 123 now.';

  @override
  String get statusTipsTitle => 'Try one of these:';

  @override
  String get notFoundTitle => 'This page doesn’t exist';

  @override
  String get notFoundBody => 'The link may be mistyped, or the page has moved.';

  @override
  String get notFoundHome => 'Home page';

  @override
  String get notFoundLogin => 'Sign in';

  @override
  String get offlineTitle => 'You’re offline';

  @override
  String get offlineBody =>
      'We can’t reach SmartHealth right now. As soon as you’re back online we’ll continue where you left off.';

  @override
  String get offlineRetry => 'Try again';

  @override
  String get offlineChecking => 'Trying to connect…';

  @override
  String get offlineBackOnline => 'You’re back online! Continuing…';

  @override
  String get errorPageTitle => 'Something went wrong';

  @override
  String get errorPageBody =>
      'This is on our side, not yours — your data is safe.';

  @override
  String get legalBack => 'Back to sign-up';

  @override
  String get legalUpdated => 'Last updated: 29 December 2026';

  @override
  String get legalDraftNote =>
      'Draft prepared for a graduation project. Have it reviewed by a legal adviser before any commercial launch.';

  @override
  String get legalReadTerms => 'Terms of Use';

  @override
  String get legalReadPrivacy => 'Privacy Policy';

  @override
  String get legalAcceptPrefix => 'I have read and accept the';

  @override
  String get legalAnd => 'and';

  @override
  String get legalTermsTitle => 'Terms of Use';

  @override
  String get legalTermsIntro =>
      'These terms govern your use of the SmartHealth platform (app and website). By using it you agree to them.';

  @override
  String get legalPrivacyTitle => 'Privacy Policy';

  @override
  String get legalPrivacyIntro =>
      'The privacy of your medical data matters most to us. Here is, in plain words, what we collect, why, and who can see it.';

  @override
  String get notFoundTip1 => 'Check the link in the address bar';

  @override
  String get notFoundTip2 => 'Go to the home page and start from there';

  @override
  String get notFoundTip3 =>
      'If a button in the app brought you here, tell us so we can fix it';

  @override
  String get offlineTip1 => 'Make sure Wi-Fi or mobile data is on';

  @override
  String get offlineTip2 => 'Turn off airplane mode';

  @override
  String get offlineTip3 => 'Move closer to the router or try another network';

  @override
  String get legalTermsS1H => '1. What is SmartHealth?';

  @override
  String get legalTermsS1P =>
      'SmartHealth keeps your medical record in one place, enables e-prescriptions and gives emergency teams the essentials. It supports care; it does not replace a doctor.';

  @override
  String get legalTermsS2H => '2. Not for emergencies';

  @override
  String get legalTermsS2P =>
      'In an emergency call an ambulance on 123 immediately. Do not wait for a reply from the app or the AI assistant.';

  @override
  String get legalTermsS3H => '3. AI assistant';

  @override
  String get legalTermsS3P =>
      'The assistant gives general information and guidance, not a diagnosis or treatment. Medical decisions must be made with a doctor.';

  @override
  String get legalTermsS4H => '4. Your account';

  @override
  String get legalTermsS4P =>
      'You are responsible for accurate details and for keeping your password secret. Report any unauthorised use immediately.';

  @override
  String get legalTermsS5H => '5. Clinical staff';

  @override
  String get legalTermsS5P =>
      'Doctor, pharmacist and paramedic accounts are activated only after licence verification, may be used only for professional duties, and every access to your data is logged.';

  @override
  String get legalTermsS6H => '6. Prescriptions';

  @override
  String get legalTermsS6P =>
      'E-prescriptions are digitally signed and cannot be altered. Pharmacists verify them before dispensing; cancelled or expired prescriptions cannot be dispensed.';

  @override
  String get legalTermsS7H => '7. Acceptable use';

  @override
  String get legalTermsS7P =>
      'Do not attempt to breach the platform, use someone else’s data, or knowingly enter false information.';

  @override
  String get legalTermsS8H => '8. Changes';

  @override
  String get legalTermsS8P =>
      'We may update these terms and will notify you of important changes before they apply.';

  @override
  String get legalPrivacyS1H => '1. What we collect';

  @override
  String get legalPrivacyS1P =>
      'Account details (name, email, mobile), National ID and date of birth, and medical data entered by you or your doctor: blood type, allergies, chronic conditions, visits, prescriptions and emergency contacts.';

  @override
  String get legalPrivacyS2H => '2. Why';

  @override
  String get legalPrivacyS2P =>
      'To show you your record, let doctors prescribe safely (we check drug interactions and allergies), make pharmacy dispensing easy, and help paramedics save you in an emergency.';

  @override
  String get legalPrivacyS3H => '3. Who can see it';

  @override
  String get legalPrivacyS3P =>
      'Only you. A doctor sees your record when you give them a share code or start a visit you booked with them, for a limited time. A pharmacist sees only the prescription being dispensed. A paramedic sees only your emergency profile (blood type, allergies, chronic conditions, current medicines, emergency contacts); every such access is logged and you are notified.';

  @override
  String get legalPrivacyS4H => '4. How we protect it';

  @override
  String get legalPrivacyS4P =>
      'Sensitive fields are encrypted, access is role-based, and every action is written to a tamper-evident audit log. We never sell your data or share it for marketing.';

  @override
  String get legalPrivacyS5H => '5. AI assistant';

  @override
  String get legalPrivacyS5P =>
      'Nothing goes to an AI service until you agree. Agree to the assistant and an outside service, which may be outside Egypt, answers your questions, explains your prescriptions and summarises your record for your doctor, after we remove your name and numbers. Scanner photos need a separate agreement because the photo is sent as it is. You can withdraw both at any time in your security settings. Dangerous symptoms are handled on our side and routed to emergency help immediately.';

  @override
  String get legalPrivacyS6H => '6. Your rights';

  @override
  String get legalPrivacyS6P =>
      'You can view and correct your data, revoke any doctor’s access at any time, and see who accessed your record. Deletion requests are honoured within the limits of laws requiring medical-record retention.';

  @override
  String get legalPrivacyS7H => '7. Law';

  @override
  String get legalPrivacyS7P =>
      'We build to the principles of Egypt’s Personal Data Protection Law No. 151 of 2020. This is a graduation project: it does not hold a Data Protection Centre licence, so do not enter real patient data.';

  @override
  String get legalPrivacyS8H => '8. Contact';

  @override
  String get legalPrivacyS8P =>
      'For any question or request about your data, contact the platform administration or your facility’s system administrator.';

  @override
  String get patientCriticalTitle => 'My key medical information';

  @override
  String get patientAllergies => 'Allergies';

  @override
  String get patientNoAllergies => 'No recorded allergies';

  @override
  String get patientChronic => 'Chronic conditions';

  @override
  String get patientNoChronic => 'No chronic conditions recorded';

  @override
  String get patientMeds => 'Current medications';

  @override
  String get patientNoMeds => 'No current medications';

  @override
  String get patientUntil => 'until';

  @override
  String get severityMild => 'mild';

  @override
  String get severityModerate => 'moderate';

  @override
  String get severitySevere => 'severe';

  @override
  String get severityAnaphylaxis => 'anaphylaxis';

  @override
  String get patientShareTitle => 'Share your record with a doctor';

  @override
  String get patientShareBody =>
      'Create a 6-digit code and give it to your doctor. It works once, for 15 minutes, and you can revoke access any time.';

  @override
  String get patientShareCodeLabel => 'Your code';

  @override
  String get patientShareValidUntil => 'Valid until';

  @override
  String get patientRxTitle => 'My prescriptions';

  @override
  String get patientNoRx =>
      'No prescriptions yet. As soon as a doctor prescribes something it appears here.';

  @override
  String get rxStatusPending => 'New — not dispensed yet';

  @override
  String get rxStatusPartial => 'Partially dispensed';

  @override
  String get rxStatusDispensed => 'Fully dispensed';

  @override
  String get rxStatusCancelled => 'Cancelled';

  @override
  String get rxStatusExpired => 'Expired';

  @override
  String get rxBy => 'Prescribed by';

  @override
  String get rxItemsLeft => 'items still to collect';

  @override
  String get rxDetails => 'Details';

  @override
  String get rxExplain => 'AI guide';

  @override
  String get rxDispensedQty => 'Dispensed';

  @override
  String get rxRemainingQty => 'Remaining';

  @override
  String get rxPickupTitle => 'Prescription pickup code';

  @override
  String get rxPickupHint =>
      'Show this code to the pharmacist. It is valid for a short time only.';

  @override
  String get rxDispensedAt => 'Dispensed at';

  @override
  String get patientDoctorsTitle => 'Doctors with access to your record';

  @override
  String get patientNoDoctors => 'No doctor has access right now.';

  @override
  String get grantScopeRead => 'Read only';

  @override
  String get grantScopeReadWrite => 'Read & write';

  @override
  String get grantUntil => 'Access until';

  @override
  String get revokeConfirmTitle => 'Revoke access?';

  @override
  String get revokeConfirmBody =>
      'The doctor will not be able to open your record again without a new code from you.';

  @override
  String get revokeConfirmYes => 'Yes, revoke';

  @override
  String get patientAccessLogTitle => 'Who opened my record';

  @override
  String get patientNoAccessLog => 'Nobody has opened your record yet.';

  @override
  String get logRecordRead => 'opened your medical record';

  @override
  String get logShareRedeemed => 'used your share code';

  @override
  String get logShareCreated => 'you created a share code';

  @override
  String get logEmergencyOpened =>
      'emergency access — paramedics reached your emergency profile';

  @override
  String get logEmergencyRead => 'viewed your emergency profile';

  @override
  String get logEmergencyContacts => 'viewed your emergency contacts';

  @override
  String get logEmergencyLonger => 'extended the emergency access';

  @override
  String get logEmergencyClosed => 'ended the emergency access';

  @override
  String get logRxIssued => 'issued you a new prescription';

  @override
  String get logRxDispensed => 'dispensed a prescription';

  @override
  String get logRxVerified => 'verified a prescription';

  @override
  String get logRxCancelled => 'cancelled a prescription';

  @override
  String get logConsent => 'you updated your consents';

  @override
  String get logOther => 'activity on your account';

  @override
  String get stepUpTitle => 'Confirm it’s you';

  @override
  String get stepUpBody =>
      'To protect your record, enter your password before we continue.';

  @override
  String get stepUpConfirm => 'Confirm';

  @override
  String get stepUpReason => 'Confirm it’s you to continue';

  @override
  String get commonCancel => 'Cancel';

  @override
  String get commonClose => 'Close';

  @override
  String get assistantConsentTitle => 'Before you start with the AI assistant';

  @override
  String get assistantConsentBody =>
      'The assistant gives general information. It does not diagnose or prescribe, and dangerous symptoms send you straight to emergency help (123). If you agree, an outside AI service, which may be outside Egypt, answers your questions, explains your prescriptions and summarises your record for your doctor. Your name and numbers are removed first. You can stop this at any time in your security settings.';

  @override
  String get assistantConsentAccept => 'I agree, start';

  @override
  String get contactRelationship => 'Relationship';

  @override
  String get relSpouse => 'Spouse';

  @override
  String get relParent => 'Parent';

  @override
  String get relFather => 'Father';

  @override
  String get relMother => 'Mother';

  @override
  String get relSibling => 'Sibling';

  @override
  String get relChild => 'Child';

  @override
  String get relRelative => 'Relative';

  @override
  String get relFriend => 'Friend';

  @override
  String get relGuardian => 'Guardian';

  @override
  String get relOther => 'Other';

  @override
  String get contactPhoneHint => '01001234567';

  @override
  String get contactShareWithEr => 'Emergency teams may call this person';

  @override
  String get contactAdd => 'Add contact';

  @override
  String get contactNone =>
      'No contacts yet. Add someone close so emergency teams can reach them if something happens to you.';

  @override
  String get contactDeleteTitle => 'Delete this contact?';

  @override
  String get contactDeleteYes => 'Yes, delete';

  @override
  String get contactPriority => 'Priority';

  @override
  String get contactAdded => 'Contact added';

  @override
  String get historyEmpty =>
      'No visits yet. Your visits with SmartHealth doctors will appear here.';

  @override
  String get historyRxCount => 'Prescriptions';

  @override
  String get sexMale => 'Male';

  @override
  String get sexFemale => 'Female';

  @override
  String get patientFaceConsent =>
      'By continuing you agree that SmartHealth stores a protected face template so emergency staff can identify you. You can delete it at any time.';

  @override
  String get patientFacePoseStraight => 'Look straight at the camera';

  @override
  String get patientFacePoseLeft => 'Turn your head to the left';

  @override
  String get patientFacePoseRight => 'Turn your head to the right';

  @override
  String get patientFaceChecking => 'Checking your photos…';

  @override
  String get patientFaceHintCloser => 'Move closer to the camera.';

  @override
  String get patientFaceHintLight => 'Too dark. Find better light.';

  @override
  String get patientFaceHintGlare => 'Too bright. Move out of direct light.';

  @override
  String get patientFaceHintStill => 'The photo was blurred. Hold still.';

  @override
  String get erReasonUnconscious => 'Unconscious';

  @override
  String get erReasonUnableToCommunicate => 'Unable to communicate';

  @override
  String get erReasonAltered => 'Altered mental status';

  @override
  String get erReasonLanguage => 'Language barrier';

  @override
  String get erReasonOther => 'Other';

  @override
  String get apptTitle => 'Appointments';

  @override
  String get medTitle => 'My medicines';

  @override
  String get apptMine => 'My appointments';

  @override
  String get apptNone => 'You have no upcoming appointments.';

  @override
  String get apptPast => 'Past appointments';

  @override
  String get apptBook => 'Book a doctor';

  @override
  String get apptSearch => 'Doctor, clinic or specialty';

  @override
  String get apptSpecialty => 'Specialty';

  @override
  String get apptGovernorate => 'Governorate';

  @override
  String get apptAll => 'All';

  @override
  String get apptNoDoctors => 'No doctor matches this search.';

  @override
  String apptFee(String fee) {
    return '$fee EGP';
  }

  @override
  String get apptChoose => 'Choose a time';

  @override
  String get apptNoSlots => 'No free times this week.';

  @override
  String get apptEarlier => 'Earlier';

  @override
  String get apptLater => 'Later';

  @override
  String get apptReason => 'Reason for the visit (optional)';

  @override
  String get apptShare =>
      'Let this doctor open my medical record for 24 hours, starting when the visit starts.';

  @override
  String get apptConfirm => 'Confirm booking';

  @override
  String get apptBack => 'Back';

  @override
  String get apptBooked => 'Booked. We will remind you 2 hours before.';

  @override
  String get apptMoved => 'Your appointment was moved.';

  @override
  String get apptCancel => 'Cancel';

  @override
  String get apptCancelConfirm => 'Yes, cancel it';

  @override
  String get apptKeep => 'Keep it';

  @override
  String get apptMove => 'Change time';

  @override
  String get apptCheckIn => 'I have arrived';

  @override
  String apptQueue(String n) {
    return 'Your number is $n';
  }

  @override
  String apptAhead(int n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: '# people before you',
      one: '1 person before you',
      zero: 'You are next',
    );
    return '$_temp0';
  }

  @override
  String get apptStatusBooked => 'Booked';

  @override
  String get apptStatusCheckedIn => 'Waiting';

  @override
  String get apptStatusInConsultation => 'With the doctor';

  @override
  String get apptStatusCompleted => 'Completed';

  @override
  String get apptStatusCancelled => 'Cancelled';

  @override
  String get apptStatusNoShow => 'Missed';

  @override
  String get medToday => 'Today\'s doses';

  @override
  String get medNoDoses => 'No doses today.';

  @override
  String get medTaken => 'Taken';

  @override
  String get medSkip => 'Skip';

  @override
  String get medUndo => 'Undo';

  @override
  String get medStatusDue => 'Due';

  @override
  String get medStatusTaken => 'Taken';

  @override
  String get medStatusSkipped => 'Skipped';

  @override
  String get medStatusMissed => 'Not recorded';

  @override
  String get medMine => 'My reminders';

  @override
  String get medNoSchedules =>
      'No reminders yet. They are added by themselves when a pharmacy dispenses your prescription.';

  @override
  String get medAdd => 'Add a reminder';

  @override
  String get medName => 'Medicine';

  @override
  String get medDose => 'Dose';

  @override
  String get medDosePlaceholder => '1 tablet after food';

  @override
  String get medTimes => 'Times';

  @override
  String get medAddTime => 'Add a time';

  @override
  String medRemoveTime(String time) {
    return 'Remove $time';
  }

  @override
  String get medUntil => 'Until (optional)';

  @override
  String get medSave => 'Save';

  @override
  String get medPause => 'Pause';

  @override
  String get medResume => 'Resume';

  @override
  String get medDelete => 'Delete';

  @override
  String get medFromRx => 'From your prescription';

  @override
  String medEnds(String date) {
    return 'until $date';
  }

  @override
  String get medPrices => 'Medicine prices and alternatives';

  @override
  String get medSearch => 'Medicine name in Arabic or English';

  @override
  String get medNoResults => 'No medicine found with this name.';

  @override
  String medPrice(String price) {
    return '$price EGP';
  }

  @override
  String get medNoPrice => 'Price not known';

  @override
  String get medOffMarket => 'Not on the market';

  @override
  String get medNeedsRx => 'Prescription only';

  @override
  String get medAlternatives => 'Show alternatives';

  @override
  String get medNoAlternatives =>
      'No product with the same ingredient, strength and form.';

  @override
  String medPriceNote(String date) {
    return 'Official prices as of $date. The price printed on the pack is the one that counts.';
  }

  @override
  String get medSwapNote =>
      'Alternatives have the same active ingredient, strength and form. Ask your pharmacist before changing.';

  @override
  String get apptCancelTitle => 'Cancel this appointment?';

  @override
  String get errApptSlotTaken =>
      'Someone else just booked this time. Choose another one.';

  @override
  String get errApptPatientConflict =>
      'You already have an appointment at this time.';

  @override
  String get errApptNotAvailable =>
      'This time cannot be booked. Choose another one.';

  @override
  String get errApptLimitReached =>
      'You already have 5 upcoming appointments. Cancel one to book another.';

  @override
  String get errApptStateInvalid =>
      'This is not possible at this stage of the appointment.';

  @override
  String get aiDataTitle => 'AI and my data';

  @override
  String get aiDataHint =>
      'If you agreed to the AI assistant or the smart scanner, your questions, prescriptions and photos may go to an outside AI service. Stop this at any time. Safety checks and emergency advice keep working.';

  @override
  String get aiDataStop => 'Stop sending my data to AI';

  @override
  String get aiDataStopped =>
      'Done. Nothing more is sent unless you agree again.';

  @override
  String get allergyAdd => 'Add an allergy';

  @override
  String get allergyName => 'Allergic to what?';

  @override
  String get allergyPlaceholder => 'For example: penicillin, peanuts';

  @override
  String get allergySeverity => 'How serious';

  @override
  String get allergyReaction => 'What happens? (optional)';

  @override
  String get inboxTitle => 'Notifications';

  @override
  String get inboxEmpty =>
      'Nothing yet. Messages about bookings, prescriptions and security appear here.';

  @override
  String get inboxReadAll => 'Mark all as read';

  @override
  String get inboxOpen => 'Open';

  @override
  String get inboxUnread => 'New';

  @override
  String get pushOffer =>
      'Get alerts even when the app is closed. They never show a name, a medicine or a diagnosis.';

  @override
  String get pushTurnOn => 'Turn on alerts';

  @override
  String get pushBlocked =>
      'Alerts are blocked in the device settings. Allow them there to receive them.';

  @override
  String get scannerNoCamera =>
      'The camera is not available. Allow it in the browser or phone settings, or type the code.';

  @override
  String get showPassword => 'Show password';

  @override
  String get hidePassword => 'Hide password';

  @override
  String get authOpenPortal => 'Open the web portal';

  @override
  String get setOpen => 'Settings';

  @override
  String get setTitle => 'Settings and accessibility';

  @override
  String get setClose => 'Close';

  @override
  String get setSaved => 'Saved by itself on this device and in your account.';

  @override
  String get setPresetsTitle => 'Choose what suits you';

  @override
  String get setPresetsStandardName => 'Standard Medical';

  @override
  String get setPresetsStandardAbout => 'All details and motion';

  @override
  String get setPresetsSeniorName => 'Senior Comfort';

  @override
  String get setPresetsSeniorAbout =>
      'Large text, big buttons, no motion, reads aloud';

  @override
  String get setPresetsJuniorName => 'Junior / Simple';

  @override
  String get setPresetsJuniorAbout =>
      'Less text and a word next to every picture';

  @override
  String get setFontTitle => 'Text size';

  @override
  String get setFontSmall => 'Small';

  @override
  String get setFontNormal => 'Normal';

  @override
  String get setFontLarge => 'Large';

  @override
  String get setFontXl => 'Extra Large';

  @override
  String get setFontXxl => 'Largest (XXL)';

  @override
  String get setFontSample => 'Your medicine is at 8:30 am';

  @override
  String get setThemeTitle => 'Theme';

  @override
  String get setThemeDark => 'Dark';

  @override
  String get setThemeLight => 'Light';

  @override
  String get setThemeSystem => 'Same as device';

  @override
  String get setThemeSunlight => 'High Contrast';

  @override
  String get setThemeEmergency => 'Emergency';

  @override
  String get setVisionTitle => 'Colours for colour blindness';

  @override
  String get setVisionNone => 'Usual colours';

  @override
  String get setVisionDeuteranopia => 'Green-weak (Deuteranopia)';

  @override
  String get setVisionProtanopia => 'Red-weak (Protanopia)';

  @override
  String get setVisionTritanopia => 'Blue-weak (Tritanopia)';

  @override
  String get setVisionOk => 'Good';

  @override
  String get setVisionCare => 'Take care';

  @override
  String get setVisionDanger => 'Danger';

  @override
  String get setMotionTitle => 'Motion';

  @override
  String get setMotionFull => 'Full 3D';

  @override
  String get setMotionSubtle => 'Subtle';

  @override
  String get setMotionReduced => 'Reduced';

  @override
  String get setLabels => 'A word next to every icon';

  @override
  String get setSimple => 'Simpler screens and bigger buttons';

  @override
  String get setLanguageTitle => 'Language';

  @override
  String get setLanguageAr => 'العربية (right to left)';

  @override
  String get setLanguageEn => 'English (left to right)';

  @override
  String get setVoiceTitle => 'Voice help';

  @override
  String get setVoiceAuto => 'Read alerts aloud by itself';

  @override
  String get setVoiceRate => 'Speaking speed';

  @override
  String get setVoiceSlow => 'Slow';

  @override
  String get setVoiceFast => 'Fast';

  @override
  String get setVoiceTest => 'Try the voice';

  @override
  String get setVoiceSample =>
      'Hello, I will read important alerts to you calmly.';

  @override
  String get setVoiceNone => 'This browser cannot read aloud.';

  @override
  String get setNotifyTitle => 'Notifications';

  @override
  String get setNotifyMedicines => 'Medicine reminders';

  @override
  String get setNotifyAppointments => 'Appointments';

  @override
  String get setNotifyEmergency => 'When someone opens my file in an emergency';

  @override
  String get setNotifyQuiet => 'Quiet hours';

  @override
  String get setNotifyQuietNote =>
      'The phone stays silent and everything waits in your inbox. Emergency warnings always arrive.';

  @override
  String get setNotifyFrom => 'From';

  @override
  String get setNotifyTo => 'To';

  @override
  String get setInstall => 'Install the app on this device';

  @override
  String get setReset => 'Reset everything';

  @override
  String get guideOpen => 'Guide';

  @override
  String guideTitle(Object page) {
    return 'Guide: $page';
  }

  @override
  String get guideClose => 'Close guide';

  @override
  String get guideSteps => 'Step by step';

  @override
  String get guideListen => 'Listen to Guide';

  @override
  String get guideStop => 'Stop';

  @override
  String get guideTour => 'Show me step-by-step on this page';

  @override
  String get guidePicture => 'The page with numbers';

  @override
  String guidePictureAlt(Object page) {
    return 'Picture of $page with the steps numbered';
  }

  @override
  String get guideZoom => 'Enlarge the picture';

  @override
  String get guideVideo => 'Short silent video';

  @override
  String get guidePlaying => 'Moving storyboard of the steps';

  @override
  String get guideNext => 'Next';

  @override
  String get guideBack => 'Back';

  @override
  String get guideDone => 'Got it';

  @override
  String guideOf(Object all, Object now) {
    return '$now of $all';
  }

  @override
  String get guideHelp => 'In danger, call 123 right away.';

  @override
  String get guardTitle => 'Internet needed';

  @override
  String get guardBody =>
      'This action requires an internet connection to sync with the medical network. Your offline chatbot and saved medical card remain available.';

  @override
  String get guardRetry => 'Retry when back online';

  @override
  String get guardWaiting =>
      'Waiting for the connection… we continue by ourselves';

  @override
  String get guardCancel => 'Not now';

  @override
  String get guardOpen => 'Open assistant and card';

  @override
  String get netOnline => 'Online';

  @override
  String get netDegraded => 'Saved copy';

  @override
  String get netOffline => 'Offline';

  @override
  String get netSnapshot =>
      'Showing saved medical snapshot — live sync paused until service resumes';

  @override
  String netSnapshotAt(Object time) {
    return 'Saved $time';
  }

  @override
  String get netHub => 'Assistant and saved card';

  @override
  String get hubTitle => 'Without internet';

  @override
  String get hubSubtitle =>
      'Everything here is saved on this device and needs no internet.';

  @override
  String get hubBack => 'You are back online';

  @override
  String get hubContinue => 'Continue to the site';

  @override
  String get hubTabsAssistant => 'Assistant';

  @override
  String get hubTabsCard => 'Medical card';

  @override
  String get hubTabsMedicines => 'Today’s medicines';

  @override
  String get hubAssistantHello =>
      'Hello! I work without internet. Tell me how you feel, or ask about a medicine.';

  @override
  String get hubAssistantPlaceholder => 'For example: I have a headache';

  @override
  String get hubAssistantSend => 'Send';

  @override
  String get hubAssistantSteps => 'What to do';

  @override
  String get hubAssistantWarn => 'When to worry';

  @override
  String get hubAssistantCall => 'Call an ambulance: 123';

  @override
  String get hubAssistantHelpline => 'Talk to someone now: 08008880700';

  @override
  String get hubAssistantNote =>
      'General information, not a diagnosis. In danger, call 123.';

  @override
  String get hubAssistantFailed =>
      'The saved knowledge is not on this device yet. Open this page once while online.';

  @override
  String get hubCardEmpty =>
      'No card is saved on this device. Sign in as a patient once while online and it is saved by itself.';

  @override
  String get hubCardBlood => 'Blood type';

  @override
  String get hubCardUnknown => 'Unknown';

  @override
  String get hubCardAllergies => 'Allergies';

  @override
  String get hubCardConditions => 'Long-term conditions';

  @override
  String get hubCardMedicines => 'Current medicines';

  @override
  String get hubCardPrescriptions => 'Prescriptions to collect';

  @override
  String get hubCardContacts => 'Family to call';

  @override
  String get hubCardNone => 'None';

  @override
  String hubCardSaved(Object time) {
    return 'Saved $time';
  }

  @override
  String get hubMedsEmpty => 'No medicine times are saved for today.';

  @override
  String get hubMedsTaken => 'Taken';

  @override
  String get hubMedsQueued => 'Noted here and sent when you are back online';

  @override
  String get stopTitle => 'This part stopped';

  @override
  String get stopBody => 'The rest of the page works.';

  @override
  String get stopRetry => 'Retry';

  @override
  String get stopOffline => 'Use Offline Mode';

  @override
  String get stopHome => 'Return Home';

  @override
  String notAuthSignedInAs(Object role) {
    return 'You are signed in as: $role';
  }

  @override
  String get notAuthBody =>
      'This page belongs to another kind of account. Go to your own page, or sign in with another account.';

  @override
  String get notAuthHome => 'Go to my page';

  @override
  String get notAuthSwitch => 'Use another account';

  @override
  String get pwaTitle => 'Install SmartHealth';

  @override
  String get pwaBody =>
      'Opens faster, and your assistant and medical card work without internet.';

  @override
  String get pwaInstall => 'Install App';

  @override
  String get pwaIos => 'On iPhone: tap Share, then “Add to Home Screen”.';

  @override
  String get pwaLater => 'Later';

  @override
  String get homeNextTitle => 'Coming up';

  @override
  String get homeNextVisit => 'Next visit';

  @override
  String get homeNextNoVisit => 'No visit booked. Would you like to book one?';

  @override
  String get homeNextDose => 'Next dose';

  @override
  String get homeNextNoDose => 'No doses left today';

  @override
  String get homeNextDoses => 'Today\'s doses';

  @override
  String homeNextOf(Object all, Object taken) {
    return '$taken of $all';
  }

  @override
  String get homeActTitle => 'Quick actions';

  @override
  String get homeActBook => 'Book a visit';

  @override
  String get homeActMedicines => 'My medicines';

  @override
  String get homeActAsk => 'Ask the assistant';

  @override
  String get homeActPickup => 'Pharmacy code';

  @override
  String get homeActScan => 'Scan a medicine';

  @override
  String get homeActOffline => 'Card without internet';

  @override
  String get homeActCall => 'Call 123';

  @override
  String get homeActRedeem => 'Share code';

  @override
  String get homeActClinic => 'Today\'s clinic';

  @override
  String get homeActPatients => 'Patient files';

  @override
  String get homeActPrescriptions => 'Prescriptions';

  @override
  String get homeActUsers => 'Users';

  @override
  String get homeActAudit => 'Audit log';

  @override
  String get homeActReview => 'Emergency review';

  @override
  String get homeActSystem => 'System health';

  @override
  String get homeActHistory => 'Dispensing log';

  @override
  String get safeRxTitle => 'Dispense safely';

  @override
  String get safeRxS1 => 'Scan the code or write the prescription number';

  @override
  String get safeRxS2 => 'Wait for the green seal';

  @override
  String get safeRxS3 => 'Check name, allergies and amount';

  @override
  String get safeRxS4 => 'Confirm the dispensing';

  @override
  String get safeErTitle => 'In this order';

  @override
  String get safeErS1 => 'Make the scene safe and ask for help if needed';

  @override
  String get safeErS2 => 'Breathing and pulse first';

  @override
  String get safeErS3 => 'Identify: face, card or National ID';

  @override
  String get safeErS4 => 'Look at allergies before any medicine';

  @override
  String get medProgressTitle => 'Your progress';

  @override
  String medProgressToday(Object all, Object taken) {
    return '$taken of $all today';
  }

  @override
  String get medProgressNone => 'No doses today';

  @override
  String medProgressStreak(num days) {
    String _temp0 = intl.Intl.pluralLogic(
      days,
      locale: localeName,
      other: '# full days in a row',
      one: '1 full day in a row',
      zero: 'Start today',
    );
    return '$_temp0';
  }

  @override
  String medProgressDay(Object all, Object date, Object taken) {
    return '$date: $taken of $all';
  }

  @override
  String get medSnooze => 'Remind me later';

  @override
  String medSnoozed(Object time) {
    return 'We remind you again at $time';
  }

  @override
  String get medQueued =>
      'Saved on this device; it is sent when you are back online';

  @override
  String get medRemind => 'Reminder';

  @override
  String medRemindFor(Object name) {
    return 'Reminder for $name';
  }

  @override
  String get medEdit => 'Change times';

  @override
  String get medSaveTimes => 'Save the times';

  @override
  String get medEvery8 => 'Every 8 hours';

  @override
  String get medEvery12 => 'Morning and evening';

  @override
  String get medDaily => 'Once a day';

  @override
  String get medCustom => 'Other times';

  @override
  String get medSnoozeFor => '“Later” means after';

  @override
  String medMinutes(Object n) {
    return '$n minutes';
  }

  @override
  String get medAlertTitle => 'Time for your medicine';

  @override
  String get authChooseRole => 'I am signing in as';

  @override
  String get authRoleHint =>
      'This only prepares the screen. Your account decides what you can open.';

  @override
  String get authDemo => 'Demo accounts';

  @override
  String get authDemoNote =>
      'Made-up data for trying out. Tap an account to fill the form.';

  @override
  String authDemoUse(Object role) {
    return 'Use the $role account';
  }

  @override
  String get authRolesPatient => 'Patient';

  @override
  String get authRolesDoctor => 'Doctor';

  @override
  String get authRolesPharmacist => 'Pharmacist';

  @override
  String get authRolesParamedic => 'Emergency';

  @override
  String get authRolesAdmin => 'Admin';

  @override
  String get authEmailInvalid =>
      'Write the full email, such as name@example.com';

  @override
  String get authStaffWeb =>
      'Doctor and admin accounts open in the web portal. If you sign in here we take you there.';

  @override
  String get medAlertAllow =>
      'Allow notifications so we can remind you even when the app is closed';

  @override
  String get medAlertAllowButton => 'Allow notifications';

  @override
  String get medAlertBlocked =>
      'Notifications are off in the phone\'s settings. Open Settings, then Apps, then SmartHealth, and allow notifications.';

  @override
  String get medAlertOn =>
      'Reminders are on, even when the app is closed or offline';

  @override
  String get medAlertUnsupported =>
      'This browser cannot remind you while the page is closed. Get the Android app to be reminded always.';

  @override
  String medAlertBody(Object dose, Object name) {
    return '$name, $dose';
  }

  @override
  String get medChannel => 'Medicine reminders';

  @override
  String get setVoiceNoneApp => 'This device has no reading voice.';

  @override
  String get hubOpenCard => 'Open the full emergency card';

  @override
  String get assistantOfflineNote =>
      'Answering now from what is saved on this device, without internet or AI.';

  @override
  String get assistantIdeasTitle => 'Ask one of these';

  @override
  String get assistantIdea1 => 'I have had a headache since this morning';

  @override
  String get assistantIdea2 => 'My child has a fever, what should I do?';

  @override
  String get assistantIdea3 => 'I missed a dose of my medicine';

  @override
  String get loadingLabel => 'Loading';

  @override
  String get payLStatusInitiated => 'Not started';

  @override
  String get payLStatusAwaitingProof => 'Waiting for your transfer';

  @override
  String get payLStatusPendingAtDesk => 'Pay in cash';

  @override
  String get payLStatusProcessingGateway => 'Payment running';

  @override
  String get payLStatusAwaitingVerification => 'Transfer being checked';

  @override
  String get payLStatusPendingReconciliation => 'Being reconciled';

  @override
  String get payLStatusConfirmed => 'Paid';

  @override
  String get payLStatusPartiallyPaid => 'Partly paid';

  @override
  String get payLStatusFailed => 'Payment failed';

  @override
  String get payLStatusExpired => 'Time is over';

  @override
  String get payLStatusCancelled => 'Cancelled';

  @override
  String get payLStatusRefundPending => 'Refund on its way';

  @override
  String get payLStatusRefunded => 'Refunded';

  @override
  String get payLStatusPartiallyRefunded => 'Partly refunded';

  @override
  String get payLStatusDisputed => 'Under dispute';

  @override
  String get payLMethodInstapay => 'InstaPay';

  @override
  String get payLMethodCash => 'Cash';

  @override
  String get payLMethodFallbackGateway => 'Card / wallet / Fawry';

  @override
  String get payLChannelCard => 'Bank card';

  @override
  String get payLChannelWallet => 'Mobile wallet';

  @override
  String get payLChannelFawry => 'Fawry';

  @override
  String get payLTest => 'Test only, no real money';

  @override
  String get payMTitle => 'How do you want to pay?';

  @override
  String get payMInstapay =>
      'Transfer from your bank app and enter the transaction number';

  @override
  String get payMCash => 'Pay on the spot, or to the courier on delivery';

  @override
  String get payMGateway => 'Through a payment company';

  @override
  String get payMInstapayOutage => 'InstaPay is down now. Choose another way.';

  @override
  String get payMPayeeHasNoIpa => 'No InstaPay address yet';

  @override
  String get payMGatewayOff => 'Not available now';

  @override
  String get payMTestMode => 'Test mode: no real money';

  @override
  String get payMCod => 'Cash on delivery is off for your account';

  @override
  String get payTo => 'To';

  @override
  String get payDue => 'Due';

  @override
  String get payPaid => 'Paid';

  @override
  String get payBack => 'Refunded';

  @override
  String get payLeft => 'Remaining';

  @override
  String get payReference => 'Payment number';

  @override
  String get payCopied => 'Copied';

  @override
  String get payCopy => 'Copy';

  @override
  String get payReceipt => 'Receipt';

  @override
  String get payRefresh => 'Refresh';

  @override
  String get payHow => 'Transfer with InstaPay';

  @override
  String get payS1 => 'Open your bank app or InstaPay and send exactly:';

  @override
  String get payS2 => 'to this address:';

  @override
  String get payOrPhone => 'or to the mobile:';

  @override
  String get payS3 => 'Write this number in the note of the transfer:';

  @override
  String get payS4 =>
      'Come back here and enter the transaction number you got.';

  @override
  String get payRef => 'Transaction number';

  @override
  String get payRefHint =>
      'As on the transfer receipt: 6 or more letters or digits';

  @override
  String get payAmount => 'Amount you sent';

  @override
  String get payShot => 'Picture of the receipt (optional)';

  @override
  String get payShotOk => 'Picture added';

  @override
  String get payBadShot => 'This file is not a picture';

  @override
  String get paySend => 'I sent it';

  @override
  String get payLate =>
      'The time is over, but if you did send the money, enter the transaction number and we will find it.';

  @override
  String get payAgain => 'The money left your account and nobody answered?';

  @override
  String get payPush => 'Remind them';

  @override
  String get payChecking =>
      'We have your transaction number. The desk is checking it and your place is kept until they confirm.';

  @override
  String get payRecon =>
      'The money left your account and we wait for confirmation. Your booking is kept, do not send it again. If it takes long, open a dispute.';

  @override
  String get payCash =>
      'Pay in cash on the spot or to the courier. The receipt appears here as soon as they take it.';

  @override
  String get payOther => 'Pay another way';

  @override
  String get paySwitch => 'Continue with this';

  @override
  String get payFailed =>
      'The payment did not go through and nothing was taken. Choose another way; your booking or order is kept.';

  @override
  String get payOpen => 'Open the payment page';

  @override
  String get payFawry => 'Fawry code: pay with it at any Fawry shop';

  @override
  String get payUnclear =>
      'The payment company has not given a clear answer yet. Do not pay again now; we ask them every minute.';

  @override
  String get payAsk => 'Ask them again';

  @override
  String get payRefused =>
      'The transfer you sent was not found. Check its number and send it again. If the money really left your account, open a dispute below.';

  @override
  String get paySandbox => 'Test payment page';

  @override
  String get paySandboxNote =>
      'There is no real payment company behind it. Choose the result you want to try.';

  @override
  String get payApprove => 'Payment succeeds';

  @override
  String get payDecline => 'Card is declined';

  @override
  String get payTimeoutPaid => 'Connection drops (money was paid)';

  @override
  String get payTimeoutFailed => 'Connection drops (not paid)';

  @override
  String get payRefund => 'Money coming back to you';

  @override
  String get payRefundWhere => 'Where should it go?';

  @override
  String get payIpa => 'To InstaPay';

  @override
  String get payCredit => 'Credit for next time';

  @override
  String get payCashBack => 'Cash at the desk';

  @override
  String get payYourIpa => 'Your InstaPay address';

  @override
  String get payConfirm => 'Confirm';

  @override
  String get payRefundStateNeedsDestination => 'Waiting for your choice';

  @override
  String get payRefundStatePending => 'Will be sent soon';

  @override
  String get payRefundStateDone => 'Sent';

  @override
  String get payTransfers => 'Transfers';

  @override
  String get payTStatePending => 'Being checked';

  @override
  String get payTStateAccepted => 'Accepted';

  @override
  String get payTStateRejected => 'Refused';

  @override
  String get payTStateVoided => 'Cancelled';

  @override
  String get payTKindInstapay => 'InstaPay';

  @override
  String get payTKindCash => 'Cash';

  @override
  String get payTKindGateway => 'Payment company';

  @override
  String get payTKindCredit => 'Credit';

  @override
  String get payWhy => 'Reason';

  @override
  String get payDispute => 'Open a dispute';

  @override
  String get payDisputeAbout => 'What is it about?';

  @override
  String get payTell => 'Tell us what happened';

  @override
  String get payDisputeOpen =>
      'Your dispute is open. The desk and the administration see it.';

  @override
  String get payDisputeDone => 'The dispute is closed';

  @override
  String get payUntil => 'You can open a dispute until';

  @override
  String get payCatsNotReceived => 'I paid and they say nothing arrived';

  @override
  String get payCatsWrongAmount => 'The amount is wrong';

  @override
  String get payCatsDoubleCharge => 'I was charged twice';

  @override
  String get payCatsRejectedProof => 'A correct receipt was refused';

  @override
  String get payCatsItemProblem => 'A problem with the medicines';

  @override
  String get payCatsServiceNotGiven => 'The visit or service did not happen';

  @override
  String get payCatsOther => 'Something else';

  @override
  String get payCancel => 'Cancel the payment';

  @override
  String get payCancelQ =>
      'Cancel this payment? The booking or order itself is not cancelled.';

  @override
  String get payNTitle => 'Pay';

  @override
  String get payNDue => 'Due';

  @override
  String get payNCredit => 'Use your credit';

  @override
  String get payNCreditHint => 'It is taken off what is due';

  @override
  String get payNLeft => 'You pay';

  @override
  String get payNGo => 'Continue';

  @override
  String get payNFree => 'Nothing is due.';

  @override
  String get paysTitle => 'My payments';

  @override
  String get paysEmpty => 'No payments yet';

  @override
  String get paysHint =>
      'When you book a visit or order medicine, the payment and the receipt appear here.';

  @override
  String get paysCredit => 'Your credit';

  @override
  String get paysCreditHint =>
      'It is offered the next time you pay at the same place.';

  @override
  String get paysVisit => 'Visit';

  @override
  String get paysOrder => 'Medicine order';

  @override
  String get shopCart => 'Cart';

  @override
  String get shopFromRx =>
      'The medicines of your prescriptions that were not dispensed yet are already here.';

  @override
  String get shopEmpty => 'The cart is empty';

  @override
  String get shopEmptyHint =>
      'Search for something sold without a prescription and add it, or get a prescription from a doctor.';

  @override
  String get shopRefill => 'Add my prescribed medicines again';

  @override
  String get shopAdd => 'Add something else';

  @override
  String get shopSearch => 'Search for a medicine or product';

  @override
  String get shopAddOne => 'Add';

  @override
  String get shopNone => 'Nothing found here';

  @override
  String get shopHow => 'How do you want to get it?';

  @override
  String get shopDelivery => 'Home delivery';

  @override
  String get shopPickup => 'I pick it up';

  @override
  String get shopAddress => 'Delivery address';

  @override
  String get shopChange => 'Change the address';

  @override
  String get shopPhone => 'Mobile for the courier';

  @override
  String get shopBackup => 'Second mobile (optional)';

  @override
  String get shopNote => 'Note for the courier (optional)';

  @override
  String get shopSubtotal => 'Medicines';

  @override
  String get shopFee => 'Delivery';

  @override
  String get shopTotal => 'Total';

  @override
  String get shopEta => 'Arrives in about';

  @override
  String get shopReady => 'Ready in about';

  @override
  String get shopMin => 'min';

  @override
  String get shopGo => 'Confirm the order';

  @override
  String get shopPick => 'Choose how to pay first';

  @override
  String get shopProblemAreaNotCovered =>
      'This pharmacy does not deliver to that district. Change the address, pick it up yourself, or choose another pharmacy.';

  @override
  String get shopProblemPharmacyClosed =>
      'The pharmacy is closed now. Try during its opening hours or choose another one.';

  @override
  String get shopProblemBlockedLines =>
      'Some medicines cannot be ordered. Remove or change them to go on.';

  @override
  String get shopProblemNotAccepting => 'The pharmacy takes no orders now.';

  @override
  String get lineLess => 'Less';

  @override
  String get lineMore => 'More';

  @override
  String get lineRemove => 'Remove';

  @override
  String get lineRx => 'Prescription';

  @override
  String get lineControlled => 'Controlled medicine';

  @override
  String get lineApproval => 'Requires pharmacist approval';

  @override
  String get lineApprovalWhy => 'More than prescribed, or a large amount';

  @override
  String get linePrescribed => 'Prescribed';

  @override
  String get linePack => 'packs';

  @override
  String get lineEach => 'a pack';

  @override
  String get lineLeft => 'Available';

  @override
  String get lineBlockedOutOfStock => 'Not enough in stock';

  @override
  String get lineBlockedRxRequired => 'Needs a prescription';

  @override
  String get lineBlockedRxExpired =>
      'The prescription has expired. Ask the doctor to renew it';

  @override
  String get lineBlockedRxCancelled => 'The doctor cancelled the prescription';

  @override
  String get lineBlockedRxDispensed => 'Already dispensed';

  @override
  String get lineBlockedRxInOtherOrder => 'Already in another open order';

  @override
  String get lineBlockedControlledOverLimit => 'Not more than prescribed';

  @override
  String get lineBlockedNotSoldHere => 'Not sold at this pharmacy';

  @override
  String get ordOrder => 'Order';

  @override
  String get ordTrack => 'Where it is';

  @override
  String get ordEta => 'Expected';

  @override
  String get ordRetry => 'Next try';

  @override
  String get ordCourier => 'Courier';

  @override
  String get ordCall => 'Call';

  @override
  String get ordItems => 'Medicines';

  @override
  String get ordEdit => 'Change amounts';

  @override
  String get ordSave => 'Save the change';

  @override
  String get ordBack => 'Back';

  @override
  String get ordEditNote =>
      'You can change it until the pharmacist checks the order.';

  @override
  String get ordLess => 'Less';

  @override
  String get ordMore => 'More';

  @override
  String get ordSub =>
      'The pharmacy suggests a substitute with the same active ingredient:';

  @override
  String get ordYes => 'I accept the substitute';

  @override
  String get ordNo => 'No, give the money back';

  @override
  String get ordPacked => 'Packed';

  @override
  String get ordPartial =>
      'Part of the order was not available and its price comes back to you.';

  @override
  String get ordSubtotal => 'Medicines';

  @override
  String get ordFee => 'Delivery';

  @override
  String get ordTotal => 'Total';

  @override
  String get ordPay => 'Payment';

  @override
  String get ordCancel => 'Cancel the order';

  @override
  String get ordCancelQ =>
      'Are you sure? If you paid, you get your money back.';

  @override
  String get ordAddress => 'Address';

  @override
  String get ordPickup => 'Pick up at the pharmacy';

  @override
  String get ordApproval => 'Requires pharmacist approval';

  @override
  String get ordSPlaced => 'Placed';

  @override
  String get ordSPharmacistVerified => 'Pharmacist verified';

  @override
  String get ordSPreparing => 'Preparing';

  @override
  String get ordSReadyForPickup => 'Ready for pick-up';

  @override
  String get ordSOutForDelivery => 'Out for delivery';

  @override
  String get ordSDeliveryFailed => 'Delivery failed';

  @override
  String get ordSDelivered => 'Delivered';

  @override
  String get ordSCodRefused => 'Refused at the door';

  @override
  String get ordSCancelled => 'Cancelled';

  @override
  String get ordSEventsEdited => 'Order changed';

  @override
  String get ordSEventsSubstituteOffered => 'Substitute offered';

  @override
  String get ordSEventsSubstituteApproved => 'Substitute approved';

  @override
  String get ordSEventsSubstituteRefused => 'Substitute declined';

  @override
  String get ordSEventsPartial => 'Partly unavailable';

  @override
  String get pharTitle => 'Choose a pharmacy';

  @override
  String get pharNear => 'Nearest to me first';

  @override
  String get pharDelivers => 'Delivers to me';

  @override
  String get pharKm => 'km';

  @override
  String get pharOpen => 'Open';

  @override
  String get pharClosed => 'Closed now';

  @override
  String get pharAlways => '24 hours';

  @override
  String get pharDelivery => 'Delivery';

  @override
  String get pharPickup => 'Pick up';

  @override
  String get pharFree => 'free';

  @override
  String get pharNotHere => 'Does not deliver to this district';

  @override
  String get pharMin => 'min';

  @override
  String get pharMatch => 'of your prescribed medicines in stock';

  @override
  String get pharOrder => 'Order here';

  @override
  String get pharEmpty => 'No partner pharmacies here';

  @override
  String get pharHint =>
      'Try another governorate or district, or switch off the delivery filter.';

  @override
  String get pharDenied =>
      'The browser does not allow the location. Choose the governorate and district.';

  @override
  String get ordsTitle => 'My orders';

  @override
  String get ordsEmpty => 'No medicine orders yet';

  @override
  String get ordsHint =>
      'Order your prescribed medicines from a pharmacy near you and follow them to your door.';

  @override
  String get ordsOrder => 'Order medicine';

  @override
  String get ordsItems => 'items';

  @override
  String get profComplete => 'Your profile is complete by';

  @override
  String get profPhoto => 'Picture';

  @override
  String get profChange => 'Change picture';

  @override
  String get profRemove => 'Remove picture';

  @override
  String get profPhotoHint =>
      'The picture is made smaller on your device before it is sent.';

  @override
  String get profBadPhoto => 'This file is not a picture. Try a JPEG or PNG.';

  @override
  String get profIdentity => 'Name and identity';

  @override
  String get profAr => 'Full name in Arabic';

  @override
  String get profEn => 'Full name in English';

  @override
  String get profNid => 'National ID';

  @override
  String get profNidSaved => 'Saved. Only the last 4 digits are ever shown.';

  @override
  String get profNidHint => '14 digits. Stored encrypted.';

  @override
  String get profNidBad => 'The National ID has 14 digits';

  @override
  String get profPhones => 'Phones';

  @override
  String get profPhone => 'Main mobile';

  @override
  String get profSecond => 'Second mobile (optional)';

  @override
  String get profPhoneHint => '010, 011, 012 or 015';

  @override
  String get profBackup => 'Who to call when you cannot be reached';

  @override
  String get profBackupOn => 'Add an emergency person';

  @override
  String get profBackupName => 'Name';

  @override
  String get profRelation => 'Relationship';

  @override
  String get profBackupPhone => 'Mobile';

  @override
  String get profClear => 'Remove';

  @override
  String get profAddress => 'Address';

  @override
  String get profAddAddress => 'Add my address';

  @override
  String get profMoney => 'Where refunds go';

  @override
  String get profIpa => 'Your InstaPay address';

  @override
  String get profIpaHint =>
      'Money that comes back to you is sent here. Example: name@instapay';

  @override
  String get profSave => 'Save';

  @override
  String get profSaved => 'Saved';

  @override
  String get profWork => 'Work details';

  @override
  String get profLicense => 'Licence number';

  @override
  String get profSpecialty => 'Specialty';

  @override
  String get profPlace => 'Workplace';

  @override
  String get profClinic => 'Clinic: name, place, prices and InstaPay';

  @override
  String get profHours => 'Working hours and days off';

  @override
  String get profPharmacy => 'Pharmacy: place, delivery and InstaPay';

  @override
  String get profRights => 'What you may do';

  @override
  String get addrGov => 'Governorate';

  @override
  String get addrDistrict => 'District';

  @override
  String get addrChoose => 'Choose…';

  @override
  String get addrStreet => 'Street';

  @override
  String get addrBuilding => 'Building';

  @override
  String get addrFloor => 'Floor';

  @override
  String get addrApartment => 'Apartment';

  @override
  String get addrLandmark => 'Landmark';

  @override
  String get addrLandmarkHint => 'For example: next to the mosque';

  @override
  String get mapMap => 'Map';

  @override
  String get mapHere => 'Use current location';

  @override
  String get mapSearch => 'Search for an address or place';

  @override
  String get mapFind => 'Search';

  @override
  String get mapDrag => 'Drag the pin or tap the map to mark the exact place.';

  @override
  String get mapDenied =>
      'The browser does not allow the location. Turn it on in the site settings, or mark the place on the map.';

  @override
  String get mapFar =>
      'You are outside Egypt now. Mark the address on the map.';

  @override
  String get mapNone =>
      'That address was not found. Try the street and the city.';

  @override
  String get mapTrouble =>
      'The pictures of the map do not load now. Write the address in detail and it still works.';

  @override
  String get queueNow => 'It is your turn, please go in';

  @override
  String get queueWait => 'Your turn is at about';

  @override
  String get queueMin => 'min';

  @override
  String get queueAhead => 'ahead of you';

  @override
  String get queueServing => 'Now with the doctor: number';

  @override
  String get visitNew => 'New visit';

  @override
  String get visitFollowUp => 'Follow-up';

  @override
  String get visitToNew => 'Change to a new visit';

  @override
  String get visitToFollow => 'Change to a follow-up';

  @override
  String get mineRx => 'Prescriptions ready to order';

  @override
  String get mineRxHint =>
      'Order them from a pharmacy near you in one tap, delivered or picked up.';

  @override
  String get mineOrder => 'Order from a pharmacy';

  @override
  String get mineOrders => 'My latest orders';

  @override
  String get minePays => 'My latest payments';

  @override
  String get mineNone => 'Nothing yet';

  @override
  String get eviSources => 'Sources';

  @override
  String get eviConfidenceHigh => 'High confidence';

  @override
  String get eviConfidenceMedium => 'Medium confidence';

  @override
  String get eviConfidenceLow => 'Low confidence, check it yourself';

  @override
  String get eviKindDrug => 'Medicine';

  @override
  String get eviKindInteraction => 'Interaction';

  @override
  String get eviKindTriage => 'Symptom guide';

  @override
  String get eviKindAlternative => 'Substitute';

  @override
  String get errPayStateInvalid =>
      'This payment has changed. Refresh the page to see where it is now.';

  @override
  String get errPayReferenceUsed =>
      'This transaction number was used before. Check it and enter the number of the new transfer.';

  @override
  String get errPayMethodUnavailable =>
      'This way to pay is not available now. Choose another one; your booking or cart is kept.';

  @override
  String get errStillWorking =>
      'This request is still being worked on. Wait a minute, then press the same button again.';

  @override
  String get errPayGatewayUnresolved =>
      'The payment company has not confirmed yet. Do not pay again; we will tell you as soon as we know.';

  @override
  String get errOrderNotAvailable =>
      'This pharmacy cannot take the order now. Try another pharmacy or pick it up yourself.';

  @override
  String get errOrderOutOfStock =>
      'There is not enough in stock. Lower the quantity or choose another pharmacy.';

  @override
  String get errOrderStateInvalid =>
      'This is not possible at this stage of the order.';

  @override
  String get errOrderCodBlocked =>
      'Cash on delivery is switched off for your account after refused orders. Pay with InstaPay or online.';

  @override
  String get authRolesSecretary => 'Secretary';

  @override
  String get authRolesPharmacyManager => 'Pharmacy manager';

  @override
  String get authRolesPharmacyStaff => 'Pharmacy staff';

  @override
  String get homeActOrder => 'Order medicines';

  @override
  String get homeActOrders => 'My orders';

  @override
  String get homeActPayments => 'My payments';

  @override
  String get homeActProfile => 'My details';

  @override
  String get apptPay => 'Pay for the visit';

  @override
  String get apptPaySee => 'Payment and receipt';

  @override
  String get apptKind => 'Kind of visit';

  @override
  String get rcpTitle => 'Digital receipt';

  @override
  String get rcpNo => 'Receipt number';

  @override
  String get rcpPrint => 'Print or save PDF';

  @override
  String get rcpScan => 'Scan the code to check that this receipt is genuine.';

  @override
  String get rcpSaved =>
      'Saved copy: the database cannot be reached right now.';

  @override
  String get rcpPayer => 'Paid by';

  @override
  String get rcpPayee => 'Paid to';

  @override
  String get rcpAt => 'Date';

  @override
  String get rcpMethod => 'Method';

  @override
  String get rcpVerify => 'Open the check page';

  @override
  String get payLeftTime => 'Time left';

  @override
  String get payYes => 'I am sure';

  @override
  String get payNo => 'No, go back';

  @override
  String get roleGeneral => 'General';

  @override
  String get appIcon => 'App icon for your role';

  @override
  String get appIconHint =>
      'Changes the icon on your home screen. The screen may need a few seconds to update.';

  @override
  String callNone(String number) {
    return 'This device cannot make calls. The number is $number.';
  }

  @override
  String get callCopy => 'Copy number';

  @override
  String get callCopied => 'Copied';

  @override
  String get callClose => 'Close';

  @override
  String get callAmbulance => 'Egyptian Ambulance, free and open day and night';

  @override
  String get callBody =>
      'This computer may have no phone app. Call this number from any phone.';

  @override
  String get ecCall => 'Call an ambulance: 123';

  @override
  String get ecNid => 'National ID';

  @override
  String get ecLive => 'Up to date';

  @override
  String get ecSaved => 'Saved on this device';

  @override
  String get ecQrOffline =>
      'Any phone camera reads this code, without internet';

  @override
  String get ecQrSigned =>
      'For the emergency team’s app: signed, cannot be forged';

  @override
  String get ecKeep => 'Keep the card on this device after I sign out';

  @override
  String get ecKeepNote =>
      'Only on your own phone. Whoever opens this device can then read the card.';

  @override
  String get ecEmpty => 'No card is saved on this device.';

  @override
  String get ecEmptyBody =>
      'Sign in once as a patient while online. The card is then saved here and opens without internet too.';

  @override
  String get ecSignIn => 'Sign in and open my card';

  @override
  String get ecNoDetails => 'The details of the card are not here yet.';

  @override
  String get ecNoDetailsBody =>
      'This does not mean that there are no allergies or illnesses. Open the card again when you are online.';

  @override
  String get ecRetry => 'Try again';

  @override
  String get errApptFollowUp =>
      'A follow-up needs a recent completed visit with the same doctor. You can book a new visit.';

  @override
  String fuOk(String until, int days, String exam) {
    return 'Available until $until ($days days left after your visit on $exam)';
  }

  @override
  String fuToday(String exam) {
    return 'Today is the last day for a follow-up (your visit was on $exam)';
  }

  @override
  String fuNone(int days) {
    return 'A follow-up needs a completed visit with the same doctor in the last $days days. You can book a new visit.';
  }

  @override
  String fuUsed(String exam) {
    return 'You have used the follow-up of your visit on $exam. You can book a new visit.';
  }

  @override
  String get fuPending =>
      'A follow-up opens after the visit itself. Your visit with this doctor is not finished yet.';

  @override
  String get fuNotOffered =>
      'This clinic offers no follow-up visits. You can book a new visit.';

  @override
  String get fuBookExam => 'Book a new visit';

  @override
  String get payInstapayLink => 'Pay in the InstaPay app';

  @override
  String get healthTitle => 'Measurements and labs';

  @override
  String get healthYes => 'Yes';

  @override
  String get homeActHealth => 'Pressure, sugar and labs';

  @override
  String get vitBp => 'Blood pressure';

  @override
  String get vitSugar => 'Blood sugar';

  @override
  String get vitHeart => 'Heart rate';

  @override
  String get vitOxygen => 'Oxygen';

  @override
  String get vitWeight => 'Weight';

  @override
  String get vitUnitBp => 'mmHg';

  @override
  String get vitUnitSugar => 'mg/dL';

  @override
  String get vitUnitHeart => 'per minute';

  @override
  String get vitUnitWeight => 'kg';

  @override
  String get vitUpper => 'Upper number';

  @override
  String get vitLower => 'Lower number';

  @override
  String get vitFasting => 'Fasting';

  @override
  String get vitAfterMeal => 'After a meal';

  @override
  String get vitRandom => 'Any time';

  @override
  String get vitLevelOk => 'Usual';

  @override
  String get vitLevelLow => 'Below usual';

  @override
  String get vitLevelHigh => 'Above usual';

  @override
  String get vitLevelUrgent => 'Act now';

  @override
  String get vitAdd => 'Write down a measurement';

  @override
  String get vitSave => 'Save measurement';

  @override
  String get vitSaved => 'Saved';

  @override
  String get vitBad =>
      'Check the number. For blood pressure the first number is the larger one.';

  @override
  String get vitUrgent =>
      'This number is dangerous. With chest pain, dizziness or trouble breathing, call the ambulance now. If you feel well, rest five minutes, measure again and call your doctor.';

  @override
  String get vitTrends => 'My measurements, 3 months';

  @override
  String get vitNone => 'No measurements yet. Write down the first one.';

  @override
  String get vitTable => 'All readings';

  @override
  String get vitRemove => 'Remove';

  @override
  String get vitRemoveAsk => 'Remove this measurement?';

  @override
  String get vitGeneral =>
      'These limits are general ones for adults and no diagnosis. Your doctor may set others for you.';

  @override
  String get labTitle => 'Lab reports';

  @override
  String get labName => 'Name of the test';

  @override
  String get labNameHint => 'Example: complete blood count';

  @override
  String get labNameFirst => 'Write the name of the test first.';

  @override
  String get labCamera => 'Take a picture';

  @override
  String get labGallery => 'From pictures';

  @override
  String get labPdf => 'PDF file';

  @override
  String get labFileHint =>
      'Up to 3 MB. Stored encrypted; only you and a doctor you allow can see it.';

  @override
  String get labTooBig => 'The file is larger than 3 MB.';

  @override
  String get labNone => 'No lab reports saved yet.';

  @override
  String get labOpen => 'Open the picture';

  @override
  String get labOpenPdf => 'Open it on the website';

  @override
  String get labExplain => 'Explain in plain words';

  @override
  String get labExplaining => 'Reading the report…';

  @override
  String get labRemoveAsk => 'Remove this report and its file?';

  @override
  String get labConsent =>
      'The file will be sent to an AI service to read it. Do you agree?';

  @override
  String get labNoAi =>
      'The reading service is not available right now. This is general advice; try again later.';

  @override
  String get labNotDoctor =>
      'This explanation is from AI, can be wrong and is no diagnosis. Show the report to a doctor.';

  @override
  String get devTitle => 'Devices signed in to your account';

  @override
  String get devHint =>
      'If you see a device that is not yours, sign it out and change your password.';

  @override
  String get devSeen => 'Last used';

  @override
  String get devHere => 'This device';

  @override
  String get devMore => 'Show the rest';

  @override
  String get devUnknown => 'Unknown device';

  @override
  String get devEnd => 'Sign out';

  @override
  String get devEndAsk =>
      'This device will need to sign in again. Are you sure?';

  @override
  String get devOthers => 'Sign out all other devices';

  @override
  String get devOthersAsk =>
      'Every device except this one is signed out. Are you sure?';

  @override
  String get devAll => 'Sign out everywhere, here too';

  @override
  String get devAllAsk =>
      'You are signed out here and everywhere else. Are you sure?';

  @override
  String get voiceTalk => 'Speak instead of typing';

  @override
  String get voiceStop => 'Stop';

  @override
  String get voiceListening => 'Listening… speak now';

  @override
  String get voiceRead => 'Read aloud';

  @override
  String get voiceQuiet => 'Stop reading';

  @override
  String get voiceBlocked =>
      'Allow the microphone in the settings of the phone, or type.';

  @override
  String get voiceSilence => 'I heard nothing. Move closer and try again.';

  @override
  String get voiceService =>
      'The voice service does not work on this device. Please type.';

  @override
  String get logVitals => 'viewed your measurements';

  @override
  String get logLabOpened => 'opened one of your lab reports';

  @override
  String get logWhy => 'Reason';

  @override
  String get whyUnconscious => 'unconscious';

  @override
  String get whyCannotSpeak => 'could not speak';

  @override
  String get whyConfused => 'confused';

  @override
  String get whyLanguage => 'language barrier';

  @override
  String get whyOther => 'another reason';
}
