// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Arabic (`ar`).
class AppLocalizationsAr extends AppLocalizations {
  AppLocalizationsAr([String locale = 'ar']) : super(locale);

  @override
  String get appName => 'سمارت هيلث';

  @override
  String get appTagline => 'هوية واحدة. ملف واحد. أمان كامل.';

  @override
  String get navCommonLanguage => 'English';

  @override
  String get navCommonBack => 'رجوع';

  @override
  String get navCommonRetry => 'جرّب تاني';

  @override
  String get navCommonCancel => 'إلغاء';

  @override
  String get navCommonSave => 'احفظ';

  @override
  String get navCommonLogout => 'تسجيل الخروج';

  @override
  String get navCommonTheme => 'غيّر المظهر (فاتح/غامق)';

  @override
  String get authLoginTitle => 'أهلاً بيك في سمارت هيلث';

  @override
  String get authPhoneOrEmail => 'البريد الإلكتروني أو رقم الموبايل';

  @override
  String get authPassword => 'كلمة السر';

  @override
  String get authSignInBtn => 'دخول';

  @override
  String get authOfflineCardBtn => 'افتح كارت الطوارئ بدون نت';

  @override
  String get modePatient => 'المريض';

  @override
  String get modeParamedic => 'الإسعاف والطوارئ';

  @override
  String get modePharmacist => 'الصيدلي';

  @override
  String get tabHome => 'الرئيسية';

  @override
  String get tabHistory => 'السجل';

  @override
  String get tabAssistant => 'المساعد';

  @override
  String get tabProfile => 'ملفي';

  @override
  String get patientGenerateCode => 'اعمل كود مشاركة للدكتور';

  @override
  String get patientCodeValidity =>
      'الكود شغال لمدة 15 دقيقة وبيفتح قراءة وكتابة.';

  @override
  String get patientRevokeGrant => 'اقفل الإذن';

  @override
  String get patientFaceBanner =>
      'فعّل بصمة الوش عشان الإسعاف يوصلك في الطوارئ';

  @override
  String get patientFaceEnrolCta => 'سجّل بصمة الوش';

  @override
  String get patientFaceHint => 'حرّك راسك يمين بسيط';

  @override
  String get patientActiveRx => 'الروشتات الفعّالة';

  @override
  String get patientShowQr => 'ورّي الصيدلي الكود';

  @override
  String get patientEmergencyContacts => 'جهات اتصال الطوارئ';

  @override
  String get patientLargeFont => 'تكبير الخط (سهولة القراءة)';

  @override
  String get patientHistoryAll => 'الكل';

  @override
  String get patientHistoryVisits => 'زيارات';

  @override
  String get patientHistoryDiagnoses => 'تشخيصات';

  @override
  String get patientHistoryMeds => 'أدوية';

  @override
  String get patientRestrictedToggle => 'إخفاء عن الدكتور (مقيد)';

  @override
  String get assistantTitle => 'المساعد الطبي الذكي';

  @override
  String get assistantDisclaimer =>
      'ده توجيه مبدئي ومش تشخيص طبي. لو الأعراض زادت روح لأقرب دكتور.';

  @override
  String get assistantPlaceholder => 'احكيلي حاسس بإيه النهارده...';

  @override
  String get assistantSend => 'ابعت';

  @override
  String get assistantRecommendedSpecialty => 'التخصص المقترح';

  @override
  String get emergencyTakeoverTitle => 'حالة طارئة — اتصل بالإسعاف 123 فوراً';

  @override
  String get emergencyCall123 => 'اتصل بـ 123 دلوقتي';

  @override
  String get emergencyOfflineCardTitle => 'كارت الطوارئ الطبي';

  @override
  String get emergencyOfflineNotice =>
      'مفيش نت — البيانات دي من آخر مزامنة محفوظة مشفّرة';

  @override
  String get erModeFace => 'مسح الوجه (AI)';

  @override
  String get erModeQr => 'كارت الطوارئ QR';

  @override
  String get erModeId => 'الرقم القومي';

  @override
  String get erScanButton => 'مسح فوري';

  @override
  String get erCloseSession => 'اقفل جلسة الطوارئ';

  @override
  String get erExtendSession => 'تمديد الجلسة';

  @override
  String get erCallContact => 'اتصل بجهة الطوارئ';

  @override
  String get erUnregisteredTitle => 'مريض غير مسجل — بروتوكول طوارئ سريع';

  @override
  String get erUnregisteredBody =>
      'مفيش ملف متسجل. استخدم الرقم القومي أو كمل الإسعاف الفوري.';

  @override
  String get rxVerifyScan => 'امسح كود الروشتة SH1.';

  @override
  String get rxManualTitle => 'تحقق يدوي برقم الروشتة';

  @override
  String get rxTamperBlock => 'الروشتة دي مش سليمة — ماتصرفهاش';

  @override
  String get rxAlreadyDispensed => 'الروشتة اتصرفت بالكامل قبل كده';

  @override
  String get rxOfflineWarn => 'مفيش نت: الصرف بيحتاج اتصال مباشر بالسيرفر.';

  @override
  String get rxDispenseBtn => 'تأكيد الصرف';

  @override
  String get authDownloadAndroidApk => 'حمّل تطبيق الأندرويد (APK)';

  @override
  String get platformCameraUnavailable =>
      'الكاميرا مش متاحة على الجهاز ده. استخدم الرقم القومي أو افتح من الموبايل.';

