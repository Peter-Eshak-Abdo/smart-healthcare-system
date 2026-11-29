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
  String get patientFaceHint => 'Turn your head slightly';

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
}
