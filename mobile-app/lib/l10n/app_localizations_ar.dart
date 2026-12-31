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
  String get authSecureBadge => 'دخول آمن';

  @override
  String get authShowcaseKicker => 'بطاقة الهوية الطبية الموحدة';

  @override
  String get authShowcaseTitle => 'دخول واحد لكل خدماتك الصحية';

  @override
  String get authShowcaseBody =>
      'روشتات موثّقة رقمياً، تنبيهات فورية لتعارض الأدوية، ووصول طوارئ آمن في ثواني.';

  @override
  String get authTrustEncrypted => 'تشفير طبي كامل';

  @override
  String get authTrustSigned => 'روشتات موقّعة رقمياً';

  @override
  String get authTrustAudit => 'سجل مراجعة لا يتعدّل';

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
  String get patientFaceHint =>
      'خلّي الموبايل في مستوى عينك، في نور كويس، ومن غير كمامة أو نضارة شمس';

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
  String get authForgotPassword => 'نسيت كلمة السر؟';

  @override
  String get authResetTitle => 'استرجاع كلمة السر';

  @override
  String get authResetBody =>
      'اكتب بريدك الإلكتروني وهنبعتلك لينك تعمل بيه كلمة سر جديدة.';

  @override
  String get authResetSend => 'ابعت اللينك';

  @override
  String get authResetSent =>
      'لو البريد ده مسجّل عندنا، هيوصلك لينك خلال دقايق. بص كمان في الرسائل غير المرغوبة (Spam).';

  @override
  String get authResetAgain => 'ابعت تاني';

  @override
  String get authBackToLogin => 'العودة لتسجيل الدخول';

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

  @override
  String get errWhatNow => 'تعمل إيه دلوقتي؟';

  @override
  String get errSupportDetails => 'تفاصيل للدعم الفني';

  @override
  String get errReference => 'رقم المرجع:';

  @override
  String get errCopy => 'انسخ';

  @override
  String get errCopied => 'اتنسخ';

  @override
  String get errActionRetry => 'جرّب تاني';

  @override
  String get errActionLogin => 'سجّل دخول';

  @override
  String get errActionRegister => 'اعمل حساب جديد';

  @override
  String get errActionHome => 'الصفحة الرئيسية';

  @override
  String get errActionWait => 'استنى دقيقة';

  @override
  String get errFieldRequired => 'مطلوب';

  @override
  String get errFieldTooShort => 'قصير أوي';

  @override
  String get errFieldTooLong => 'طويل أوي';

  @override
  String get errFieldInvalidFormat => 'مكتوب بشكل مش صحيح';

  @override
  String get errFieldMustAccept => 'لازم توافق عليه';

  @override
  String get errFieldInvalid => 'مش صحيح، راجعه';

  @override
  String get errDatabaseQuota => 'النظام وصل لحد الاستخدام اليومي';

  @override
  String get errEncryptionNotConfigured => 'إنشاء الحسابات متوقف مؤقتاً عندنا';

  @override
  String get errOfflineTitle => 'انت مش متصل بالإنترنت دلوقتي';

  @override
  String get errDobMismatch => 'تاريخ الميلاد مش مطابق للرقم القومي.';

  @override
  String get errServerTitle => 'حصلت مشكلة في السيرفر، جرّب تاني بعد شوية.';

  @override
  String get errUnreachableTitle =>
      'مش قادرين نوصل للسيرفر. اتأكد إن الـ backend شغال.';

  @override
  String get errForbiddenTitle => 'مش مسموح لك بالعملية دي.';

  @override
  String get errNotFoundTitle => 'البيانات المطلوبة مش موجودة.';

  @override
  String get errConflictTitle => 'البيانات دي متسجلة قبل كده.';

  @override
  String get errLicenseTitle => 'ترخيصك لسه متوثقش أو موقوف.';

  @override
  String get helpNetwork =>
      'اتأكد إن النت شغال (واي فاي أو باقة)، وبعدين دوس «جرّب تاني». البيانات اللي كتبتها لسه موجودة.';

  @override
  String get helpAuth => 'سجّل دخول تاني بنفس الإيميل وكلمة السر عشان تكمل.';

  @override
  String get helpForbidden =>
      'لو شايف إن ده غلط، كلّم مسؤول النظام في المنشأة بتاعتك.';

  @override
  String get helpValidation => 'صلّح الخانات اللي تحت وبعدين ابعت تاني.';

  @override
  String get helpConflict =>
      'البيانات دي اتسجلت قبل كده أو حد عدّلها. حدّث الصفحة وجرّب تاني.';

  @override
  String get helpNotFound =>
      'يمكن اللينك قديم أو البيانات اتشالت. ارجع للصفحة الرئيسية.';

  @override
  String get helpRateLimit =>
      'استنى دقيقة كده وبعدين جرّب تاني — ده لحماية حسابك.';

  @override
  String get helpMaintenance =>
      'إحنا عارفين بالمشكلة وبنصلحها. جرّب كمان شوية، وبياناتك في أمان.';

  @override
  String get helpServer =>
      'دي مشكلة عندنا مش عندك. جرّب تاني بعد شوية، ولو فضلت ابعت رقم المرجع للدعم الفني.';

  @override
  String get helpGeneric =>
      'جرّب تاني بعد شوية. لو المشكلة فضلت، ابعت رقم المرجع للدعم الفني.';

  @override
  String get helpOffline =>
      'أول ما النت يرجع تقدر تكمل من مكانك — البيانات اللي كتبتها لسه موجودة.';

  @override
  String get helpApiUnreachable =>
      'مش قادرين نوصل للسيرفر دلوقتي. اتأكد من النت وجرّب تاني — لو السيرفر كان نايم ممكن ياخد دقيقة لحد ما يصحى.';

  @override
  String get helpInvalidCredentials =>
      'راجع الإيميل، واتأكد إن الكيبورد إنجليزي وإن Caps Lock مقفول وانت بتكتب كلمة السر. لو لسه معملتش حساب، اعمل واحد جديد.';

  @override
  String get helpTooManyAttempts => 'استنى دقيقتين وبعدين جرّب تاني بهدوء.';

  @override
  String get helpEmailTaken =>
      'عندك حساب بالإيميل ده فعلاً — سجّل دخول بيه بدل ما تعمل حساب جديد.';

  @override
  String get helpPhoneTaken =>
      'رقم الموبايل ده مربوط بحساب تاني. سجّل دخول بالحساب ده أو استخدم رقم تاني.';

  @override
  String get helpNationalIdTaken =>
      'الرقم القومي ده مربوط بحساب موجود. سجّل دخول بالحساب ده، ولو مش انت كلّم الدعم الفني.';

  @override
  String get helpDobMismatch =>
      'الرقم القومي فيه تاريخ ميلادك. اتأكد إن تاريخ الميلاد اللي اخترته هو نفس اللي في البطاقة.';

  @override
  String get helpNationalIdInvalid =>
      'اكتب الـ 14 رقم زي ما هما في البطاقة، من غير مسافات أو شرط.';

  @override
  String get helpInvalidPhone => 'اكتب رقم موبايل مصري زي 01001234567.';

  @override
  String get helpWeakPassword =>
      'استخدم 8 حروف أو أكتر، والأحسن تخلط حروف وأرقام ورموز.';

  @override
  String get helpDatabaseQuota =>
      'خطة قاعدة البيانات المجانية ليها حد يومي واتخطيناه. بياناتك سليمة ومفيش حاجة اتمسحت. الحد بيتجدد كل يوم الساعة 10 الصبح بتوقيت القاهرة.';

  @override
  String get helpEncryption =>
      'ده إعداد ناقص عندنا في السيرفر ومالوش علاقة ببياناتك. مفيش حاجة اتسجلت، فتقدر تجرب تاني بعد شوية بنفس البيانات.';

  @override
  String get helpProfileMissing =>
      'الإيميل ده مش مربوط بحساب في SmartHealth. اعمل حساب جديد في أقل من دقيقة.';

  @override
  String get helpFirebaseNotConfigured =>
      'التطبيق ناقصه إعدادات تسجيل الدخول. بلّغ الدعم الفني.';

  @override
  String get helpSuspended => 'كلّم إدارة النظام عشان يراجعوا حالة حسابك.';

  @override
  String get helpLicense =>
      'الإدارة لازم توثّق ترخيصك الأول — هتقدر تدخل أول ما يتوثّق.';

  @override
  String get helpSessionEnded =>
      'الجلسة خلصت عشان أمان بياناتك. سجّل دخول تاني وكمّل.';

  @override
  String get statusHelp => 'محتاج مساعدة؟ كلّم مسؤول النظام في المنشأة بتاعتك.';

  @override
  String get statusEmergency => 'في حالة طوارئ اتصل بالإسعاف على 123 فوراً.';

  @override
  String get statusTipsTitle => 'جرّب حاجة من دول:';

  @override
  String get notFoundTitle => 'الصفحة دي مش موجودة';

  @override
  String get notFoundBody =>
      'يمكن اللينك اتكتب غلط، أو الصفحة اتنقلت لمكان تاني.';

  @override
  String get notFoundHome => 'الصفحة الرئيسية';

  @override
  String get notFoundLogin => 'تسجيل الدخول';

  @override
  String get offlineTitle => 'انت مش متصل بالإنترنت';

  @override
  String get offlineBody =>
      'مش قادرين نوصل لـ SmartHealth دلوقتي. أول ما الاتصال يرجع هنكمل من مكان ما وقفت.';

  @override
  String get offlineRetry => 'جرّب تاني';

  @override
  String get offlineChecking => 'بنحاول نتصل…';

  @override
  String get offlineBackOnline => 'النت رجع! بنكمّل…';

  @override
  String get errorPageTitle => 'حصلت مشكلة مش متوقعة';

  @override
  String get errorPageBody => 'دي غلطة عندنا مش عندك، وبياناتك في أمان.';

  @override
  String get legalBack => 'رجوع لإنشاء الحساب';

  @override
  String get legalUpdated => 'آخر تحديث: 29 ديسمبر 2026';

  @override
  String get legalDraftNote =>
      'نسخة مبدئية ضمن مشروع تخرج. لازم تتراجع مع مستشار قانوني قبل أي إطلاق تجاري.';

  @override
  String get legalReadTerms => 'شروط الاستخدام';

  @override
  String get legalReadPrivacy => 'سياسة الخصوصية';

  @override
  String get legalAcceptPrefix => 'قريت ووافقت على';

  @override
  String get legalAnd => 'و';

  @override
  String get legalTermsTitle => 'شروط الاستخدام';

  @override
  String get legalTermsIntro =>
      'الشروط دي بتنظم استخدامك لمنصة SmartHealth (التطبيق والموقع). باستخدامك للمنصة انت موافق عليها.';

  @override
  String get legalPrivacyTitle => 'سياسة الخصوصية';

  @override
  String get legalPrivacyIntro =>
      'خصوصية بياناتك الطبية أهم حاجة عندنا. هنا بنشرح ببساطة إحنا بنجمع إيه، وليه، ومين يقدر يشوفه.';

  @override
  String get notFoundTip1 => 'راجع اللينك في شريط العنوان';

  @override
  String get notFoundTip2 => 'ارجع للصفحة الرئيسية وابدأ من هناك';

  @override
  String get notFoundTip3 =>
      'لو وصلت هنا من زرار جوه التطبيق، بلّغنا عشان نصلحه';

  @override
  String get offlineTip1 => 'اتأكد إن الواي فاي أو باقة الموبايل شغالة';

  @override
  String get offlineTip2 => 'اقفل وضع الطيران لو كان مفتوح';

  @override
  String get offlineTip3 => 'قرّب من الراوتر أو جرّب شبكة تانية';

  @override
  String get legalTermsS1H => '1. المنصة دي إيه؟';

  @override
  String get legalTermsS1P =>
      'SmartHealth منصة بتجمع ملفك الطبي في مكان واحد وتسهّل الروشتات الإلكترونية والوصول لبياناتك في الطوارئ. هي أداة مساعدة ومش بديل عن الطبيب.';

  @override
  String get legalTermsS2H => '2. مش للطوارئ';

  @override
  String get legalTermsS2P =>
      'لو عندك حالة طارئة اتصل بالإسعاف على 123 فوراً. متستناش رد من التطبيق أو من المساعد الذكي.';

  @override
  String get legalTermsS3H => '3. المساعد الذكي';

  @override
  String get legalTermsS3P =>
      'المساعد بيدّيك معلومات عامة وتوجيه، ومش تشخيص ولا علاج. أي قرار طبي لازم يكون مع طبيب.';

  @override
  String get legalTermsS4H => '4. حسابك';

  @override
  String get legalTermsS4P =>
      'انت مسؤول عن صحة بياناتك وعن سرية كلمة السر. لو حد استخدم حسابك من غير إذنك بلّغ الإدارة فوراً.';

  @override
  String get legalTermsS5H => '5. الطاقم الطبي';

  @override
  String get legalTermsS5P =>
      'حسابات الأطباء والصيادلة والمسعفين بتتفعل بعد توثيق ترخيص مزاولة المهنة، وبيستخدموا المنصة في حدود عملهم المهني بس، وكل وصول لبياناتك بيتسجل.';

  @override
  String get legalTermsS6H => '6. الروشتات';

  @override
  String get legalTermsS6P =>
      'الروشتة الإلكترونية موقّعة رقمياً ومينفعش تتعدل. الصيدلي بيتحقق منها قبل الصرف، والروشتة الملغية أو المنتهية مينفعش تتصرف.';

  @override
  String get legalTermsS7H => '7. الاستخدام المسموح';

  @override
  String get legalTermsS7P =>
      'ممنوع تحاول تخترق المنصة، أو تستخدم بيانات حد تاني، أو تدخل بيانات غلط عن قصد.';

  @override
  String get legalTermsS8H => '8. التعديلات';

  @override
  String get legalTermsS8P =>
      'ممكن نحدّث الشروط دي، وهنبلّغك بأي تغيير مهم قبل ما يطبق.';

  @override
  String get legalPrivacyS1H => '1. بنجمع إيه؟';

  @override
  String get legalPrivacyS1P =>
      'بيانات الحساب (الاسم والإيميل والموبايل)، والرقم القومي وتاريخ الميلاد، والبيانات الطبية اللي انت أو طبيبك بتسجلوها: فصيلة الدم والحساسيات والأمراض المزمنة والزيارات والروشتات، وجهات الاتصال في الطوارئ.';

  @override
  String get legalPrivacyS2H => '2. ليه؟';

  @override
  String get legalPrivacyS2P =>
      'عشان نعرض ملفك الطبي ليك، ونسمح للطبيب يكتب روشتة آمنة (بنكشف التداخلات الدوائية والحساسية)، ونسهّل الصرف في الصيدلية، ونساعد الإسعاف ينقذك في الطوارئ.';

  @override
  String get legalPrivacyS3H => '3. مين يقدر يشوف بياناتك؟';

  @override
  String get legalPrivacyS3P =>
      'انت بس. الطبيب بيشوف ملفك لما تدّيله كود مشاركة أو لما يبدأ كشف انت حاجزه معاه، ولمدة محدودة. الصيدلي بيشوف الروشتة اللي بيصرفها بس. المسعف في الطوارئ بيشوف «ملف الطوارئ» بس (فصيلة الدم والحساسيات والأمراض المزمنة والأدوية الحالية وجهات الاتصال) وكل وصول بيتسجل وبيتبعتلك إشعار.';

  @override
  String get legalPrivacyS4H => '4. إزاي بنحميها؟';

  @override
  String get legalPrivacyS4P =>
      'البيانات الحساسة متشفرة، والدخول بصلاحيات حسب الدور، وكل عملية بتتسجل في سجل مراجعة ميتعدلش. مبنبيعش بياناتك ومبنشاركهاش لأغراض تسويقية.';

  @override
  String get legalPrivacyS5H => '5. المساعد الذكي';

  @override
  String get legalPrivacyS5P =>
      'مفيش حاجة بتروح لخدمة ذكاء اصطناعي غير لما توافق. لو وافقت على المساعد، خدمة خارجية ممكن تكون برّه مصر بترد على أسئلتك وتشرح روشتاتك وتلخّص ملفك لدكتورك، بعد ما نشيل اسمك وأرقامك. صور الماسح الذكي ليها موافقة لوحدها لأن الصورة بتتبعت زي ما هي. تقدر تسحب الموافقتين في أي وقت من إعدادات الأمان. الأعراض الخطيرة بتتعامل عندنا وبتحولك للطوارئ فوراً.';

  @override
  String get legalPrivacyS6H => '6. حقوقك';

  @override
  String get legalPrivacyS6P =>
      'من حقك تشوف بياناتك وتصححها، وتلغي إذن أي طبيب في أي وقت، وتشوف سجل مين دخل على ملفك. طلبات المسح بتتنفذ في حدود القوانين اللي بتلزم بالاحتفاظ بالسجلات الطبية.';

  @override
  String get legalPrivacyS7H => '7. القانون';

  @override
  String get legalPrivacyS7P =>
      'بنبني النظام على مبادئ قانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020. ده مشروع تخرج ومعندوش ترخيص من مركز حماية البيانات، فمتدخلش بيانات مرضى حقيقية.';

  @override
  String get legalPrivacyS8H => '8. التواصل';

  @override
  String get legalPrivacyS8P =>
      'لأي سؤال أو طلب بخصوص بياناتك كلّم إدارة المنصة أو مسؤول النظام في المنشأة الطبية.';

  @override
  String get patientCriticalTitle => 'معلوماتي الطبية المهمة';

  @override
  String get patientAllergies => 'الحساسية';

  @override
  String get patientNoAllergies => 'مفيش حساسية متسجلة';

  @override
  String get patientChronic => 'أمراض مزمنة';

  @override
  String get patientNoChronic => 'مفيش أمراض مزمنة متسجلة';

  @override
  String get patientMeds => 'الأدوية الحالية';

  @override
  String get patientNoMeds => 'مفيش أدوية حالية';

  @override
  String get patientUntil => 'لحد';

  @override
  String get severityMild => 'بسيطة';

  @override
  String get severityModerate => 'متوسطة';

  @override
  String get severitySevere => 'شديدة';

  @override
  String get severityAnaphylaxis => 'خطيرة جداً (تأق)';

  @override
  String get patientShareTitle => 'شارك ملفك مع دكتور';

  @override
  String get patientShareBody =>
      'اطلع كود من 6 أرقام واديه للدكتور. الكود بيشتغل مرة واحدة لمدة 15 دقيقة، وتقدر تلغي الإذن في أي وقت.';

  @override
  String get patientShareCodeLabel => 'الكود بتاعك';

  @override
  String get patientShareValidUntil => 'صالح لحد';

  @override
  String get patientRxTitle => 'روشتاتي';

  @override
  String get patientNoRx =>
      'لسه مفيش روشتات. أول ما الدكتور يكتبلك روشتة هتظهر هنا على طول.';

  @override
  String get rxStatusPending => 'جديدة — لسه متصرفتش';

  @override
  String get rxStatusPartial => 'اتصرفت جزئياً';

  @override
  String get rxStatusDispensed => 'اتصرفت بالكامل';

  @override
  String get rxStatusCancelled => 'اتلغت';

  @override
  String get rxStatusExpired => 'انتهت صلاحيتها';

  @override
  String get rxBy => 'كتبها';

  @override
  String get rxItemsLeft => 'أصناف لسه متصرفتش';

  @override
  String get rxDetails => 'التفاصيل';

  @override
  String get rxExplain => 'شرح ذكي';

  @override
  String get rxDispensedQty => 'اتصرف';

  @override
  String get rxRemainingQty => 'باقي';

  @override
  String get rxPickupTitle => 'كود صرف الروشتة';

  @override
  String get rxPickupHint => 'ورّي الكود ده للصيدلي. صالح لفترة قصيرة بس.';

  @override
  String get rxDispensedAt => 'اتصرفت من';

  @override
  String get patientDoctorsTitle => 'الدكاترة اللي ليهم صلاحية على ملفك';

  @override
  String get patientNoDoctors => 'مفيش دكتور ليه صلاحية دلوقتي.';

  @override
  String get grantScopeRead => 'قراءة بس';

  @override
  String get grantScopeReadWrite => 'قراءة وكتابة';

  @override
  String get grantUntil => 'الإذن لحد';

  @override
  String get revokeConfirmTitle => 'تلغي الصلاحية؟';

  @override
  String get revokeConfirmBody =>
      'الدكتور مش هيقدر يفتح ملفك تاني إلا بكود جديد منك.';

  @override
  String get revokeConfirmYes => 'أيوه، الغي';

  @override
  String get patientAccessLogTitle => 'مين فتح ملفي';

  @override
  String get patientNoAccessLog => 'لسه محدش فتح ملفك.';

  @override
  String get logRecordRead => 'فتح ملفك الطبي';

  @override
  String get logShareRedeemed => 'استخدم كود المشاركة بتاعك';

  @override
  String get logShareCreated => 'طلعت كود مشاركة';

  @override
  String get logEmergencyOpened => 'فتح طوارئ — الإسعاف وصل لملف الطوارئ بتاعك';

  @override
  String get logEmergencyRead => 'شاف ملف الطوارئ بتاعك';

  @override
  String get logRxIssued => 'كتبلك روشتة جديدة';

  @override
  String get logRxDispensed => 'صرفلك روشتة';

  @override
  String get logRxVerified => 'اتحقق من روشتة';

  @override
  String get logRxCancelled => 'لغى روشتة';

  @override
  String get logConsent => 'حدّثت موافقاتك';

  @override
  String get logOther => 'نشاط على حسابك';

  @override
  String get stepUpTitle => 'أكّد إنه انت';

  @override
  String get stepUpBody =>
      'عشان نحمي ملفك، اكتب كلمة السر قبل ما نكمل الخطوة دي.';

  @override
  String get stepUpConfirm => 'تأكيد';

  @override
  String get stepUpReason => 'أكّد إنه انت عشان تكمل';

  @override
  String get commonCancel => 'إلغاء';

  @override
  String get commonClose => 'اقفل';

  @override
  String get assistantConsentTitle => 'قبل ما تبدأ مع المساعد الذكي';

  @override
  String get assistantConsentBody =>
      'المساعد بيدّيك معلومات عامة ومش بيشخّص ولا بيكتب علاج، ولو الأعراض خطيرة هيحوّلك للطوارئ فوراً (123). لو وافقت، خدمة ذكاء اصطناعي خارجية ممكن تكون برّه مصر هترد على أسئلتك وتشرح روشتاتك وتلخّص ملفك لدكتورك، بعد ما نشيل اسمك وأرقامك. تقدر توقف ده في أي وقت من إعدادات الأمان.';

  @override
  String get assistantConsentAccept => 'موافق، ابدأ';

  @override
  String get contactRelationship => 'صلة القرابة';

  @override
  String get relSpouse => 'الزوج / الزوجة';

  @override
  String get relParent => 'أحد الوالدين';

  @override
  String get relFather => 'الأب';

  @override
  String get relMother => 'الأم';

  @override
  String get relSibling => 'أخ / أخت';

  @override
  String get relChild => 'ابن / بنت';

  @override
  String get relRelative => 'قريب';

  @override
  String get relFriend => 'صديق';

  @override
  String get relGuardian => 'ولي أمر';

  @override
  String get relOther => 'حد تاني';

  @override
  String get contactPhoneHint => '01001234567';

  @override
  String get contactShareWithEr => 'الإسعاف يقدر يكلمه في الطوارئ';

  @override
  String get contactAdd => 'أضف جهة اتصال';

  @override
  String get contactNone =>
      'لسه مضفتش حد. ضيف شخص قريب منك عشان الإسعاف يقدر يكلمه لو حصلك حاجة.';

  @override
  String get contactDeleteTitle => 'تمسح جهة الاتصال دي؟';

  @override
  String get contactDeleteYes => 'أيوه، امسح';

  @override
  String get contactPriority => 'الأولوية';

  @override
  String get contactAdded => 'اتضافت جهة الاتصال';

  @override
  String get historyEmpty =>
      'لسه مفيش زيارات متسجلة. أول ما تزور دكتور على SmartHealth هتلاقيها هنا.';

  @override
  String get historyRxCount => 'عدد الروشتات';

  @override
  String get sexMale => 'ذكر';

  @override
  String get sexFemale => 'أنثى';

  @override
  String get patientFaceConsent =>
      'لما تكمّل، أنت موافق إن SmartHealth تحفظ قالب محمي لوشك عشان فريق الطوارئ يتعرف عليك. تقدر تمسحه في أي وقت.';

  @override
  String get patientFacePoseStraight => 'بص للكاميرا على طول';

  @override
  String get patientFacePoseLeft => 'لِف راسك شمال';

  @override
  String get patientFacePoseRight => 'لِف راسك يمين';

  @override
  String get patientFaceChecking => 'بنراجع الصور…';

  @override
  String get patientFaceHintCloser => 'قرّب من الكاميرا.';

  @override
  String get patientFaceHintLight => 'الإضاءة ضعيفة. روح مكان نوره أحسن.';

  @override
  String get patientFaceHintGlare => 'النور قوي زيادة. ابعد عن النور المباشر.';

  @override
  String get patientFaceHintStill => 'الصورة مهزوزة. اثبت شوية.';

  @override
  String get erReasonUnconscious => 'فاقد الوعي';

  @override
  String get erReasonUnableToCommunicate => 'مش قادر يتواصل';

  @override
  String get erReasonAltered => 'وعيه مش طبيعي';

  @override
  String get erReasonLanguage => 'حاجز لغة';

  @override
  String get erReasonOther => 'سبب تاني';

  @override
  String get apptTitle => 'الحجوزات';

  @override
  String get medTitle => 'أدويتي';

  @override
  String get apptMine => 'حجوزاتي';

  @override
  String get apptNone => 'مفيش حجوزات قادمة.';

  @override
  String get apptPast => 'حجوزات سابقة';

  @override
  String get apptBook => 'احجز عند دكتور';

  @override
  String get apptSearch => 'اسم الدكتور أو العيادة أو التخصص';

  @override
  String get apptSpecialty => 'التخصص';

  @override
  String get apptGovernorate => 'المحافظة';

  @override
  String get apptAll => 'الكل';

  @override
  String get apptNoDoctors => 'مفيش دكتور مطابق للبحث.';

  @override
  String apptFee(String fee) {
    return '$fee جنيه';
  }

  @override
  String get apptChoose => 'اختار الميعاد';

  @override
  String get apptNoSlots => 'مفيش مواعيد فاضية الأسبوع ده.';

  @override
  String get apptEarlier => 'قبل كده';

  @override
  String get apptLater => 'بعد كده';

  @override
  String get apptReason => 'سبب الزيارة (اختياري)';

  @override
  String get apptShare =>
      'اسمح للدكتور ده يفتح ملفي الطبي 24 ساعة، من وقت ما الكشف يبدأ.';

  @override
  String get apptConfirm => 'أكّد الحجز';

  @override
  String get apptBack => 'رجوع';

  @override
  String get apptBooked => 'تم الحجز. هنفكّرك قبلها بساعتين.';

  @override
  String get apptMoved => 'ميعادك اتغير.';

  @override
  String get apptCancel => 'إلغاء';

  @override
  String get apptCancelConfirm => 'أيوه، الغيه';

  @override
  String get apptKeep => 'خليه';

  @override
  String get apptMove => 'غيّر الميعاد';

  @override
  String get apptCheckIn => 'أنا وصلت';

  @override
  String apptQueue(String n) {
    return 'رقمك $n';
  }

  @override
  String apptAhead(int n) {
    String _temp0 = intl.Intl.pluralLogic(
      n,
      locale: localeName,
      other: 'قدامك #',
      two: 'قدامك اتنين',
      one: 'قدامك واحد',
      zero: 'الدور عليك',
    );
    return '$_temp0';
  }

  @override
  String get apptStatusBooked => 'محجوز';

  @override
  String get apptStatusCheckedIn => 'في الانتظار';

  @override
  String get apptStatusInConsultation => 'عند الدكتور';

  @override
  String get apptStatusCompleted => 'تم الكشف';

  @override
  String get apptStatusCancelled => 'ملغي';

  @override
  String get apptStatusNoShow => 'محضرتش';

  @override
  String get medToday => 'جرعات النهارده';

  @override
  String get medNoDoses => 'مفيش جرعات النهارده.';

  @override
  String get medTaken => 'أخدتها';

  @override
  String get medSkip => 'مش هاخدها';

  @override
  String get medUndo => 'تراجع';

  @override
  String get medStatusDue => 'ميعادها';

  @override
  String get medStatusTaken => 'اتاخدت';

  @override
  String get medStatusSkipped => 'متاخدتش';

  @override
  String get medStatusMissed => 'متسجلتش';

  @override
  String get medMine => 'مواعيد الدواء';

  @override
  String get medNoSchedules =>
      'مفيش مواعيد لسه. بتتضاف لوحدها لما الصيدلية تصرف روشتتك.';

  @override
  String get medAdd => 'ضيف ميعاد دواء';

  @override
  String get medName => 'اسم الدواء';

  @override
  String get medDose => 'الجرعة';

  @override
  String get medDosePlaceholder => 'قرص بعد الأكل';

  @override
  String get medTimes => 'المواعيد';

  @override
  String get medAddTime => 'ضيف ميعاد';

  @override
  String medRemoveTime(String time) {
    return 'امسح $time';
  }

  @override
  String get medUntil => 'لحد يوم (اختياري)';

  @override
  String get medSave => 'احفظ';

  @override
  String get medPause => 'وقّف';

  @override
  String get medResume => 'كمّل';

  @override
  String get medDelete => 'امسح';

  @override
  String get medFromRx => 'من روشتتك';

  @override
  String medEnds(String date) {
    return 'لحد $date';
  }

  @override
  String get medPrices => 'أسعار الأدوية والبدايل';

  @override
  String get medSearch => 'اسم الدواء بالعربي أو الإنجليزي';

  @override
  String get medNoResults => 'مفيش دواء بالاسم ده.';

  @override
  String medPrice(String price) {
    return '$price جنيه';
  }

  @override
  String get medNoPrice => 'السعر مش معروف';

  @override
  String get medOffMarket => 'مش متوفر في السوق';

  @override
  String get medNeedsRx => 'بروشتة بس';

  @override
  String get medAlternatives => 'اعرض البدايل';

  @override
  String get medNoAlternatives => 'مفيش منتج بنفس المادة والتركيز والشكل.';

  @override
  String medPriceNote(String date) {
    return 'الأسعار الرسمية بتاريخ $date. السعر المطبوع على العلبة هو المعتمد.';
  }

  @override
  String get medSwapNote =>
      'البدايل بنفس المادة الفعالة والتركيز والشكل. اسأل الصيدلي قبل ما تغيّر.';

  @override
  String get apptCancelTitle => 'تلغي الحجز ده؟';

  @override
  String get errApptSlotTaken =>
      'حد تاني لسه حاجز الميعاد ده. اختار ميعاد غيره.';

  @override
  String get errApptPatientConflict => 'عندك حجز تاني في نفس الوقت.';

  @override
  String get errApptNotAvailable => 'الميعاد ده مش متاح. اختار ميعاد غيره.';

  @override
  String get errApptLimitReached =>
      'عندك 5 حجوزات قادمة. الغي واحد عشان تحجز تاني.';

  @override
  String get errApptStateInvalid => 'مش ممكن تعمل كده في المرحلة دي من الحجز.';

  @override
  String get aiDataTitle => 'الذكاء الاصطناعي وبياناتي';

  @override
  String get aiDataHint =>
      'لو وافقت على المساعد الذكي أو الماسح الذكي، أسئلتك وروشتاتك وصورك ممكن تروح لخدمة ذكاء اصطناعي خارجية. تقدر توقف ده في أي وقت. فحوصات الأمان ونصايح الطوارئ هتفضل شغالة.';

  @override
  String get aiDataStop => 'وقّف إرسال بياناتي للذكاء الاصطناعي';

  @override
  String get aiDataStopped =>
      'تمام. مفيش حاجة هتتبعت تاني غير لما توافق من جديد.';

  @override
  String get allergyAdd => 'أضف حساسية';

  @override
  String get allergyName => 'بتتحسس من إيه؟';

  @override
  String get allergyPlaceholder => 'مثلاً: بنسلين، فول سوداني';

  @override
  String get allergySeverity => 'درجتها';

  @override
  String get allergyReaction => 'بيحصل إيه؟ (اختياري)';

  @override
  String get inboxTitle => 'الإشعارات';

  @override
  String get inboxEmpty =>
      'مفيش إشعارات لسه. رسايل الحجز والروشتات والأمان هتظهر هنا.';

  @override
  String get inboxReadAll => 'علّم الكل مقروء';

  @override
  String get inboxOpen => 'افتح';

  @override
  String get inboxUnread => 'جديد';

  @override
  String get pushOffer =>
      'خلّي الموبايل ينبّهك حتى والتطبيق مقفول. الرسالة عمرها ما فيها اسم أو دوا أو تشخيص.';

  @override
  String get pushTurnOn => 'شغّل التنبيهات';

  @override
  String get pushBlocked =>
      'التنبيهات مقفولة من إعدادات الجهاز. افتحها من هناك عشان توصلك.';

  @override
  String get scannerNoCamera =>
      'الكاميرا مش متاحة. اسمح بيها من إعدادات المتصفح أو الموبايل، أو اكتب الكود بإيدك.';

  @override
  String get showPassword => 'اظهر كلمة السر';

  @override
  String get hidePassword => 'اخفي كلمة السر';

  @override
  String get authOpenPortal => 'افتح بوابة الويب';
}