  @override
  String get platformScannerUnavailable =>
      'ماسح QR المباشر مش متاح على النظام ده. اكتب كود الروشتة SH1. يدوي تحت.';

  @override
  String get authNoAccount => 'معندكش حساب؟';

  @override
  String get authCreateAccount => 'اعمل حساب جديد';

  @override
  String get authHaveAccount => 'عندك حساب؟ سجّل دخول';

  @override
  String get authEmail => 'البريد الإلكتروني';

  @override
  String get authRegisterTitle => 'إنشاء حساب جديد';

  @override
  String get authStepCredentials => 'بيانات الدخول';

  @override
  String get authStepPersonal => 'البيانات الشخصية';

  @override
  String get authAccountType => 'نوع الحساب';

  @override
  String get authRoleDoctor => 'طبيب';

  @override
  String get authFullName => 'الاسم بالكامل';

  @override
  String get authPhone => 'رقم الموبايل';

  @override
  String get authConfirmPassword => 'تأكيد كلمة السر';

  @override
  String get authNationalId => 'الرقم القومي (14 رقم)';

  @override
  String get authNationalIdOptional => 'الرقم القومي (اختياري)';

  @override
  String get authDateOfBirth => 'تاريخ الميلاد';

  @override
  String get authSex => 'النوع';

  @override
  String get authMale => 'ذكر';

  @override
  String get authFemale => 'أنثى';

  @override
  String get authBloodType => 'فصيلة الدم';

  @override
  String get authBloodUnknown => 'مش عارف';

  @override
  String get authLicenseNumber => 'رقم ترخيص مزاولة المهنة';

  @override
  String get authSpecialty => 'التخصص (اختياري)';

  @override
  String get authAcceptTerms => 'موافق على شروط الاستخدام وسياسة الخصوصية';

  @override
  String get authNext => 'التالي';

  @override
  String get authBack => 'السابق';

  @override
  String get authSubmitRegister => 'إنشاء الحساب';

  @override
  String get authErrRequired => 'الحقل ده مطلوب';

  @override
  String get authErrEmail => 'اكتب بريد إلكتروني صحيح';

  @override
  String get authErrPhone => 'اكتب رقم موبايل صحيح، مثلاً 01001234567';

  @override
  String get authErrPasswordShort => 'كلمة السر لازم تكون 8 حروف على الأقل';

  @override
  String get authErrPasswordMismatch => 'كلمة السر وتأكيدها مش زي بعض';

  @override
  String get authErrNationalId => 'الرقم القومي لازم يكون 14 رقم';

  @override
  String get authErrLicense => 'رقم الترخيص مطلوب للطاقم الطبي';

  @override
  String get authErrTerms => 'لازم توافق على الشروط الأول';

  @override
  String get authPendingTitle => 'حسابك قيد المراجعة';

  @override
  String get authPendingBody =>
      'استلمنا بيانات الترخيص بتاعتك. أول ما الإدارة توثّق الترخيص هتقدر تدخل على طول.';

  @override
  String get authCheckAgain => 'اتأكد تاني';

  @override
  String get authWebOnlyTitle => 'استخدم بوابة الويب';

  @override
  String get authWebOnlyBody =>
      'حسابات الأطباء والإدارة بتشتغل من بوابة الويب. افتحها من المتصفح وسجّل بنفس البيانات.';

  @override
  String get errInvalidCredentials => 'البريد الإلكتروني أو كلمة السر غلط.';

  @override
  String get errTooManyAttempts => 'محاولات كتير. استنى شوية وجرّب تاني.';

  @override
  String get errOffline => 'مفيش اتصال بالإنترنت أو السيرفر مش متاح.';

  @override
  String get errFirebaseNotConfigured =>
      'إعدادات Firebase مش موجودة في التطبيق (dart-define).';

  @override
  String get errEmailTaken =>
      'البريد الإلكتروني ده متسجل قبل كده. جرّب تسجّل دخول.';

  @override
  String get errPhoneTaken => 'رقم الموبايل ده متسجل قبل كده.';

  @override
  String get errNationalIdTaken => 'الرقم القومي ده متسجل لحساب تاني.';

  @override
  String get errNationalIdInvalid =>
      'الرقم القومي مش صحيح أو مش مطابق لتاريخ الميلاد.';

  @override
  String get errValidation => 'في بيانات ناقصة أو مش مظبوطة، راجعها.';

  @override
  String get errProfileMissing =>
      'الحساب ده مش متسجل عندنا. اعمل حساب جديد الأول.';

  @override
  String get errSuspended => 'الحساب ده موقوف. كلّم الإدارة.';

  @override
  String get errSessionEnded => 'الجلسة خلصت، سجّل دخول تاني.';

  @override
  String get errGeneric => 'حصلت مشكلة غير متوقعة، جرّب تاني.';

  @override
  String get onboardingTitle => 'كمّل بياناتك';

  @override
  String get onboardingSubmit => 'احفظ وكمّل';

  @override
  String get authDobFormatHint => 'مثال: 1999-01-31';

  @override
  String get erSelectCandidate => 'اختار';

  @override
  String get contactNameHint => 'اسم الشخص';

  @override
  String get rxScanHint => 'كود SH1 أو رقم الروشتة RX-...';

  @override
  String get rxPaperCodeHint => 'الكود المكتوب على الروشتة الورق (اختياري)';

  @override
  String get rxCounsellingGiven => 'شرحت للمريض طريقة الاستخدام';
}
