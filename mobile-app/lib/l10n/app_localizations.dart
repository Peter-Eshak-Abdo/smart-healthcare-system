import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_ar.dart';
import 'app_localizations_en.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('ar'),
    Locale('en'),
  ];

  /// No description provided for @appName.
  ///
  /// In ar, this message translates to:
  /// **'سمارت هيلث'**
  String get appName;

  /// No description provided for @appTagline.
  ///
  /// In ar, this message translates to:
  /// **'هوية واحدة. ملف واحد. أمان كامل.'**
  String get appTagline;

  /// No description provided for @navCommonLanguage.
  ///
  /// In ar, this message translates to:
  /// **'English'**
  String get navCommonLanguage;

  /// No description provided for @navCommonBack.
  ///
  /// In ar, this message translates to:
  /// **'رجوع'**
  String get navCommonBack;

  /// No description provided for @navCommonRetry.
  ///
  /// In ar, this message translates to:
  /// **'جرّب تاني'**
  String get navCommonRetry;

  /// No description provided for @navCommonCancel.
  ///
  /// In ar, this message translates to:
  /// **'إلغاء'**
  String get navCommonCancel;

  /// No description provided for @navCommonSave.
  ///
  /// In ar, this message translates to:
  /// **'احفظ'**
  String get navCommonSave;

  /// No description provided for @navCommonLogout.
  ///
  /// In ar, this message translates to:
  /// **'تسجيل الخروج'**
  String get navCommonLogout;

  /// No description provided for @navCommonTheme.
  ///
  /// In ar, this message translates to:
  /// **'غيّر المظهر (فاتح/غامق)'**
  String get navCommonTheme;

  /// No description provided for @authLoginTitle.
  ///
  /// In ar, this message translates to:
  /// **'أهلاً بيك في سمارت هيلث'**
  String get authLoginTitle;

  /// No description provided for @authPhoneOrEmail.
  ///
  /// In ar, this message translates to:
  /// **'البريد الإلكتروني أو رقم الموبايل'**
  String get authPhoneOrEmail;

  /// No description provided for @authPassword.
  ///
  /// In ar, this message translates to:
  /// **'كلمة السر'**
  String get authPassword;

  /// No description provided for @authSignInBtn.
  ///
  /// In ar, this message translates to:
  /// **'دخول'**
  String get authSignInBtn;

  /// No description provided for @authOfflineCardBtn.
  ///
  /// In ar, this message translates to:
  /// **'افتح كارت الطوارئ بدون نت'**
  String get authOfflineCardBtn;

  /// No description provided for @authSecureBadge.
  ///
  /// In ar, this message translates to:
  /// **'دخول آمن'**
  String get authSecureBadge;

  /// No description provided for @authShowcaseKicker.
  ///
  /// In ar, this message translates to:
  /// **'بطاقة الهوية الطبية الموحدة'**
  String get authShowcaseKicker;

  /// No description provided for @authShowcaseTitle.
  ///
  /// In ar, this message translates to:
  /// **'دخول واحد لكل خدماتك الصحية'**
  String get authShowcaseTitle;

  /// No description provided for @authShowcaseBody.
  ///
  /// In ar, this message translates to:
  /// **'روشتات موثّقة رقمياً، تنبيهات فورية لتعارض الأدوية، ووصول طوارئ آمن في ثواني.'**
  String get authShowcaseBody;

  /// No description provided for @authTrustEncrypted.
  ///
  /// In ar, this message translates to:
  /// **'تشفير طبي كامل'**
  String get authTrustEncrypted;

  /// No description provided for @authTrustSigned.
  ///
  /// In ar, this message translates to:
  /// **'روشتات موقّعة رقمياً'**
  String get authTrustSigned;

  /// No description provided for @authTrustAudit.
  ///
  /// In ar, this message translates to:
  /// **'سجل مراجعة لا يتعدّل'**
  String get authTrustAudit;

  /// No description provided for @modePatient.
  ///
  /// In ar, this message translates to:
  /// **'المريض'**
  String get modePatient;

  /// No description provided for @modeParamedic.
  ///
  /// In ar, this message translates to:
  /// **'الإسعاف والطوارئ'**
  String get modeParamedic;

  /// No description provided for @modePharmacist.
  ///
  /// In ar, this message translates to:
  /// **'الصيدلي'**
  String get modePharmacist;

  /// No description provided for @tabHome.
  ///
  /// In ar, this message translates to:
  /// **'الرئيسية'**
  String get tabHome;

  /// No description provided for @tabHistory.
  ///
  /// In ar, this message translates to:
  /// **'السجل'**
  String get tabHistory;

  /// No description provided for @tabAssistant.
  ///
  /// In ar, this message translates to:
  /// **'المساعد'**
  String get tabAssistant;

  /// No description provided for @tabProfile.
  ///
  /// In ar, this message translates to:
  /// **'ملفي'**
  String get tabProfile;

  /// No description provided for @patientGenerateCode.
  ///
  /// In ar, this message translates to:
  /// **'اعمل كود مشاركة للدكتور'**
  String get patientGenerateCode;

  /// No description provided for @patientCodeValidity.
  ///
  /// In ar, this message translates to:
  /// **'الكود شغال لمدة 15 دقيقة وبيفتح قراءة وكتابة.'**
  String get patientCodeValidity;

  /// No description provided for @patientRevokeGrant.
  ///
  /// In ar, this message translates to:
  /// **'اقفل الإذن'**
  String get patientRevokeGrant;

  /// No description provided for @patientFaceBanner.
  ///
  /// In ar, this message translates to:
  /// **'فعّل بصمة الوش عشان الإسعاف يوصلك في الطوارئ'**
  String get patientFaceBanner;

  /// No description provided for @patientFaceEnrolCta.
  ///
  /// In ar, this message translates to:
  /// **'سجّل بصمة الوش'**
  String get patientFaceEnrolCta;

  /// No description provided for @patientFaceHint.
  ///
  /// In ar, this message translates to:
  /// **'خلّي الموبايل في مستوى عينك، في نور كويس، ومن غير كمامة أو نضارة شمس'**
  String get patientFaceHint;

  /// No description provided for @patientActiveRx.
  ///
  /// In ar, this message translates to:
  /// **'الروشتات الفعّالة'**
  String get patientActiveRx;

  /// No description provided for @patientShowQr.
  ///
  /// In ar, this message translates to:
  /// **'ورّي الصيدلي الكود'**
  String get patientShowQr;

  /// No description provided for @patientEmergencyContacts.
  ///
  /// In ar, this message translates to:
  /// **'جهات اتصال الطوارئ'**
  String get patientEmergencyContacts;

  /// No description provided for @patientLargeFont.
  ///
  /// In ar, this message translates to:
  /// **'تكبير الخط (سهولة القراءة)'**
  String get patientLargeFont;

  /// No description provided for @patientHistoryAll.
  ///
  /// In ar, this message translates to:
  /// **'الكل'**
  String get patientHistoryAll;

  /// No description provided for @patientHistoryVisits.
  ///
  /// In ar, this message translates to:
  /// **'زيارات'**
  String get patientHistoryVisits;

  /// No description provided for @patientHistoryDiagnoses.
  ///
  /// In ar, this message translates to:
  /// **'تشخيصات'**
  String get patientHistoryDiagnoses;

  /// No description provided for @patientHistoryMeds.
  ///
  /// In ar, this message translates to:
  /// **'أدوية'**
  String get patientHistoryMeds;

  /// No description provided for @patientRestrictedToggle.
  ///
  /// In ar, this message translates to:
  /// **'إخفاء عن الدكتور (مقيد)'**
  String get patientRestrictedToggle;

  /// No description provided for @assistantTitle.
  ///
  /// In ar, this message translates to:
  /// **'المساعد الطبي الذكي'**
  String get assistantTitle;

  /// No description provided for @assistantDisclaimer.
  ///
  /// In ar, this message translates to:
  /// **'ده توجيه مبدئي ومش تشخيص طبي. لو الأعراض زادت روح لأقرب دكتور.'**
  String get assistantDisclaimer;

  /// No description provided for @assistantPlaceholder.
  ///
  /// In ar, this message translates to:
  /// **'احكيلي حاسس بإيه النهارده...'**
  String get assistantPlaceholder;

  /// No description provided for @assistantSend.
  ///
  /// In ar, this message translates to:
  /// **'ابعت'**
  String get assistantSend;

  /// No description provided for @assistantRecommendedSpecialty.
  ///
  /// In ar, this message translates to:
  /// **'التخصص المقترح'**
  String get assistantRecommendedSpecialty;

  /// No description provided for @emergencyTakeoverTitle.
  ///
  /// In ar, this message translates to:
  /// **'حالة طارئة — اتصل بالإسعاف 123 فوراً'**
  String get emergencyTakeoverTitle;

  /// No description provided for @emergencyCall123.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بـ 123 دلوقتي'**
  String get emergencyCall123;

  /// No description provided for @emergencyOfflineCardTitle.
  ///
  /// In ar, this message translates to:
  /// **'كارت الطوارئ الطبي'**
  String get emergencyOfflineCardTitle;

  /// No description provided for @emergencyOfflineNotice.
  ///
  /// In ar, this message translates to:
  /// **'مفيش نت — البيانات دي من آخر مزامنة محفوظة مشفّرة'**
  String get emergencyOfflineNotice;

  /// No description provided for @erModeFace.
  ///
  /// In ar, this message translates to:
  /// **'مسح الوجه (AI)'**
  String get erModeFace;

  /// No description provided for @erModeQr.
  ///
  /// In ar, this message translates to:
  /// **'كارت الطوارئ QR'**
  String get erModeQr;

  /// No description provided for @erModeId.
  ///
  /// In ar, this message translates to:
  /// **'الرقم القومي'**
  String get erModeId;

  /// No description provided for @erScanButton.
  ///
  /// In ar, this message translates to:
  /// **'مسح فوري'**
  String get erScanButton;

  /// No description provided for @erCloseSession.
  ///
  /// In ar, this message translates to:
  /// **'اقفل جلسة الطوارئ'**
  String get erCloseSession;

  /// No description provided for @erExtendSession.
  ///
  /// In ar, this message translates to:
  /// **'تمديد الجلسة'**
  String get erExtendSession;

  /// No description provided for @erCallContact.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بجهة الطوارئ'**
  String get erCallContact;

  /// No description provided for @erUnregisteredTitle.
  ///
  /// In ar, this message translates to:
  /// **'مريض غير مسجل — بروتوكول طوارئ سريع'**
  String get erUnregisteredTitle;

  /// No description provided for @erUnregisteredBody.
  ///
  /// In ar, this message translates to:
  /// **'مفيش ملف متسجل. استخدم الرقم القومي أو كمل الإسعاف الفوري.'**
  String get erUnregisteredBody;

  /// No description provided for @rxVerifyScan.
  ///
  /// In ar, this message translates to:
  /// **'امسح كود الروشتة SH1.'**
  String get rxVerifyScan;

  /// No description provided for @rxManualTitle.
  ///
  /// In ar, this message translates to:
  /// **'تحقق يدوي برقم الروشتة'**
  String get rxManualTitle;

  /// No description provided for @rxTamperBlock.
  ///
  /// In ar, this message translates to:
  /// **'الروشتة دي مش سليمة — ماتصرفهاش'**
  String get rxTamperBlock;

  /// No description provided for @rxAlreadyDispensed.
  ///
  /// In ar, this message translates to:
  /// **'الروشتة اتصرفت بالكامل قبل كده'**
  String get rxAlreadyDispensed;

  /// No description provided for @rxOfflineWarn.
  ///
  /// In ar, this message translates to:
  /// **'مفيش نت: الصرف بيحتاج اتصال مباشر بالسيرفر.'**
  String get rxOfflineWarn;

  /// No description provided for @rxDispenseBtn.
  ///
  /// In ar, this message translates to:
  /// **'تأكيد الصرف'**
  String get rxDispenseBtn;

  /// No description provided for @authDownloadAndroidApk.
  ///
  /// In ar, this message translates to:
  /// **'حمّل تطبيق الأندرويد (APK)'**
  String get authDownloadAndroidApk;

  /// No description provided for @platformCameraUnavailable.
  ///
  /// In ar, this message translates to:
  /// **'الكاميرا مش متاحة على الجهاز ده. استخدم الرقم القومي أو افتح من الموبايل.'**
  String get platformCameraUnavailable;

  /// No description provided for @platformScannerUnavailable.
  ///
  /// In ar, this message translates to:
  /// **'ماسح QR المباشر مش متاح على النظام ده. اكتب كود الروشتة SH1. يدوي تحت.'**
  String get platformScannerUnavailable;

  /// No description provided for @authForgotPassword.
  ///
  /// In ar, this message translates to:
  /// **'نسيت كلمة السر؟'**
  String get authForgotPassword;

  /// No description provided for @authResetTitle.
  ///
  /// In ar, this message translates to:
  /// **'استرجاع كلمة السر'**
  String get authResetTitle;

  /// No description provided for @authResetBody.
  ///
  /// In ar, this message translates to:
  /// **'اكتب بريدك الإلكتروني وهنبعتلك لينك تعمل بيه كلمة سر جديدة.'**
  String get authResetBody;

  /// No description provided for @authResetSend.
  ///
  /// In ar, this message translates to:
  /// **'ابعت اللينك'**
  String get authResetSend;

  /// No description provided for @authResetSent.
  ///
  /// In ar, this message translates to:
  /// **'لو البريد ده مسجّل عندنا، هيوصلك لينك خلال دقايق. بص كمان في الرسائل غير المرغوبة (Spam).'**
  String get authResetSent;

  /// No description provided for @authResetAgain.
  ///
  /// In ar, this message translates to:
  /// **'ابعت تاني'**
  String get authResetAgain;

  /// No description provided for @authBackToLogin.
  ///
  /// In ar, this message translates to:
  /// **'العودة لتسجيل الدخول'**
  String get authBackToLogin;

  /// No description provided for @authNoAccount.
  ///
  /// In ar, this message translates to:
  /// **'معندكش حساب؟'**
  String get authNoAccount;

  /// No description provided for @authCreateAccount.
  ///
  /// In ar, this message translates to:
  /// **'اعمل حساب جديد'**
  String get authCreateAccount;

  /// No description provided for @authHaveAccount.
  ///
  /// In ar, this message translates to:
  /// **'عندك حساب؟ سجّل دخول'**
  String get authHaveAccount;

  /// No description provided for @authEmail.
  ///
  /// In ar, this message translates to:
  /// **'البريد الإلكتروني'**
  String get authEmail;

  /// No description provided for @authRegisterTitle.
  ///
  /// In ar, this message translates to:
  /// **'إنشاء حساب جديد'**
  String get authRegisterTitle;

  /// No description provided for @authStepCredentials.
  ///
  /// In ar, this message translates to:
  /// **'بيانات الدخول'**
  String get authStepCredentials;

  /// No description provided for @authStepPersonal.
  ///
  /// In ar, this message translates to:
  /// **'البيانات الشخصية'**
  String get authStepPersonal;

  /// No description provided for @authAccountType.
  ///
  /// In ar, this message translates to:
  /// **'نوع الحساب'**
  String get authAccountType;

  /// No description provided for @authRoleDoctor.
  ///
  /// In ar, this message translates to:
  /// **'طبيب'**
  String get authRoleDoctor;

  /// No description provided for @authFullName.
  ///
  /// In ar, this message translates to:
  /// **'الاسم بالكامل'**
  String get authFullName;

  /// No description provided for @authPhone.
  ///
  /// In ar, this message translates to:
  /// **'رقم الموبايل'**
  String get authPhone;

  /// No description provided for @authConfirmPassword.
  ///
  /// In ar, this message translates to:
  /// **'تأكيد كلمة السر'**
  String get authConfirmPassword;

  /// No description provided for @authNationalId.
  ///
  /// In ar, this message translates to:
  /// **'الرقم القومي (14 رقم)'**
  String get authNationalId;

  /// No description provided for @authNationalIdOptional.
  ///
  /// In ar, this message translates to:
  /// **'الرقم القومي (اختياري)'**
  String get authNationalIdOptional;

  /// No description provided for @authDateOfBirth.
  ///
  /// In ar, this message translates to:
  /// **'تاريخ الميلاد'**
  String get authDateOfBirth;

  /// No description provided for @authSex.
  ///
  /// In ar, this message translates to:
  /// **'النوع'**
  String get authSex;

  /// No description provided for @authMale.
  ///
  /// In ar, this message translates to:
  /// **'ذكر'**
  String get authMale;

  /// No description provided for @authFemale.
  ///
  /// In ar, this message translates to:
  /// **'أنثى'**
  String get authFemale;

  /// No description provided for @authBloodType.
  ///
  /// In ar, this message translates to:
  /// **'فصيلة الدم'**
  String get authBloodType;

  /// No description provided for @authBloodUnknown.
  ///
  /// In ar, this message translates to:
  /// **'مش عارف'**
  String get authBloodUnknown;

  /// No description provided for @authLicenseNumber.
  ///
  /// In ar, this message translates to:
  /// **'رقم ترخيص مزاولة المهنة'**
  String get authLicenseNumber;

  /// No description provided for @authSpecialty.
  ///
  /// In ar, this message translates to:
  /// **'التخصص (اختياري)'**
  String get authSpecialty;

  /// No description provided for @authAcceptTerms.
  ///
  /// In ar, this message translates to:
  /// **'موافق على شروط الاستخدام وسياسة الخصوصية'**
  String get authAcceptTerms;

  /// No description provided for @authNext.
  ///
  /// In ar, this message translates to:
  /// **'التالي'**
  String get authNext;

  /// No description provided for @authBack.
  ///
  /// In ar, this message translates to:
  /// **'السابق'**
  String get authBack;

  /// No description provided for @authSubmitRegister.
  ///
  /// In ar, this message translates to:
  /// **'إنشاء الحساب'**
  String get authSubmitRegister;

  /// No description provided for @authErrRequired.
  ///
  /// In ar, this message translates to:
  /// **'الحقل ده مطلوب'**
  String get authErrRequired;

  /// No description provided for @authErrEmail.
  ///
  /// In ar, this message translates to:
  /// **'اكتب بريد إلكتروني صحيح'**
  String get authErrEmail;

  /// No description provided for @authErrPhone.
  ///
  /// In ar, this message translates to:
  /// **'اكتب رقم موبايل صحيح، مثلاً 01001234567'**
  String get authErrPhone;

  /// No description provided for @authErrPasswordShort.
  ///
  /// In ar, this message translates to:
  /// **'كلمة السر لازم تكون 8 حروف على الأقل'**
  String get authErrPasswordShort;

  /// No description provided for @authErrPasswordMismatch.
  ///
  /// In ar, this message translates to:
  /// **'كلمة السر وتأكيدها مش زي بعض'**
  String get authErrPasswordMismatch;

  /// No description provided for @authErrNationalId.
  ///
  /// In ar, this message translates to:
  /// **'الرقم القومي لازم يكون 14 رقم'**
  String get authErrNationalId;

  /// No description provided for @authErrLicense.
  ///
  /// In ar, this message translates to:
  /// **'رقم الترخيص مطلوب للطاقم الطبي'**
  String get authErrLicense;

  /// No description provided for @authErrTerms.
  ///
  /// In ar, this message translates to:
  /// **'لازم توافق على الشروط الأول'**
  String get authErrTerms;

  /// No description provided for @authPendingTitle.
  ///
  /// In ar, this message translates to:
  /// **'حسابك قيد المراجعة'**
  String get authPendingTitle;

  /// No description provided for @authPendingBody.
  ///
  /// In ar, this message translates to:
  /// **'استلمنا بيانات الترخيص بتاعتك. أول ما الإدارة توثّق الترخيص هتقدر تدخل على طول.'**
  String get authPendingBody;

  /// No description provided for @authCheckAgain.
  ///
  /// In ar, this message translates to:
  /// **'اتأكد تاني'**
  String get authCheckAgain;

  /// No description provided for @authWebOnlyTitle.
  ///
  /// In ar, this message translates to:
  /// **'استخدم بوابة الويب'**
  String get authWebOnlyTitle;

  /// No description provided for @authWebOnlyBody.
  ///
  /// In ar, this message translates to:
  /// **'حسابات الأطباء والإدارة بتشتغل من بوابة الويب. افتحها من المتصفح وسجّل بنفس البيانات.'**
  String get authWebOnlyBody;

  /// No description provided for @errInvalidCredentials.
  ///
  /// In ar, this message translates to:
  /// **'البريد الإلكتروني أو كلمة السر غلط.'**
  String get errInvalidCredentials;

  /// No description provided for @errTooManyAttempts.
  ///
  /// In ar, this message translates to:
  /// **'محاولات كتير. استنى شوية وجرّب تاني.'**
  String get errTooManyAttempts;

  /// No description provided for @errOffline.
  ///
  /// In ar, this message translates to:
  /// **'مفيش اتصال بالإنترنت أو السيرفر مش متاح.'**
  String get errOffline;

  /// No description provided for @errFirebaseNotConfigured.
  ///
  /// In ar, this message translates to:
  /// **'إعدادات Firebase مش موجودة في التطبيق (dart-define).'**
  String get errFirebaseNotConfigured;

  /// No description provided for @errEmailTaken.
  ///
  /// In ar, this message translates to:
  /// **'البريد الإلكتروني ده متسجل قبل كده. جرّب تسجّل دخول.'**
  String get errEmailTaken;

  /// No description provided for @errPhoneTaken.
  ///
  /// In ar, this message translates to:
  /// **'رقم الموبايل ده متسجل قبل كده.'**
  String get errPhoneTaken;

  /// No description provided for @errNationalIdTaken.
  ///
  /// In ar, this message translates to:
  /// **'الرقم القومي ده متسجل لحساب تاني.'**
  String get errNationalIdTaken;

  /// No description provided for @errNationalIdInvalid.
  ///
  /// In ar, this message translates to:
  /// **'الرقم القومي مش صحيح أو مش مطابق لتاريخ الميلاد.'**
  String get errNationalIdInvalid;

  /// No description provided for @errValidation.
  ///
  /// In ar, this message translates to:
  /// **'في بيانات ناقصة أو مش مظبوطة، راجعها.'**
  String get errValidation;

  /// No description provided for @errProfileMissing.
  ///
  /// In ar, this message translates to:
  /// **'الحساب ده مش متسجل عندنا. اعمل حساب جديد الأول.'**
  String get errProfileMissing;

  /// No description provided for @errSuspended.
  ///
  /// In ar, this message translates to:
  /// **'الحساب ده موقوف. كلّم الإدارة.'**
  String get errSuspended;

  /// No description provided for @errSessionEnded.
  ///
  /// In ar, this message translates to:
  /// **'الجلسة خلصت، سجّل دخول تاني.'**
  String get errSessionEnded;

  /// No description provided for @errGeneric.
  ///
  /// In ar, this message translates to:
  /// **'حصلت مشكلة غير متوقعة، جرّب تاني.'**
  String get errGeneric;

  /// No description provided for @onboardingTitle.
  ///
  /// In ar, this message translates to:
  /// **'كمّل بياناتك'**
  String get onboardingTitle;

  /// No description provided for @onboardingSubmit.
  ///
  /// In ar, this message translates to:
  /// **'احفظ وكمّل'**
  String get onboardingSubmit;

  /// No description provided for @authDobFormatHint.
  ///
  /// In ar, this message translates to:
  /// **'مثال: 1999-01-31'**
  String get authDobFormatHint;

  /// No description provided for @erSelectCandidate.
  ///
  /// In ar, this message translates to:
  /// **'اختار'**
  String get erSelectCandidate;

  /// No description provided for @contactNameHint.
  ///
  /// In ar, this message translates to:
  /// **'اسم الشخص'**
  String get contactNameHint;

  /// No description provided for @rxScanHint.
  ///
  /// In ar, this message translates to:
  /// **'كود SH1 أو رقم الروشتة RX-...'**
  String get rxScanHint;

  /// No description provided for @rxPaperCodeHint.
  ///
  /// In ar, this message translates to:
  /// **'الكود المكتوب على الروشتة الورق (اختياري)'**
  String get rxPaperCodeHint;

  /// No description provided for @rxCounsellingGiven.
  ///
  /// In ar, this message translates to:
  /// **'شرحت للمريض طريقة الاستخدام'**
  String get rxCounsellingGiven;

  /// No description provided for @errWhatNow.
  ///
  /// In ar, this message translates to:
  /// **'تعمل إيه دلوقتي؟'**
  String get errWhatNow;

  /// No description provided for @errSupportDetails.
  ///
  /// In ar, this message translates to:
  /// **'تفاصيل للدعم الفني'**
  String get errSupportDetails;

  /// No description provided for @errReference.
  ///
  /// In ar, this message translates to:
  /// **'رقم المرجع:'**
  String get errReference;

  /// No description provided for @errCopy.
  ///
  /// In ar, this message translates to:
  /// **'انسخ'**
  String get errCopy;

  /// No description provided for @errCopied.
  ///
  /// In ar, this message translates to:
  /// **'اتنسخ'**
  String get errCopied;

  /// No description provided for @errActionRetry.
  ///
  /// In ar, this message translates to:
  /// **'جرّب تاني'**
  String get errActionRetry;

  /// No description provided for @errActionLogin.
  ///
  /// In ar, this message translates to:
  /// **'سجّل دخول'**
  String get errActionLogin;

  /// No description provided for @errActionRegister.
  ///
  /// In ar, this message translates to:
  /// **'اعمل حساب جديد'**
  String get errActionRegister;

  /// No description provided for @errActionHome.
  ///
  /// In ar, this message translates to:
  /// **'الصفحة الرئيسية'**
  String get errActionHome;

  /// No description provided for @errActionWait.
  ///
  /// In ar, this message translates to:
  /// **'استنى دقيقة'**
  String get errActionWait;

  /// No description provided for @errFieldRequired.
  ///
  /// In ar, this message translates to:
  /// **'مطلوب'**
  String get errFieldRequired;

  /// No description provided for @errFieldTooShort.
  ///
  /// In ar, this message translates to:
  /// **'قصير أوي'**
  String get errFieldTooShort;

  /// No description provided for @errFieldTooLong.
  ///
  /// In ar, this message translates to:
  /// **'طويل أوي'**
  String get errFieldTooLong;

  /// No description provided for @errFieldInvalidFormat.
  ///
  /// In ar, this message translates to:
  /// **'مكتوب بشكل مش صحيح'**
  String get errFieldInvalidFormat;

  /// No description provided for @errFieldMustAccept.
  ///
  /// In ar, this message translates to:
  /// **'لازم توافق عليه'**
  String get errFieldMustAccept;

  /// No description provided for @errFieldInvalid.
  ///
  /// In ar, this message translates to:
  /// **'مش صحيح، راجعه'**
  String get errFieldInvalid;

  /// No description provided for @errDatabaseQuota.
  ///
  /// In ar, this message translates to:
  /// **'النظام وصل لحد الاستخدام اليومي'**
  String get errDatabaseQuota;

  /// No description provided for @errEncryptionNotConfigured.
  ///
  /// In ar, this message translates to:
  /// **'إنشاء الحسابات متوقف مؤقتاً عندنا'**
  String get errEncryptionNotConfigured;

  /// No description provided for @errOfflineTitle.
  ///
  /// In ar, this message translates to:
  /// **'انت مش متصل بالإنترنت دلوقتي'**
  String get errOfflineTitle;

  /// No description provided for @errDobMismatch.
  ///
  /// In ar, this message translates to:
  /// **'تاريخ الميلاد مش مطابق للرقم القومي.'**
  String get errDobMismatch;

  /// No description provided for @errServerTitle.
  ///
  /// In ar, this message translates to:
  /// **'حصلت مشكلة في السيرفر، جرّب تاني بعد شوية.'**
  String get errServerTitle;

  /// No description provided for @errUnreachableTitle.
  ///
  /// In ar, this message translates to:
  /// **'مش قادرين نوصل للسيرفر. اتأكد إن الـ backend شغال.'**
  String get errUnreachableTitle;

  /// No description provided for @errForbiddenTitle.
  ///
  /// In ar, this message translates to:
  /// **'مش مسموح لك بالعملية دي.'**
  String get errForbiddenTitle;

  /// No description provided for @errNotFoundTitle.
  ///
  /// In ar, this message translates to:
  /// **'البيانات المطلوبة مش موجودة.'**
  String get errNotFoundTitle;

  /// No description provided for @errConflictTitle.
  ///
  /// In ar, this message translates to:
  /// **'البيانات دي متسجلة قبل كده.'**
  String get errConflictTitle;

  /// No description provided for @errLicenseTitle.
  ///
  /// In ar, this message translates to:
  /// **'ترخيصك لسه متوثقش أو موقوف.'**
  String get errLicenseTitle;

  /// No description provided for @helpNetwork.
  ///
  /// In ar, this message translates to:
  /// **'اتأكد إن النت شغال (واي فاي أو باقة)، وبعدين دوس «جرّب تاني». البيانات اللي كتبتها لسه موجودة.'**
  String get helpNetwork;

  /// No description provided for @helpAuth.
  ///
  /// In ar, this message translates to:
  /// **'سجّل دخول تاني بنفس الإيميل وكلمة السر عشان تكمل.'**
  String get helpAuth;

  /// No description provided for @helpForbidden.
  ///
  /// In ar, this message translates to:
  /// **'لو شايف إن ده غلط، كلّم مسؤول النظام في المنشأة بتاعتك.'**
  String get helpForbidden;

  /// No description provided for @helpValidation.
  ///
  /// In ar, this message translates to:
  /// **'صلّح الخانات اللي تحت وبعدين ابعت تاني.'**
  String get helpValidation;

  /// No description provided for @helpConflict.
  ///
  /// In ar, this message translates to:
  /// **'البيانات دي اتسجلت قبل كده أو حد عدّلها. حدّث الصفحة وجرّب تاني.'**
  String get helpConflict;

  /// No description provided for @helpNotFound.
  ///
  /// In ar, this message translates to:
  /// **'يمكن اللينك قديم أو البيانات اتشالت. ارجع للصفحة الرئيسية.'**
  String get helpNotFound;

  /// No description provided for @helpRateLimit.
  ///
  /// In ar, this message translates to:
  /// **'استنى دقيقة كده وبعدين جرّب تاني — ده لحماية حسابك.'**
  String get helpRateLimit;

  /// No description provided for @helpMaintenance.
  ///
  /// In ar, this message translates to:
  /// **'إحنا عارفين بالمشكلة وبنصلحها. جرّب كمان شوية، وبياناتك في أمان.'**
  String get helpMaintenance;

  /// No description provided for @helpServer.
  ///
  /// In ar, this message translates to:
  /// **'دي مشكلة عندنا مش عندك. جرّب تاني بعد شوية، ولو فضلت ابعت رقم المرجع للدعم الفني.'**
  String get helpServer;

  /// No description provided for @helpGeneric.
  ///
  /// In ar, this message translates to:
  /// **'جرّب تاني بعد شوية. لو المشكلة فضلت، ابعت رقم المرجع للدعم الفني.'**
  String get helpGeneric;

  /// No description provided for @helpOffline.
  ///
  /// In ar, this message translates to:
  /// **'أول ما النت يرجع تقدر تكمل من مكانك — البيانات اللي كتبتها لسه موجودة.'**
  String get helpOffline;

  /// No description provided for @helpApiUnreachable.
  ///
  /// In ar, this message translates to:
  /// **'مش قادرين نوصل للسيرفر دلوقتي. اتأكد من النت وجرّب تاني — لو السيرفر كان نايم ممكن ياخد دقيقة لحد ما يصحى.'**
  String get helpApiUnreachable;

  /// No description provided for @helpInvalidCredentials.
  ///
  /// In ar, this message translates to:
  /// **'راجع الإيميل، واتأكد إن الكيبورد إنجليزي وإن Caps Lock مقفول وانت بتكتب كلمة السر. لو لسه معملتش حساب، اعمل واحد جديد.'**
  String get helpInvalidCredentials;

  /// No description provided for @helpTooManyAttempts.
  ///
  /// In ar, this message translates to:
  /// **'استنى دقيقتين وبعدين جرّب تاني بهدوء.'**
  String get helpTooManyAttempts;

  /// No description provided for @helpEmailTaken.
  ///
  /// In ar, this message translates to:
  /// **'عندك حساب بالإيميل ده فعلاً — سجّل دخول بيه بدل ما تعمل حساب جديد.'**
  String get helpEmailTaken;

  /// No description provided for @helpPhoneTaken.
  ///
  /// In ar, this message translates to:
  /// **'رقم الموبايل ده مربوط بحساب تاني. سجّل دخول بالحساب ده أو استخدم رقم تاني.'**
  String get helpPhoneTaken;

  /// No description provided for @helpNationalIdTaken.
  ///
  /// In ar, this message translates to:
  /// **'الرقم القومي ده مربوط بحساب موجود. سجّل دخول بالحساب ده، ولو مش انت كلّم الدعم الفني.'**
  String get helpNationalIdTaken;

  /// No description provided for @helpDobMismatch.
  ///
  /// In ar, this message translates to:
  /// **'الرقم القومي فيه تاريخ ميلادك. اتأكد إن تاريخ الميلاد اللي اخترته هو نفس اللي في البطاقة.'**
  String get helpDobMismatch;

  /// No description provided for @helpNationalIdInvalid.
  ///
  /// In ar, this message translates to:
  /// **'اكتب الـ 14 رقم زي ما هما في البطاقة، من غير مسافات أو شرط.'**
  String get helpNationalIdInvalid;

  /// No description provided for @helpInvalidPhone.
  ///
  /// In ar, this message translates to:
  /// **'اكتب رقم موبايل مصري زي 01001234567.'**
  String get helpInvalidPhone;

  /// No description provided for @helpWeakPassword.
  ///
  /// In ar, this message translates to:
  /// **'استخدم 8 حروف أو أكتر، والأحسن تخلط حروف وأرقام ورموز.'**
  String get helpWeakPassword;

  /// No description provided for @helpDatabaseQuota.
  ///
  /// In ar, this message translates to:
  /// **'خطة قاعدة البيانات المجانية ليها حد يومي واتخطيناه. بياناتك سليمة ومفيش حاجة اتمسحت. الحد بيتجدد كل يوم الساعة 10 الصبح بتوقيت القاهرة.'**
  String get helpDatabaseQuota;

  /// No description provided for @helpEncryption.
  ///
  /// In ar, this message translates to:
  /// **'ده إعداد ناقص عندنا في السيرفر ومالوش علاقة ببياناتك. مفيش حاجة اتسجلت، فتقدر تجرب تاني بعد شوية بنفس البيانات.'**
  String get helpEncryption;

  /// No description provided for @helpProfileMissing.
  ///
  /// In ar, this message translates to:
  /// **'الإيميل ده مش مربوط بحساب في SmartHealth. اعمل حساب جديد في أقل من دقيقة.'**
  String get helpProfileMissing;

  /// No description provided for @helpFirebaseNotConfigured.
  ///
  /// In ar, this message translates to:
  /// **'التطبيق ناقصه إعدادات تسجيل الدخول. بلّغ الدعم الفني.'**
  String get helpFirebaseNotConfigured;

  /// No description provided for @helpSuspended.
  ///
  /// In ar, this message translates to:
  /// **'كلّم إدارة النظام عشان يراجعوا حالة حسابك.'**
  String get helpSuspended;

  /// No description provided for @helpLicense.
  ///
  /// In ar, this message translates to:
  /// **'الإدارة لازم توثّق ترخيصك الأول — هتقدر تدخل أول ما يتوثّق.'**
  String get helpLicense;

  /// No description provided for @helpSessionEnded.
  ///
  /// In ar, this message translates to:
  /// **'الجلسة خلصت عشان أمان بياناتك. سجّل دخول تاني وكمّل.'**
  String get helpSessionEnded;

  /// No description provided for @statusHelp.
  ///
  /// In ar, this message translates to:
  /// **'محتاج مساعدة؟ كلّم مسؤول النظام في المنشأة بتاعتك.'**
  String get statusHelp;

  /// No description provided for @statusEmergency.
  ///
  /// In ar, this message translates to:
  /// **'في حالة طوارئ اتصل بالإسعاف على 123 فوراً.'**
  String get statusEmergency;

  /// No description provided for @statusTipsTitle.
  ///
  /// In ar, this message translates to:
  /// **'جرّب حاجة من دول:'**
  String get statusTipsTitle;

  /// No description provided for @notFoundTitle.
  ///
  /// In ar, this message translates to:
  /// **'الصفحة دي مش موجودة'**
  String get notFoundTitle;

  /// No description provided for @notFoundBody.
  ///
  /// In ar, this message translates to:
  /// **'يمكن اللينك اتكتب غلط، أو الصفحة اتنقلت لمكان تاني.'**
  String get notFoundBody;

  /// No description provided for @notFoundHome.
  ///
  /// In ar, this message translates to:
  /// **'الصفحة الرئيسية'**
  String get notFoundHome;

  /// No description provided for @notFoundLogin.
  ///
  /// In ar, this message translates to:
  /// **'تسجيل الدخول'**
  String get notFoundLogin;

  /// No description provided for @offlineTitle.
  ///
  /// In ar, this message translates to:
  /// **'انت مش متصل بالإنترنت'**
  String get offlineTitle;

  /// No description provided for @offlineBody.
  ///
  /// In ar, this message translates to:
  /// **'مش قادرين نوصل لـ SmartHealth دلوقتي. أول ما الاتصال يرجع هنكمل من مكان ما وقفت.'**
  String get offlineBody;

  /// No description provided for @offlineRetry.
  ///
  /// In ar, this message translates to:
  /// **'جرّب تاني'**
  String get offlineRetry;

  /// No description provided for @offlineChecking.
  ///
  /// In ar, this message translates to:
  /// **'بنحاول نتصل…'**
  String get offlineChecking;

  /// No description provided for @offlineBackOnline.
  ///
  /// In ar, this message translates to:
  /// **'النت رجع! بنكمّل…'**
  String get offlineBackOnline;

  /// No description provided for @errorPageTitle.
  ///
  /// In ar, this message translates to:
  /// **'حصلت مشكلة مش متوقعة'**
  String get errorPageTitle;

  /// No description provided for @errorPageBody.
  ///
  /// In ar, this message translates to:
  /// **'دي غلطة عندنا مش عندك، وبياناتك في أمان.'**
  String get errorPageBody;

  /// No description provided for @legalBack.
  ///
  /// In ar, this message translates to:
  /// **'رجوع لإنشاء الحساب'**
  String get legalBack;

  /// No description provided for @legalUpdated.
  ///
  /// In ar, this message translates to:
  /// **'آخر تحديث: 29 ديسمبر 2026'**
  String get legalUpdated;

  /// No description provided for @legalDraftNote.
  ///
  /// In ar, this message translates to:
  /// **'نسخة مبدئية ضمن مشروع تخرج. لازم تتراجع مع مستشار قانوني قبل أي إطلاق تجاري.'**
  String get legalDraftNote;

  /// No description provided for @legalReadTerms.
  ///
  /// In ar, this message translates to:
  /// **'شروط الاستخدام'**
  String get legalReadTerms;

  /// No description provided for @legalReadPrivacy.
  ///
  /// In ar, this message translates to:
  /// **'سياسة الخصوصية'**
  String get legalReadPrivacy;

  /// No description provided for @legalAcceptPrefix.
  ///
  /// In ar, this message translates to:
  /// **'قريت ووافقت على'**
  String get legalAcceptPrefix;

  /// No description provided for @legalAnd.
  ///
  /// In ar, this message translates to:
  /// **'و'**
  String get legalAnd;

  /// No description provided for @legalTermsTitle.
  ///
  /// In ar, this message translates to:
  /// **'شروط الاستخدام'**
  String get legalTermsTitle;

  /// No description provided for @legalTermsIntro.
  ///
  /// In ar, this message translates to:
  /// **'الشروط دي بتنظم استخدامك لمنصة SmartHealth (التطبيق والموقع). باستخدامك للمنصة انت موافق عليها.'**
  String get legalTermsIntro;

  /// No description provided for @legalPrivacyTitle.
  ///
  /// In ar, this message translates to:
  /// **'سياسة الخصوصية'**
  String get legalPrivacyTitle;

  /// No description provided for @legalPrivacyIntro.
  ///
  /// In ar, this message translates to:
  /// **'خصوصية بياناتك الطبية أهم حاجة عندنا. هنا بنشرح ببساطة إحنا بنجمع إيه، وليه، ومين يقدر يشوفه.'**
  String get legalPrivacyIntro;

  /// No description provided for @notFoundTip1.
  ///
  /// In ar, this message translates to:
  /// **'راجع اللينك في شريط العنوان'**
  String get notFoundTip1;

  /// No description provided for @notFoundTip2.
  ///
  /// In ar, this message translates to:
  /// **'ارجع للصفحة الرئيسية وابدأ من هناك'**
  String get notFoundTip2;

  /// No description provided for @notFoundTip3.
  ///
  /// In ar, this message translates to:
  /// **'لو وصلت هنا من زرار جوه التطبيق، بلّغنا عشان نصلحه'**
  String get notFoundTip3;

  /// No description provided for @offlineTip1.
  ///
  /// In ar, this message translates to:
  /// **'اتأكد إن الواي فاي أو باقة الموبايل شغالة'**
  String get offlineTip1;

  /// No description provided for @offlineTip2.
  ///
  /// In ar, this message translates to:
  /// **'اقفل وضع الطيران لو كان مفتوح'**
  String get offlineTip2;

  /// No description provided for @offlineTip3.
  ///
  /// In ar, this message translates to:
  /// **'قرّب من الراوتر أو جرّب شبكة تانية'**
  String get offlineTip3;

  /// No description provided for @legalTermsS1H.
  ///
  /// In ar, this message translates to:
  /// **'1. المنصة دي إيه؟'**
  String get legalTermsS1H;

  /// No description provided for @legalTermsS1P.
  ///
  /// In ar, this message translates to:
  /// **'SmartHealth منصة بتجمع ملفك الطبي في مكان واحد وتسهّل الروشتات الإلكترونية والوصول لبياناتك في الطوارئ. هي أداة مساعدة ومش بديل عن الطبيب.'**
  String get legalTermsS1P;

  /// No description provided for @legalTermsS2H.
  ///
  /// In ar, this message translates to:
  /// **'2. مش للطوارئ'**
  String get legalTermsS2H;

  /// No description provided for @legalTermsS2P.
  ///
  /// In ar, this message translates to:
  /// **'لو عندك حالة طارئة اتصل بالإسعاف على 123 فوراً. متستناش رد من التطبيق أو من المساعد الذكي.'**
  String get legalTermsS2P;

  /// No description provided for @legalTermsS3H.
  ///
  /// In ar, this message translates to:
  /// **'3. المساعد الذكي'**
  String get legalTermsS3H;

  /// No description provided for @legalTermsS3P.
  ///
  /// In ar, this message translates to:
  /// **'المساعد بيدّيك معلومات عامة وتوجيه، ومش تشخيص ولا علاج. أي قرار طبي لازم يكون مع طبيب.'**
  String get legalTermsS3P;

  /// No description provided for @legalTermsS4H.
  ///
  /// In ar, this message translates to:
  /// **'4. حسابك'**
  String get legalTermsS4H;

  /// No description provided for @legalTermsS4P.
  ///
  /// In ar, this message translates to:
  /// **'انت مسؤول عن صحة بياناتك وعن سرية كلمة السر. لو حد استخدم حسابك من غير إذنك بلّغ الإدارة فوراً.'**
  String get legalTermsS4P;

  /// No description provided for @legalTermsS5H.
  ///
  /// In ar, this message translates to:
  /// **'5. الطاقم الطبي'**
  String get legalTermsS5H;

  /// No description provided for @legalTermsS5P.
  ///
  /// In ar, this message translates to:
  /// **'حسابات الأطباء والصيادلة والمسعفين بتتفعل بعد توثيق ترخيص مزاولة المهنة، وبيستخدموا المنصة في حدود عملهم المهني بس، وكل وصول لبياناتك بيتسجل.'**
  String get legalTermsS5P;

  /// No description provided for @legalTermsS6H.
  ///
  /// In ar, this message translates to:
  /// **'6. الروشتات'**
  String get legalTermsS6H;

  /// No description provided for @legalTermsS6P.
  ///
  /// In ar, this message translates to:
  /// **'الروشتة الإلكترونية موقّعة رقمياً ومينفعش تتعدل. الصيدلي بيتحقق منها قبل الصرف، والروشتة الملغية أو المنتهية مينفعش تتصرف.'**
  String get legalTermsS6P;

  /// No description provided for @legalTermsS7H.
  ///
  /// In ar, this message translates to:
  /// **'7. الاستخدام المسموح'**
  String get legalTermsS7H;

  /// No description provided for @legalTermsS7P.
  ///
  /// In ar, this message translates to:
  /// **'ممنوع تحاول تخترق المنصة، أو تستخدم بيانات حد تاني، أو تدخل بيانات غلط عن قصد.'**
  String get legalTermsS7P;

  /// No description provided for @legalTermsS8H.
  ///
  /// In ar, this message translates to:
  /// **'8. التعديلات'**
  String get legalTermsS8H;

  /// No description provided for @legalTermsS8P.
  ///
  /// In ar, this message translates to:
  /// **'ممكن نحدّث الشروط دي، وهنبلّغك بأي تغيير مهم قبل ما يطبق.'**
  String get legalTermsS8P;

  /// No description provided for @legalPrivacyS1H.
  ///
  /// In ar, this message translates to:
  /// **'1. بنجمع إيه؟'**
  String get legalPrivacyS1H;

  /// No description provided for @legalPrivacyS1P.
  ///
  /// In ar, this message translates to:
  /// **'بيانات الحساب (الاسم والإيميل والموبايل)، والرقم القومي وتاريخ الميلاد، والبيانات الطبية اللي انت أو طبيبك بتسجلوها: فصيلة الدم والحساسيات والأمراض المزمنة والزيارات والروشتات، وجهات الاتصال في الطوارئ.'**
  String get legalPrivacyS1P;

  /// No description provided for @legalPrivacyS2H.
  ///
  /// In ar, this message translates to:
  /// **'2. ليه؟'**
  String get legalPrivacyS2H;

  /// No description provided for @legalPrivacyS2P.
  ///
  /// In ar, this message translates to:
  /// **'عشان نعرض ملفك الطبي ليك، ونسمح للطبيب يكتب روشتة آمنة (بنكشف التداخلات الدوائية والحساسية)، ونسهّل الصرف في الصيدلية، ونساعد الإسعاف ينقذك في الطوارئ.'**
  String get legalPrivacyS2P;

  /// No description provided for @legalPrivacyS3H.
  ///
  /// In ar, this message translates to:
  /// **'3. مين يقدر يشوف بياناتك؟'**
  String get legalPrivacyS3H;

  /// No description provided for @legalPrivacyS3P.
  ///
  /// In ar, this message translates to:
  /// **'انت بس. الطبيب بيشوف ملفك لما تدّيله كود مشاركة أو لما يبدأ كشف انت حاجزه معاه، ولمدة محدودة. الصيدلي بيشوف الروشتة اللي بيصرفها بس. المسعف في الطوارئ بيشوف «ملف الطوارئ» بس (فصيلة الدم والحساسيات والأمراض المزمنة والأدوية الحالية وجهات الاتصال) وكل وصول بيتسجل وبيتبعتلك إشعار.'**
  String get legalPrivacyS3P;

  /// No description provided for @legalPrivacyS4H.
  ///
  /// In ar, this message translates to:
  /// **'4. إزاي بنحميها؟'**
  String get legalPrivacyS4H;

  /// No description provided for @legalPrivacyS4P.
  ///
  /// In ar, this message translates to:
  /// **'البيانات الحساسة متشفرة، والدخول بصلاحيات حسب الدور، وكل عملية بتتسجل في سجل مراجعة ميتعدلش. مبنبيعش بياناتك ومبنشاركهاش لأغراض تسويقية.'**
  String get legalPrivacyS4P;

  /// No description provided for @legalPrivacyS5H.
  ///
  /// In ar, this message translates to:
  /// **'5. المساعد الذكي'**
  String get legalPrivacyS5H;

  /// No description provided for @legalPrivacyS5P.
  ///
  /// In ar, this message translates to:
  /// **'مفيش حاجة بتروح لخدمة ذكاء اصطناعي غير لما توافق. لو وافقت على المساعد، خدمة خارجية ممكن تكون برّه مصر بترد على أسئلتك وتشرح روشتاتك وتلخّص ملفك لدكتورك، بعد ما نشيل اسمك وأرقامك. صور الماسح الذكي ليها موافقة لوحدها لأن الصورة بتتبعت زي ما هي. تقدر تسحب الموافقتين في أي وقت من إعدادات الأمان. الأعراض الخطيرة بتتعامل عندنا وبتحولك للطوارئ فوراً.'**
  String get legalPrivacyS5P;

  /// No description provided for @legalPrivacyS6H.
  ///
  /// In ar, this message translates to:
  /// **'6. حقوقك'**
  String get legalPrivacyS6H;

  /// No description provided for @legalPrivacyS6P.
  ///
  /// In ar, this message translates to:
  /// **'من حقك تشوف بياناتك وتصححها، وتلغي إذن أي طبيب في أي وقت، وتشوف سجل مين دخل على ملفك. طلبات المسح بتتنفذ في حدود القوانين اللي بتلزم بالاحتفاظ بالسجلات الطبية.'**
  String get legalPrivacyS6P;

  /// No description provided for @legalPrivacyS7H.
  ///
  /// In ar, this message translates to:
  /// **'7. القانون'**
  String get legalPrivacyS7H;

  /// No description provided for @legalPrivacyS7P.
  ///
  /// In ar, this message translates to:
  /// **'بنبني النظام على مبادئ قانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020. ده مشروع تخرج ومعندوش ترخيص من مركز حماية البيانات، فمتدخلش بيانات مرضى حقيقية.'**
  String get legalPrivacyS7P;

  /// No description provided for @legalPrivacyS8H.
  ///
  /// In ar, this message translates to:
  /// **'8. التواصل'**
  String get legalPrivacyS8H;

  /// No description provided for @legalPrivacyS8P.
  ///
  /// In ar, this message translates to:
  /// **'لأي سؤال أو طلب بخصوص بياناتك كلّم إدارة المنصة أو مسؤول النظام في المنشأة الطبية.'**
  String get legalPrivacyS8P;

  /// No description provided for @patientCriticalTitle.
  ///
  /// In ar, this message translates to:
  /// **'معلوماتي الطبية المهمة'**
  String get patientCriticalTitle;

  /// No description provided for @patientAllergies.
  ///
  /// In ar, this message translates to:
  /// **'الحساسية'**
  String get patientAllergies;

  /// No description provided for @patientNoAllergies.
  ///
  /// In ar, this message translates to:
  /// **'مفيش حساسية متسجلة'**
  String get patientNoAllergies;

  /// No description provided for @patientChronic.
  ///
  /// In ar, this message translates to:
  /// **'أمراض مزمنة'**
  String get patientChronic;

  /// No description provided for @patientNoChronic.
  ///
  /// In ar, this message translates to:
  /// **'مفيش أمراض مزمنة متسجلة'**
  String get patientNoChronic;

  /// No description provided for @patientMeds.
  ///
  /// In ar, this message translates to:
  /// **'الأدوية الحالية'**
  String get patientMeds;

  /// No description provided for @patientNoMeds.
  ///
  /// In ar, this message translates to:
  /// **'مفيش أدوية حالية'**
  String get patientNoMeds;

  /// No description provided for @patientUntil.
  ///
  /// In ar, this message translates to:
  /// **'لحد'**
  String get patientUntil;

  /// No description provided for @severityMild.
  ///
  /// In ar, this message translates to:
  /// **'بسيطة'**
  String get severityMild;

  /// No description provided for @severityModerate.
  ///
  /// In ar, this message translates to:
  /// **'متوسطة'**
  String get severityModerate;

  /// No description provided for @severitySevere.
  ///
  /// In ar, this message translates to:
  /// **'شديدة'**
  String get severitySevere;

  /// No description provided for @severityAnaphylaxis.
  ///
  /// In ar, this message translates to:
  /// **'خطيرة جداً (تأق)'**
  String get severityAnaphylaxis;

  /// No description provided for @patientShareTitle.
  ///
  /// In ar, this message translates to:
  /// **'شارك ملفك مع دكتور'**
  String get patientShareTitle;

  /// No description provided for @patientShareBody.
  ///
  /// In ar, this message translates to:
  /// **'اطلع كود من 6 أرقام واديه للدكتور. الكود بيشتغل مرة واحدة لمدة 15 دقيقة، وتقدر تلغي الإذن في أي وقت.'**
  String get patientShareBody;

  /// No description provided for @patientShareCodeLabel.
  ///
  /// In ar, this message translates to:
  /// **'الكود بتاعك'**
  String get patientShareCodeLabel;

  /// No description provided for @patientShareValidUntil.
  ///
  /// In ar, this message translates to:
  /// **'صالح لحد'**
  String get patientShareValidUntil;

  /// No description provided for @patientRxTitle.
  ///
  /// In ar, this message translates to:
  /// **'روشتاتي'**
  String get patientRxTitle;

  /// No description provided for @patientNoRx.
  ///
  /// In ar, this message translates to:
  /// **'لسه مفيش روشتات. أول ما الدكتور يكتبلك روشتة هتظهر هنا على طول.'**
  String get patientNoRx;

  /// No description provided for @rxStatusPending.
  ///
  /// In ar, this message translates to:
  /// **'جديدة — لسه متصرفتش'**
  String get rxStatusPending;

  /// No description provided for @rxStatusPartial.
  ///
  /// In ar, this message translates to:
  /// **'اتصرفت جزئياً'**
  String get rxStatusPartial;

  /// No description provided for @rxStatusDispensed.
  ///
  /// In ar, this message translates to:
  /// **'اتصرفت بالكامل'**
  String get rxStatusDispensed;

  /// No description provided for @rxStatusCancelled.
  ///
  /// In ar, this message translates to:
  /// **'اتلغت'**
  String get rxStatusCancelled;

  /// No description provided for @rxStatusExpired.
  ///
  /// In ar, this message translates to:
  /// **'انتهت صلاحيتها'**
  String get rxStatusExpired;

  /// No description provided for @rxBy.
  ///
  /// In ar, this message translates to:
  /// **'كتبها'**
  String get rxBy;

  /// No description provided for @rxItemsLeft.
  ///
  /// In ar, this message translates to:
  /// **'أصناف لسه متصرفتش'**
  String get rxItemsLeft;

  /// No description provided for @rxDetails.
  ///
  /// In ar, this message translates to:
  /// **'التفاصيل'**
  String get rxDetails;

  /// No description provided for @rxExplain.
  ///
  /// In ar, this message translates to:
  /// **'شرح ذكي'**
  String get rxExplain;

  /// No description provided for @rxDispensedQty.
  ///
  /// In ar, this message translates to:
  /// **'اتصرف'**
  String get rxDispensedQty;

  /// No description provided for @rxRemainingQty.
  ///
  /// In ar, this message translates to:
  /// **'باقي'**
  String get rxRemainingQty;

  /// No description provided for @rxPickupTitle.
  ///
  /// In ar, this message translates to:
  /// **'كود صرف الروشتة'**
  String get rxPickupTitle;

  /// No description provided for @rxPickupHint.
  ///
  /// In ar, this message translates to:
  /// **'ورّي الكود ده للصيدلي. صالح لفترة قصيرة بس.'**
  String get rxPickupHint;

  /// No description provided for @rxDispensedAt.
  ///
  /// In ar, this message translates to:
  /// **'اتصرفت من'**
  String get rxDispensedAt;

  /// No description provided for @patientDoctorsTitle.
  ///
  /// In ar, this message translates to:
  /// **'الدكاترة اللي ليهم صلاحية على ملفك'**
  String get patientDoctorsTitle;

  /// No description provided for @patientNoDoctors.
  ///
  /// In ar, this message translates to:
  /// **'مفيش دكتور ليه صلاحية دلوقتي.'**
  String get patientNoDoctors;

  /// No description provided for @grantScopeRead.
  ///
  /// In ar, this message translates to:
  /// **'قراءة بس'**
  String get grantScopeRead;

  /// No description provided for @grantScopeReadWrite.
  ///
  /// In ar, this message translates to:
  /// **'قراءة وكتابة'**
  String get grantScopeReadWrite;

  /// No description provided for @grantUntil.
  ///
  /// In ar, this message translates to:
  /// **'الإذن لحد'**
  String get grantUntil;

  /// No description provided for @revokeConfirmTitle.
  ///
  /// In ar, this message translates to:
  /// **'تلغي الصلاحية؟'**
  String get revokeConfirmTitle;

  /// No description provided for @revokeConfirmBody.
  ///
  /// In ar, this message translates to:
  /// **'الدكتور مش هيقدر يفتح ملفك تاني إلا بكود جديد منك.'**
  String get revokeConfirmBody;

  /// No description provided for @revokeConfirmYes.
  ///
  /// In ar, this message translates to:
  /// **'أيوه، الغي'**
  String get revokeConfirmYes;

  /// No description provided for @patientAccessLogTitle.
  ///
  /// In ar, this message translates to:
  /// **'مين فتح ملفي'**
  String get patientAccessLogTitle;

  /// No description provided for @patientNoAccessLog.
  ///
  /// In ar, this message translates to:
  /// **'لسه محدش فتح ملفك.'**
  String get patientNoAccessLog;

  /// No description provided for @logRecordRead.
  ///
  /// In ar, this message translates to:
  /// **'فتح ملفك الطبي'**
  String get logRecordRead;

  /// No description provided for @logShareRedeemed.
  ///
  /// In ar, this message translates to:
  /// **'استخدم كود المشاركة بتاعك'**
  String get logShareRedeemed;

  /// No description provided for @logShareCreated.
  ///
  /// In ar, this message translates to:
  /// **'طلعت كود مشاركة'**
  String get logShareCreated;

  /// No description provided for @logEmergencyOpened.
  ///
  /// In ar, this message translates to:
  /// **'فتح طوارئ — الإسعاف وصل لملف الطوارئ بتاعك'**
  String get logEmergencyOpened;

  /// No description provided for @logEmergencyRead.
  ///
  /// In ar, this message translates to:
  /// **'شاف ملف الطوارئ بتاعك'**
  String get logEmergencyRead;

  /// No description provided for @logRxIssued.
  ///
  /// In ar, this message translates to:
  /// **'كتبلك روشتة جديدة'**
  String get logRxIssued;

  /// No description provided for @logRxDispensed.
  ///
  /// In ar, this message translates to:
  /// **'صرفلك روشتة'**
  String get logRxDispensed;

  /// No description provided for @logRxVerified.
  ///
  /// In ar, this message translates to:
  /// **'اتحقق من روشتة'**
  String get logRxVerified;

  /// No description provided for @logRxCancelled.
  ///
  /// In ar, this message translates to:
  /// **'لغى روشتة'**
  String get logRxCancelled;

  /// No description provided for @logConsent.
  ///
  /// In ar, this message translates to:
  /// **'حدّثت موافقاتك'**
  String get logConsent;

  /// No description provided for @logOther.
  ///
  /// In ar, this message translates to:
  /// **'نشاط على حسابك'**
  String get logOther;

  /// No description provided for @stepUpTitle.
  ///
  /// In ar, this message translates to:
  /// **'أكّد إنه انت'**
  String get stepUpTitle;

  /// No description provided for @stepUpBody.
  ///
  /// In ar, this message translates to:
  /// **'عشان نحمي ملفك، اكتب كلمة السر قبل ما نكمل الخطوة دي.'**
  String get stepUpBody;

  /// No description provided for @stepUpConfirm.
  ///
  /// In ar, this message translates to:
  /// **'تأكيد'**
  String get stepUpConfirm;

  /// No description provided for @stepUpReason.
  ///
  /// In ar, this message translates to:
  /// **'أكّد إنه انت عشان تكمل'**
  String get stepUpReason;

  /// No description provided for @commonCancel.
  ///
  /// In ar, this message translates to:
  /// **'إلغاء'**
  String get commonCancel;

  /// No description provided for @commonClose.
  ///
  /// In ar, this message translates to:
  /// **'اقفل'**
  String get commonClose;

  /// No description provided for @assistantConsentTitle.
  ///
  /// In ar, this message translates to:
  /// **'قبل ما تبدأ مع المساعد الذكي'**
  String get assistantConsentTitle;

  /// No description provided for @assistantConsentBody.
  ///
  /// In ar, this message translates to:
  /// **'المساعد بيدّيك معلومات عامة ومش بيشخّص ولا بيكتب علاج، ولو الأعراض خطيرة هيحوّلك للطوارئ فوراً (123). لو وافقت، خدمة ذكاء اصطناعي خارجية ممكن تكون برّه مصر هترد على أسئلتك وتشرح روشتاتك وتلخّص ملفك لدكتورك، بعد ما نشيل اسمك وأرقامك. تقدر توقف ده في أي وقت من إعدادات الأمان.'**
  String get assistantConsentBody;

  /// No description provided for @assistantConsentAccept.
  ///
  /// In ar, this message translates to:
  /// **'موافق، ابدأ'**
  String get assistantConsentAccept;

  /// No description provided for @contactRelationship.
  ///
  /// In ar, this message translates to:
  /// **'صلة القرابة'**
  String get contactRelationship;

  /// No description provided for @relSpouse.
  ///
  /// In ar, this message translates to:
  /// **'الزوج / الزوجة'**
  String get relSpouse;

  /// No description provided for @relParent.
  ///
  /// In ar, this message translates to:
  /// **'أحد الوالدين'**
  String get relParent;

  /// No description provided for @relFather.
  ///
  /// In ar, this message translates to:
  /// **'الأب'**
  String get relFather;

  /// No description provided for @relMother.
  ///
  /// In ar, this message translates to:
  /// **'الأم'**
  String get relMother;

  /// No description provided for @relSibling.
  ///
  /// In ar, this message translates to:
  /// **'أخ / أخت'**
  String get relSibling;

  /// No description provided for @relChild.
  ///
  /// In ar, this message translates to:
  /// **'ابن / بنت'**
  String get relChild;

  /// No description provided for @relRelative.
  ///
  /// In ar, this message translates to:
  /// **'قريب'**
  String get relRelative;

  /// No description provided for @relFriend.
  ///
  /// In ar, this message translates to:
  /// **'صديق'**
  String get relFriend;

  /// No description provided for @relGuardian.
  ///
  /// In ar, this message translates to:
  /// **'ولي أمر'**
  String get relGuardian;

  /// No description provided for @relOther.
  ///
  /// In ar, this message translates to:
  /// **'حد تاني'**
  String get relOther;

  /// No description provided for @contactPhoneHint.
  ///
  /// In ar, this message translates to:
  /// **'01001234567'**
  String get contactPhoneHint;

  /// No description provided for @contactShareWithEr.
  ///
  /// In ar, this message translates to:
  /// **'الإسعاف يقدر يكلمه في الطوارئ'**
  String get contactShareWithEr;

  /// No description provided for @contactAdd.
  ///
  /// In ar, this message translates to:
  /// **'أضف جهة اتصال'**
  String get contactAdd;

  /// No description provided for @contactNone.
  ///
  /// In ar, this message translates to:
  /// **'لسه مضفتش حد. ضيف شخص قريب منك عشان الإسعاف يقدر يكلمه لو حصلك حاجة.'**
  String get contactNone;

  /// No description provided for @contactDeleteTitle.
  ///
  /// In ar, this message translates to:
  /// **'تمسح جهة الاتصال دي؟'**
  String get contactDeleteTitle;

  /// No description provided for @contactDeleteYes.
  ///
  /// In ar, this message translates to:
  /// **'أيوه، امسح'**
  String get contactDeleteYes;

  /// No description provided for @contactPriority.
  ///
  /// In ar, this message translates to:
  /// **'الأولوية'**
  String get contactPriority;

  /// No description provided for @contactAdded.
  ///
  /// In ar, this message translates to:
  /// **'اتضافت جهة الاتصال'**
  String get contactAdded;

  /// No description provided for @historyEmpty.
  ///
  /// In ar, this message translates to:
  /// **'لسه مفيش زيارات متسجلة. أول ما تزور دكتور على SmartHealth هتلاقيها هنا.'**
  String get historyEmpty;

  /// No description provided for @historyRxCount.
  ///
  /// In ar, this message translates to:
  /// **'عدد الروشتات'**
  String get historyRxCount;

  /// No description provided for @sexMale.
  ///
  /// In ar, this message translates to:
  /// **'ذكر'**
  String get sexMale;

  /// No description provided for @sexFemale.
  ///
  /// In ar, this message translates to:
  /// **'أنثى'**
  String get sexFemale;

  /// No description provided for @patientFaceConsent.
  ///
  /// In ar, this message translates to:
  /// **'لما تكمّل، أنت موافق إن SmartHealth تحفظ قالب محمي لوشك عشان فريق الطوارئ يتعرف عليك. تقدر تمسحه في أي وقت.'**
  String get patientFaceConsent;

  /// No description provided for @patientFacePoseStraight.
  ///
  /// In ar, this message translates to:
  /// **'بص للكاميرا على طول'**
  String get patientFacePoseStraight;

  /// No description provided for @patientFacePoseLeft.
  ///
  /// In ar, this message translates to:
  /// **'لِف راسك شمال'**
  String get patientFacePoseLeft;

  /// No description provided for @patientFacePoseRight.
  ///
  /// In ar, this message translates to:
  /// **'لِف راسك يمين'**
  String get patientFacePoseRight;

  /// No description provided for @patientFaceChecking.
  ///
  /// In ar, this message translates to:
  /// **'بنراجع الصور…'**
  String get patientFaceChecking;

  /// No description provided for @patientFaceHintCloser.
  ///
  /// In ar, this message translates to:
  /// **'قرّب من الكاميرا.'**
  String get patientFaceHintCloser;

  /// No description provided for @patientFaceHintLight.
  ///
  /// In ar, this message translates to:
  /// **'الإضاءة ضعيفة. روح مكان نوره أحسن.'**
  String get patientFaceHintLight;

  /// No description provided for @patientFaceHintGlare.
  ///
  /// In ar, this message translates to:
  /// **'النور قوي زيادة. ابعد عن النور المباشر.'**
  String get patientFaceHintGlare;

  /// No description provided for @patientFaceHintStill.
  ///
  /// In ar, this message translates to:
  /// **'الصورة مهزوزة. اثبت شوية.'**
  String get patientFaceHintStill;

  /// No description provided for @erReasonUnconscious.
  ///
  /// In ar, this message translates to:
  /// **'فاقد الوعي'**
  String get erReasonUnconscious;

  /// No description provided for @erReasonUnableToCommunicate.
  ///
  /// In ar, this message translates to:
  /// **'مش قادر يتواصل'**
  String get erReasonUnableToCommunicate;

  /// No description provided for @erReasonAltered.
  ///
  /// In ar, this message translates to:
  /// **'وعيه مش طبيعي'**
  String get erReasonAltered;

  /// No description provided for @erReasonLanguage.
  ///
  /// In ar, this message translates to:
  /// **'حاجز لغة'**
  String get erReasonLanguage;

  /// No description provided for @erReasonOther.
  ///
  /// In ar, this message translates to:
  /// **'سبب تاني'**
  String get erReasonOther;

  /// No description provided for @apptTitle.
  ///
  /// In ar, this message translates to:
  /// **'الحجوزات'**
  String get apptTitle;

  /// No description provided for @medTitle.
  ///
  /// In ar, this message translates to:
  /// **'أدويتي'**
  String get medTitle;

  /// No description provided for @apptMine.
  ///
  /// In ar, this message translates to:
  /// **'حجوزاتي'**
  String get apptMine;

  /// No description provided for @apptNone.
  ///
  /// In ar, this message translates to:
  /// **'مفيش حجوزات قادمة.'**
  String get apptNone;

  /// No description provided for @apptPast.
  ///
  /// In ar, this message translates to:
  /// **'حجوزات سابقة'**
  String get apptPast;

  /// No description provided for @apptBook.
  ///
  /// In ar, this message translates to:
  /// **'احجز عند دكتور'**
  String get apptBook;

  /// No description provided for @apptSearch.
  ///
  /// In ar, this message translates to:
  /// **'اسم الدكتور أو العيادة أو التخصص'**
  String get apptSearch;

  /// No description provided for @apptSpecialty.
  ///
  /// In ar, this message translates to:
  /// **'التخصص'**
  String get apptSpecialty;

  /// No description provided for @apptGovernorate.
  ///
  /// In ar, this message translates to:
  /// **'المحافظة'**
  String get apptGovernorate;

  /// No description provided for @apptAll.
  ///
  /// In ar, this message translates to:
  /// **'الكل'**
  String get apptAll;

  /// No description provided for @apptNoDoctors.
  ///
  /// In ar, this message translates to:
  /// **'مفيش دكتور مطابق للبحث.'**
  String get apptNoDoctors;

  /// No description provided for @apptFee.
  ///
  /// In ar, this message translates to:
  /// **'{fee} جنيه'**
  String apptFee(String fee);

  /// No description provided for @apptChoose.
  ///
  /// In ar, this message translates to:
  /// **'اختار الميعاد'**
  String get apptChoose;

  /// No description provided for @apptNoSlots.
  ///
  /// In ar, this message translates to:
  /// **'مفيش مواعيد فاضية الأسبوع ده.'**
  String get apptNoSlots;

  /// No description provided for @apptEarlier.
  ///
  /// In ar, this message translates to:
  /// **'قبل كده'**
  String get apptEarlier;

  /// No description provided for @apptLater.
  ///
  /// In ar, this message translates to:
  /// **'بعد كده'**
  String get apptLater;

  /// No description provided for @apptReason.
  ///
  /// In ar, this message translates to:
  /// **'سبب الزيارة (اختياري)'**
  String get apptReason;

  /// No description provided for @apptShare.
  ///
  /// In ar, this message translates to:
  /// **'اسمح للدكتور ده يفتح ملفي الطبي 24 ساعة، من وقت ما الكشف يبدأ.'**
  String get apptShare;

  /// No description provided for @apptConfirm.
  ///
  /// In ar, this message translates to:
  /// **'أكّد الحجز'**
  String get apptConfirm;

  /// No description provided for @apptBack.
  ///
  /// In ar, this message translates to:
  /// **'رجوع'**
  String get apptBack;

  /// No description provided for @apptBooked.
  ///
  /// In ar, this message translates to:
  /// **'تم الحجز. هنفكّرك قبلها بساعتين.'**
  String get apptBooked;

  /// No description provided for @apptMoved.
  ///
  /// In ar, this message translates to:
  /// **'ميعادك اتغير.'**
  String get apptMoved;

  /// No description provided for @apptCancel.
  ///
  /// In ar, this message translates to:
  /// **'إلغاء'**
  String get apptCancel;

  /// No description provided for @apptCancelConfirm.
  ///
  /// In ar, this message translates to:
  /// **'أيوه، الغيه'**
  String get apptCancelConfirm;

  /// No description provided for @apptKeep.
  ///
  /// In ar, this message translates to:
  /// **'خليه'**
  String get apptKeep;

  /// No description provided for @apptMove.
  ///
  /// In ar, this message translates to:
  /// **'غيّر الميعاد'**
  String get apptMove;

  /// No description provided for @apptCheckIn.
  ///
  /// In ar, this message translates to:
  /// **'أنا وصلت'**
  String get apptCheckIn;

  /// No description provided for @apptQueue.
  ///
  /// In ar, this message translates to:
  /// **'رقمك {n}'**
  String apptQueue(String n);

  /// No description provided for @apptAhead.
  ///
  /// In ar, this message translates to:
  /// **'{n, plural, =0 {الدور عليك} one {قدامك واحد} two {قدامك اتنين} other {قدامك #}}'**
  String apptAhead(int n);

  /// No description provided for @apptStatusBooked.
  ///
  /// In ar, this message translates to:
  /// **'محجوز'**
  String get apptStatusBooked;

  /// No description provided for @apptStatusCheckedIn.
  ///
  /// In ar, this message translates to:
  /// **'في الانتظار'**
  String get apptStatusCheckedIn;

  /// No description provided for @apptStatusInConsultation.
  ///
  /// In ar, this message translates to:
  /// **'عند الدكتور'**
  String get apptStatusInConsultation;

  /// No description provided for @apptStatusCompleted.
  ///
  /// In ar, this message translates to:
  /// **'تم الكشف'**
  String get apptStatusCompleted;

  /// No description provided for @apptStatusCancelled.
  ///
  /// In ar, this message translates to:
  /// **'ملغي'**
  String get apptStatusCancelled;

  /// No description provided for @apptStatusNoShow.
  ///
  /// In ar, this message translates to:
  /// **'محضرتش'**
  String get apptStatusNoShow;

  /// No description provided for @medToday.
  ///
  /// In ar, this message translates to:
  /// **'جرعات النهارده'**
  String get medToday;

  /// No description provided for @medNoDoses.
  ///
  /// In ar, this message translates to:
  /// **'مفيش جرعات النهارده.'**
  String get medNoDoses;

  /// No description provided for @medTaken.
  ///
  /// In ar, this message translates to:
  /// **'أخدتها'**
  String get medTaken;

  /// No description provided for @medSkip.
  ///
  /// In ar, this message translates to:
  /// **'مش هاخدها'**
  String get medSkip;

  /// No description provided for @medUndo.
  ///
  /// In ar, this message translates to:
  /// **'تراجع'**
  String get medUndo;

  /// No description provided for @medStatusDue.
  ///
  /// In ar, this message translates to:
  /// **'ميعادها'**
  String get medStatusDue;

  /// No description provided for @medStatusTaken.
  ///
  /// In ar, this message translates to:
  /// **'اتاخدت'**
  String get medStatusTaken;

  /// No description provided for @medStatusSkipped.
  ///
  /// In ar, this message translates to:
  /// **'متاخدتش'**
  String get medStatusSkipped;

  /// No description provided for @medStatusMissed.
  ///
  /// In ar, this message translates to:
  /// **'متسجلتش'**
  String get medStatusMissed;

  /// No description provided for @medMine.
  ///
  /// In ar, this message translates to:
  /// **'مواعيد الدواء'**
  String get medMine;

  /// No description provided for @medNoSchedules.
  ///
  /// In ar, this message translates to:
  /// **'مفيش مواعيد لسه. بتتضاف لوحدها لما الصيدلية تصرف روشتتك.'**
  String get medNoSchedules;

  /// No description provided for @medAdd.
  ///
  /// In ar, this message translates to:
  /// **'ضيف ميعاد دواء'**
  String get medAdd;

  /// No description provided for @medName.
  ///
  /// In ar, this message translates to:
  /// **'اسم الدواء'**
  String get medName;

  /// No description provided for @medDose.
  ///
  /// In ar, this message translates to:
  /// **'الجرعة'**
  String get medDose;

  /// No description provided for @medDosePlaceholder.
  ///
  /// In ar, this message translates to:
  /// **'قرص بعد الأكل'**
  String get medDosePlaceholder;

  /// No description provided for @medTimes.
  ///
  /// In ar, this message translates to:
  /// **'المواعيد'**
  String get medTimes;

  /// No description provided for @medAddTime.
  ///
  /// In ar, this message translates to:
  /// **'ضيف ميعاد'**
  String get medAddTime;

  /// No description provided for @medRemoveTime.
  ///
  /// In ar, this message translates to:
  /// **'امسح {time}'**
  String medRemoveTime(String time);

  /// No description provided for @medUntil.
  ///
  /// In ar, this message translates to:
  /// **'لحد يوم (اختياري)'**
  String get medUntil;

  /// No description provided for @medSave.
  ///
  /// In ar, this message translates to:
  /// **'احفظ'**
  String get medSave;

  /// No description provided for @medPause.
  ///
  /// In ar, this message translates to:
  /// **'وقّف'**
  String get medPause;

  /// No description provided for @medResume.
  ///
  /// In ar, this message translates to:
  /// **'كمّل'**
  String get medResume;

  /// No description provided for @medDelete.
  ///
  /// In ar, this message translates to:
  /// **'امسح'**
  String get medDelete;

  /// No description provided for @medFromRx.
  ///
  /// In ar, this message translates to:
  /// **'من روشتتك'**
  String get medFromRx;

  /// No description provided for @medEnds.
  ///
  /// In ar, this message translates to:
  /// **'لحد {date}'**
  String medEnds(String date);

  /// No description provided for @medPrices.
  ///
  /// In ar, this message translates to:
  /// **'أسعار الأدوية والبدايل'**
  String get medPrices;

  /// No description provided for @medSearch.
  ///
  /// In ar, this message translates to:
  /// **'اسم الدواء بالعربي أو الإنجليزي'**
  String get medSearch;

  /// No description provided for @medNoResults.
  ///
  /// In ar, this message translates to:
  /// **'مفيش دواء بالاسم ده.'**
  String get medNoResults;

  /// No description provided for @medPrice.
  ///
  /// In ar, this message translates to:
  /// **'{price} جنيه'**
  String medPrice(String price);

  /// No description provided for @medNoPrice.
  ///
  /// In ar, this message translates to:
  /// **'السعر مش معروف'**
  String get medNoPrice;

  /// No description provided for @medOffMarket.
  ///
  /// In ar, this message translates to:
  /// **'مش متوفر في السوق'**
  String get medOffMarket;

  /// No description provided for @medNeedsRx.
  ///
  /// In ar, this message translates to:
  /// **'بروشتة بس'**
  String get medNeedsRx;

  /// No description provided for @medAlternatives.
  ///
  /// In ar, this message translates to:
  /// **'اعرض البدايل'**
  String get medAlternatives;

  /// No description provided for @medNoAlternatives.
  ///
  /// In ar, this message translates to:
  /// **'مفيش منتج بنفس المادة والتركيز والشكل.'**
  String get medNoAlternatives;

  /// No description provided for @medPriceNote.
  ///
  /// In ar, this message translates to:
  /// **'الأسعار الرسمية بتاريخ {date}. السعر المطبوع على العلبة هو المعتمد.'**
  String medPriceNote(String date);

  /// No description provided for @medSwapNote.
  ///
  /// In ar, this message translates to:
  /// **'البدايل بنفس المادة الفعالة والتركيز والشكل. اسأل الصيدلي قبل ما تغيّر.'**
  String get medSwapNote;

  /// No description provided for @apptCancelTitle.
  ///
  /// In ar, this message translates to:
  /// **'تلغي الحجز ده؟'**
  String get apptCancelTitle;

  /// No description provided for @errApptSlotTaken.
  ///
  /// In ar, this message translates to:
  /// **'حد تاني لسه حاجز الميعاد ده. اختار ميعاد غيره.'**
  String get errApptSlotTaken;

  /// No description provided for @errApptPatientConflict.
  ///
  /// In ar, this message translates to:
  /// **'عندك حجز تاني في نفس الوقت.'**
  String get errApptPatientConflict;

  /// No description provided for @errApptNotAvailable.
  ///
  /// In ar, this message translates to:
  /// **'الميعاد ده مش متاح. اختار ميعاد غيره.'**
  String get errApptNotAvailable;

  /// No description provided for @errApptLimitReached.
  ///
  /// In ar, this message translates to:
  /// **'عندك 5 حجوزات قادمة. الغي واحد عشان تحجز تاني.'**
  String get errApptLimitReached;

  /// No description provided for @errApptStateInvalid.
  ///
  /// In ar, this message translates to:
  /// **'مش ممكن تعمل كده في المرحلة دي من الحجز.'**
  String get errApptStateInvalid;

  /// No description provided for @aiDataTitle.
  ///
  /// In ar, this message translates to:
  /// **'الذكاء الاصطناعي وبياناتي'**
  String get aiDataTitle;

  /// No description provided for @aiDataHint.
  ///
  /// In ar, this message translates to:
  /// **'لو وافقت على المساعد الذكي أو الماسح الذكي، أسئلتك وروشتاتك وصورك ممكن تروح لخدمة ذكاء اصطناعي خارجية. تقدر توقف ده في أي وقت. فحوصات الأمان ونصايح الطوارئ هتفضل شغالة.'**
  String get aiDataHint;

  /// No description provided for @aiDataStop.
  ///
  /// In ar, this message translates to:
  /// **'وقّف إرسال بياناتي للذكاء الاصطناعي'**
  String get aiDataStop;

  /// No description provided for @aiDataStopped.
  ///
  /// In ar, this message translates to:
  /// **'تمام. مفيش حاجة هتتبعت تاني غير لما توافق من جديد.'**
  String get aiDataStopped;

  /// No description provided for @allergyAdd.
  ///
  /// In ar, this message translates to:
  /// **'أضف حساسية'**
  String get allergyAdd;

  /// No description provided for @allergyName.
  ///
  /// In ar, this message translates to:
  /// **'بتتحسس من إيه؟'**
  String get allergyName;

  /// No description provided for @allergyPlaceholder.
  ///
  /// In ar, this message translates to:
  /// **'مثلاً: بنسلين، فول سوداني'**
  String get allergyPlaceholder;

  /// No description provided for @allergySeverity.
  ///
  /// In ar, this message translates to:
  /// **'درجتها'**
  String get allergySeverity;

  /// No description provided for @allergyReaction.
  ///
  /// In ar, this message translates to:
  /// **'بيحصل إيه؟ (اختياري)'**
  String get allergyReaction;

  /// No description provided for @inboxTitle.
  ///
  /// In ar, this message translates to:
  /// **'الإشعارات'**
  String get inboxTitle;

  /// No description provided for @inboxEmpty.
  ///
  /// In ar, this message translates to:
  /// **'مفيش إشعارات لسه. رسايل الحجز والروشتات والأمان هتظهر هنا.'**
  String get inboxEmpty;

  /// No description provided for @inboxReadAll.
  ///
  /// In ar, this message translates to:
  /// **'علّم الكل مقروء'**
  String get inboxReadAll;

  /// No description provided for @inboxOpen.
  ///
  /// In ar, this message translates to:
  /// **'افتح'**
  String get inboxOpen;

  /// No description provided for @inboxUnread.
  ///
  /// In ar, this message translates to:
  /// **'جديد'**
  String get inboxUnread;

  /// No description provided for @pushOffer.
  ///
  /// In ar, this message translates to:
  /// **'خلّي الموبايل ينبّهك حتى والتطبيق مقفول. الرسالة عمرها ما فيها اسم أو دوا أو تشخيص.'**
  String get pushOffer;

  /// No description provided for @pushTurnOn.
  ///
  /// In ar, this message translates to:
  /// **'شغّل التنبيهات'**
  String get pushTurnOn;

  /// No description provided for @pushBlocked.
  ///
  /// In ar, this message translates to:
  /// **'التنبيهات مقفولة من إعدادات الجهاز. افتحها من هناك عشان توصلك.'**
  String get pushBlocked;

  /// No description provided for @scannerNoCamera.
  ///
  /// In ar, this message translates to:
  /// **'الكاميرا مش متاحة. اسمح بيها من إعدادات المتصفح أو الموبايل، أو اكتب الكود بإيدك.'**
  String get scannerNoCamera;

  /// No description provided for @showPassword.
  ///
  /// In ar, this message translates to:
  /// **'اظهر كلمة السر'**
  String get showPassword;

  /// No description provided for @hidePassword.
  ///
  /// In ar, this message translates to:
  /// **'اخفي كلمة السر'**
  String get hidePassword;

  /// No description provided for @authOpenPortal.
  ///
  /// In ar, this message translates to:
  /// **'افتح بوابة الويب'**
  String get authOpenPortal;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['ar', 'en'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'ar':
      return AppLocalizationsAr();
    case 'en':
      return AppLocalizationsEn();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
