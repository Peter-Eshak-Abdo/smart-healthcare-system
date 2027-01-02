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

  /// No description provided for @logEmergencyContacts.
  ///
  /// In ar, this message translates to:
  /// **'شاف جهات الطوارئ بتاعتك'**
  String get logEmergencyContacts;

  /// No description provided for @logEmergencyLonger.
  ///
  /// In ar, this message translates to:
  /// **'مدّ وقت دخول الطوارئ'**
  String get logEmergencyLonger;

  /// No description provided for @logEmergencyClosed.
  ///
  /// In ar, this message translates to:
  /// **'قفل دخول الطوارئ'**
  String get logEmergencyClosed;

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

  /// No description provided for @setOpen.
  ///
  /// In ar, this message translates to:
  /// **'الإعدادات'**
  String get setOpen;

  /// No description provided for @setTitle.
  ///
  /// In ar, this message translates to:
  /// **'الإعدادات وسهولة الاستخدام'**
  String get setTitle;

  /// No description provided for @setClose.
  ///
  /// In ar, this message translates to:
  /// **'قفل'**
  String get setClose;

  /// No description provided for @setSaved.
  ///
  /// In ar, this message translates to:
  /// **'بيتحفظ لوحده على جهازك وفي حسابك.'**
  String get setSaved;

  /// No description provided for @setPresetsTitle.
  ///
  /// In ar, this message translates to:
  /// **'اختار اللي يناسبك'**
  String get setPresetsTitle;

  /// No description provided for @setPresetsStandardName.
  ///
  /// In ar, this message translates to:
  /// **'العادي'**
  String get setPresetsStandardName;

  /// No description provided for @setPresetsStandardAbout.
  ///
  /// In ar, this message translates to:
  /// **'كل التفاصيل والحركة'**
  String get setPresetsStandardAbout;

  /// No description provided for @setPresetsSeniorName.
  ///
  /// In ar, this message translates to:
  /// **'راحة الكبار'**
  String get setPresetsSeniorName;

  /// No description provided for @setPresetsSeniorAbout.
  ///
  /// In ar, this message translates to:
  /// **'خط كبير، زراير كبيرة، من غير حركة، وقراءة بالصوت'**
  String get setPresetsSeniorAbout;

  /// No description provided for @setPresetsJuniorName.
  ///
  /// In ar, this message translates to:
  /// **'مبسّط للصغيرين'**
  String get setPresetsJuniorName;

  /// No description provided for @setPresetsJuniorAbout.
  ///
  /// In ar, this message translates to:
  /// **'كلام أقل وكلمة جنب كل صورة'**
  String get setPresetsJuniorAbout;

  /// No description provided for @setFontTitle.
  ///
  /// In ar, this message translates to:
  /// **'حجم الخط'**
  String get setFontTitle;

  /// No description provided for @setFontSmall.
  ///
  /// In ar, this message translates to:
  /// **'صغير'**
  String get setFontSmall;

  /// No description provided for @setFontNormal.
  ///
  /// In ar, this message translates to:
  /// **'عادي'**
  String get setFontNormal;

  /// No description provided for @setFontLarge.
  ///
  /// In ar, this message translates to:
  /// **'كبير'**
  String get setFontLarge;

  /// No description provided for @setFontXl.
  ///
  /// In ar, this message translates to:
  /// **'كبير جداً'**
  String get setFontXl;

  /// No description provided for @setFontXxl.
  ///
  /// In ar, this message translates to:
  /// **'الأكبر'**
  String get setFontXxl;

  /// No description provided for @setFontSample.
  ///
  /// In ar, this message translates to:
  /// **'معاد الدوا 8:30 الصبح'**
  String get setFontSample;

  /// No description provided for @setThemeTitle.
  ///
  /// In ar, this message translates to:
  /// **'الألوان'**
  String get setThemeTitle;

  /// No description provided for @setThemeDark.
  ///
  /// In ar, this message translates to:
  /// **'غامق'**
  String get setThemeDark;

  /// No description provided for @setThemeLight.
  ///
  /// In ar, this message translates to:
  /// **'فاتح'**
  String get setThemeLight;

  /// No description provided for @setThemeSystem.
  ///
  /// In ar, this message translates to:
  /// **'زي الجهاز'**
  String get setThemeSystem;

  /// No description provided for @setThemeSunlight.
  ///
  /// In ar, this message translates to:
  /// **'تباين عالي'**
  String get setThemeSunlight;

  /// No description provided for @setThemeEmergency.
  ///
  /// In ar, this message translates to:
  /// **'طوارئ'**
  String get setThemeEmergency;

  /// No description provided for @setVisionTitle.
  ///
  /// In ar, this message translates to:
  /// **'ألوان لعمى الألوان'**
  String get setVisionTitle;

  /// No description provided for @setVisionNone.
  ///
  /// In ar, this message translates to:
  /// **'ألوان عادية'**
  String get setVisionNone;

  /// No description provided for @setVisionDeuteranopia.
  ///
  /// In ar, this message translates to:
  /// **'ضعف الأخضر (ديوتيرانوبيا)'**
  String get setVisionDeuteranopia;

  /// No description provided for @setVisionProtanopia.
  ///
  /// In ar, this message translates to:
  /// **'ضعف الأحمر (بروتانوبيا)'**
  String get setVisionProtanopia;

  /// No description provided for @setVisionTritanopia.
  ///
  /// In ar, this message translates to:
  /// **'ضعف الأزرق (تريتانوبيا)'**
  String get setVisionTritanopia;

  /// No description provided for @setVisionOk.
  ///
  /// In ar, this message translates to:
  /// **'تمام'**
  String get setVisionOk;

  /// No description provided for @setVisionCare.
  ///
  /// In ar, this message translates to:
  /// **'خلي بالك'**
  String get setVisionCare;

  /// No description provided for @setVisionDanger.
  ///
  /// In ar, this message translates to:
  /// **'خطر'**
  String get setVisionDanger;

  /// No description provided for @setMotionTitle.
  ///
  /// In ar, this message translates to:
  /// **'الحركة'**
  String get setMotionTitle;

  /// No description provided for @setMotionFull.
  ///
  /// In ar, this message translates to:
  /// **'3D كاملة'**
  String get setMotionFull;

  /// No description provided for @setMotionSubtle.
  ///
  /// In ar, this message translates to:
  /// **'هادية'**
  String get setMotionSubtle;

  /// No description provided for @setMotionReduced.
  ///
  /// In ar, this message translates to:
  /// **'من غير حركة'**
  String get setMotionReduced;

  /// No description provided for @setLabels.
  ///
  /// In ar, this message translates to:
  /// **'كلمة جنب كل أيقونة'**
  String get setLabels;

  /// No description provided for @setSimple.
  ///
  /// In ar, this message translates to:
  /// **'شاشات أبسط وزراير أكبر'**
  String get setSimple;

  /// No description provided for @setLanguageTitle.
  ///
  /// In ar, this message translates to:
  /// **'اللغة'**
  String get setLanguageTitle;

  /// No description provided for @setLanguageAr.
  ///
  /// In ar, this message translates to:
  /// **'العربية (من اليمين)'**
  String get setLanguageAr;

  /// No description provided for @setLanguageEn.
  ///
  /// In ar, this message translates to:
  /// **'English (left to right)'**
  String get setLanguageEn;

  /// No description provided for @setVoiceTitle.
  ///
  /// In ar, this message translates to:
  /// **'المساعدة بالصوت'**
  String get setVoiceTitle;

  /// No description provided for @setVoiceAuto.
  ///
  /// In ar, this message translates to:
  /// **'اقرا التنبيهات بصوت عالي لوحدك'**
  String get setVoiceAuto;

  /// No description provided for @setVoiceRate.
  ///
  /// In ar, this message translates to:
  /// **'سرعة الكلام'**
  String get setVoiceRate;

  /// No description provided for @setVoiceSlow.
  ///
  /// In ar, this message translates to:
  /// **'بطيء'**
  String get setVoiceSlow;

  /// No description provided for @setVoiceFast.
  ///
  /// In ar, this message translates to:
  /// **'سريع'**
  String get setVoiceFast;

  /// No description provided for @setVoiceTest.
  ///
  /// In ar, this message translates to:
  /// **'جرّب الصوت'**
  String get setVoiceTest;

  /// No description provided for @setVoiceSample.
  ///
  /// In ar, this message translates to:
  /// **'أهلاً، أنا هقرالك التنبيهات المهمة بهدوء.'**
  String get setVoiceSample;

  /// No description provided for @setVoiceNone.
  ///
  /// In ar, this message translates to:
  /// **'المتصفح ده مش بيقرا بصوت.'**
  String get setVoiceNone;

  /// No description provided for @setNotifyTitle.
  ///
  /// In ar, this message translates to:
  /// **'الإشعارات'**
  String get setNotifyTitle;

  /// No description provided for @setNotifyMedicines.
  ///
  /// In ar, this message translates to:
  /// **'مواعيد الدوا'**
  String get setNotifyMedicines;

  /// No description provided for @setNotifyAppointments.
  ///
  /// In ar, this message translates to:
  /// **'مواعيد الكشف'**
  String get setNotifyAppointments;

  /// No description provided for @setNotifyEmergency.
  ///
  /// In ar, this message translates to:
  /// **'لما حد يفتح ملفي في طوارئ'**
  String get setNotifyEmergency;

  /// No description provided for @setNotifyQuiet.
  ///
  /// In ar, this message translates to:
  /// **'ساعات هدوء'**
  String get setNotifyQuiet;

  /// No description provided for @setNotifyQuietNote.
  ///
  /// In ar, this message translates to:
  /// **'في الساعات دي الموبايل مش هيرن، وكل حاجة هتلاقيها في صندوق الإشعارات. تنبيهات الطوارئ بتوصل دايماً.'**
  String get setNotifyQuietNote;

  /// No description provided for @setNotifyFrom.
  ///
  /// In ar, this message translates to:
  /// **'من'**
  String get setNotifyFrom;

  /// No description provided for @setNotifyTo.
  ///
  /// In ar, this message translates to:
  /// **'لحد'**
  String get setNotifyTo;

  /// No description provided for @setInstall.
  ///
  /// In ar, this message translates to:
  /// **'تثبيت التطبيق على الجهاز'**
  String get setInstall;

  /// No description provided for @setReset.
  ///
  /// In ar, this message translates to:
  /// **'رجّع كل حاجة زي الأول'**
  String get setReset;

  /// No description provided for @guideOpen.
  ///
  /// In ar, this message translates to:
  /// **'شرح الصفحة'**
  String get guideOpen;

  /// No description provided for @guideTitle.
  ///
  /// In ar, this message translates to:
  /// **'شرح صفحة: {page}'**
  String guideTitle(Object page);

  /// No description provided for @guideClose.
  ///
  /// In ar, this message translates to:
  /// **'قفل الشرح'**
  String get guideClose;

  /// No description provided for @guideSteps.
  ///
  /// In ar, this message translates to:
  /// **'خطوة بخطوة'**
  String get guideSteps;

  /// No description provided for @guideListen.
  ///
  /// In ar, this message translates to:
  /// **'اسمع الشرح'**
  String get guideListen;

  /// No description provided for @guideStop.
  ///
  /// In ar, this message translates to:
  /// **'وقّف الصوت'**
  String get guideStop;

  /// No description provided for @guideTour.
  ///
  /// In ar, this message translates to:
  /// **'وريني خطوة بخطوة على الصفحة'**
  String get guideTour;

  /// No description provided for @guidePicture.
  ///
  /// In ar, this message translates to:
  /// **'الصفحة بالأرقام'**
  String get guidePicture;

  /// No description provided for @guidePictureAlt.
  ///
  /// In ar, this message translates to:
  /// **'صورة صفحة {page} وعليها أرقام الخطوات'**
  String guidePictureAlt(Object page);

  /// No description provided for @guideZoom.
  ///
  /// In ar, this message translates to:
  /// **'كبّر الصورة'**
  String get guideZoom;

  /// No description provided for @guideVideo.
  ///
  /// In ar, this message translates to:
  /// **'فيديو قصير من غير صوت'**
  String get guideVideo;

  /// No description provided for @guidePlaying.
  ///
  /// In ar, this message translates to:
  /// **'عرض متحرك للخطوات'**
  String get guidePlaying;

  /// No description provided for @guideNext.
  ///
  /// In ar, this message translates to:
  /// **'اللي بعده'**
  String get guideNext;

  /// No description provided for @guideBack.
  ///
  /// In ar, this message translates to:
  /// **'اللي قبله'**
  String get guideBack;

  /// No description provided for @guideDone.
  ///
  /// In ar, this message translates to:
  /// **'خلاص، فهمت'**
  String get guideDone;

  /// No description provided for @guideOf.
  ///
  /// In ar, this message translates to:
  /// **'{now} من {all}'**
  String guideOf(Object all, Object now);

  /// No description provided for @guideHelp.
  ///
  /// In ar, this message translates to:
  /// **'في الخطر اتصل بـ 123 على طول.'**
  String get guideHelp;

  /// No description provided for @guardTitle.
  ///
  /// In ar, this message translates to:
  /// **'محتاج إنترنت'**
  String get guardTitle;

  /// No description provided for @guardBody.
  ///
  /// In ar, this message translates to:
  /// **'الخطوة دي محتاجة إنترنت عشان تتسجل على الشبكة الطبية. المساعد والكارت الطبي المحفوظ شغالين من غير إنترنت.'**
  String get guardBody;

  /// No description provided for @guardRetry.
  ///
  /// In ar, this message translates to:
  /// **'كمّل أول ما النت يرجع'**
  String get guardRetry;

  /// No description provided for @guardWaiting.
  ///
  /// In ar, this message translates to:
  /// **'مستنيين النت… هنكمّل لوحدنا أول ما يرجع'**
  String get guardWaiting;

  /// No description provided for @guardCancel.
  ///
  /// In ar, this message translates to:
  /// **'مش دلوقتي'**
  String get guardCancel;

  /// No description provided for @guardOpen.
  ///
  /// In ar, this message translates to:
  /// **'افتح المساعد والكارت'**
  String get guardOpen;

  /// No description provided for @netOnline.
  ///
  /// In ar, this message translates to:
  /// **'متصل'**
  String get netOnline;

  /// No description provided for @netDegraded.
  ///
  /// In ar, this message translates to:
  /// **'نسخة محفوظة'**
  String get netDegraded;

  /// No description provided for @netOffline.
  ///
  /// In ar, this message translates to:
  /// **'من غير إنترنت'**
  String get netOffline;

  /// No description provided for @netSnapshot.
  ///
  /// In ar, this message translates to:
  /// **'بنعرض نسخة محفوظة من ملفك — التحديث واقف لحد ما الخدمة ترجع'**
  String get netSnapshot;

  /// No description provided for @netSnapshotAt.
  ///
  /// In ar, this message translates to:
  /// **'محفوظة {time}'**
  String netSnapshotAt(Object time);

  /// No description provided for @netHub.
  ///
  /// In ar, this message translates to:
  /// **'المساعد والكارت المحفوظ'**
  String get netHub;

  /// No description provided for @hubTitle.
  ///
  /// In ar, this message translates to:
  /// **'من غير إنترنت'**
  String get hubTitle;

  /// No description provided for @hubSubtitle.
  ///
  /// In ar, this message translates to:
  /// **'كل اللي هنا محفوظ على جهازك ومش محتاج إنترنت.'**
  String get hubSubtitle;

  /// No description provided for @hubBack.
  ///
  /// In ar, this message translates to:
  /// **'النت رجع'**
  String get hubBack;

  /// No description provided for @hubContinue.
  ///
  /// In ar, this message translates to:
  /// **'كمّل في الموقع'**
  String get hubContinue;

  /// No description provided for @hubTabsAssistant.
  ///
  /// In ar, this message translates to:
  /// **'المساعد'**
  String get hubTabsAssistant;

  /// No description provided for @hubTabsCard.
  ///
  /// In ar, this message translates to:
  /// **'الكارت الطبي'**
  String get hubTabsCard;

  /// No description provided for @hubTabsMedicines.
  ///
  /// In ar, this message translates to:
  /// **'دوا النهارده'**
  String get hubTabsMedicines;

  /// No description provided for @hubAssistantHello.
  ///
  /// In ar, this message translates to:
  /// **'أهلاً! أنا بشتغل من غير إنترنت. احكيلي حاسس بإيه، أو اسأل عن دوا.'**
  String get hubAssistantHello;

  /// No description provided for @hubAssistantPlaceholder.
  ///
  /// In ar, this message translates to:
  /// **'مثلاً: عندي صداع'**
  String get hubAssistantPlaceholder;

  /// No description provided for @hubAssistantSend.
  ///
  /// In ar, this message translates to:
  /// **'ابعت'**
  String get hubAssistantSend;

  /// No description provided for @hubAssistantSteps.
  ///
  /// In ar, this message translates to:
  /// **'اعمل كده'**
  String get hubAssistantSteps;

  /// No description provided for @hubAssistantWarn.
  ///
  /// In ar, this message translates to:
  /// **'امتى تقلق'**
  String get hubAssistantWarn;

  /// No description provided for @hubAssistantCall.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بالإسعاف 123'**
  String get hubAssistantCall;

  /// No description provided for @hubAssistantHelpline.
  ///
  /// In ar, this message translates to:
  /// **'كلّم حد دلوقتي: 08008880700'**
  String get hubAssistantHelpline;

  /// No description provided for @hubAssistantNote.
  ///
  /// In ar, this message translates to:
  /// **'معلومات عامة، مش تشخيص. في الخطر اتصل بـ 123.'**
  String get hubAssistantNote;

  /// No description provided for @hubAssistantFailed.
  ///
  /// In ar, this message translates to:
  /// **'المعلومات المحفوظة مش موجودة على الجهاز ده. افتح الصفحة مرة وانت متصل.'**
  String get hubAssistantFailed;

  /// No description provided for @hubCardEmpty.
  ///
  /// In ar, this message translates to:
  /// **'مفيش كارت محفوظ على الجهاز ده. سجّل دخول كمريض مرة وانت متصل، وهيتحفظ لوحده.'**
  String get hubCardEmpty;

  /// No description provided for @hubCardBlood.
  ///
  /// In ar, this message translates to:
  /// **'فصيلة الدم'**
  String get hubCardBlood;

  /// No description provided for @hubCardUnknown.
  ///
  /// In ar, this message translates to:
  /// **'مش معروفة'**
  String get hubCardUnknown;

  /// No description provided for @hubCardAllergies.
  ///
  /// In ar, this message translates to:
  /// **'الحساسية'**
  String get hubCardAllergies;

  /// No description provided for @hubCardConditions.
  ///
  /// In ar, this message translates to:
  /// **'أمراض مزمنة'**
  String get hubCardConditions;

  /// No description provided for @hubCardMedicines.
  ///
  /// In ar, this message translates to:
  /// **'الأدوية الحالية'**
  String get hubCardMedicines;

  /// No description provided for @hubCardPrescriptions.
  ///
  /// In ar, this message translates to:
  /// **'روشتات لسه متصرفتش'**
  String get hubCardPrescriptions;

  /// No description provided for @hubCardContacts.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بحد من أهلك'**
  String get hubCardContacts;

  /// No description provided for @hubCardNone.
  ///
  /// In ar, this message translates to:
  /// **'مفيش'**
  String get hubCardNone;

  /// No description provided for @hubCardSaved.
  ///
  /// In ar, this message translates to:
  /// **'اتحفظ {time}'**
  String hubCardSaved(Object time);

  /// No description provided for @hubMedsEmpty.
  ///
  /// In ar, this message translates to:
  /// **'مفيش مواعيد دوا محفوظة لليوم ده.'**
  String get hubMedsEmpty;

  /// No description provided for @hubMedsTaken.
  ///
  /// In ar, this message translates to:
  /// **'خدته'**
  String get hubMedsTaken;

  /// No description provided for @hubMedsQueued.
  ///
  /// In ar, this message translates to:
  /// **'اتسجل على الجهاز وهيتبعت لما النت يرجع'**
  String get hubMedsQueued;

  /// No description provided for @stopTitle.
  ///
  /// In ar, this message translates to:
  /// **'الجزء ده وقف'**
  String get stopTitle;

  /// No description provided for @stopBody.
  ///
  /// In ar, this message translates to:
  /// **'باقي الصفحة شغال عادي.'**
  String get stopBody;

  /// No description provided for @stopRetry.
  ///
  /// In ar, this message translates to:
  /// **'جرّب تاني'**
  String get stopRetry;

  /// No description provided for @stopOffline.
  ///
  /// In ar, this message translates to:
  /// **'استخدم وضع عدم الاتصال'**
  String get stopOffline;

  /// No description provided for @stopHome.
  ///
  /// In ar, this message translates to:
  /// **'الصفحة الرئيسية'**
  String get stopHome;

  /// No description provided for @notAuthSignedInAs.
  ///
  /// In ar, this message translates to:
  /// **'انت داخل بحساب: {role}'**
  String notAuthSignedInAs(Object role);

  /// No description provided for @notAuthBody.
  ///
  /// In ar, this message translates to:
  /// **'الصفحة دي لحسابات تانية. صفحتك مستنياك، أو ادخل بحساب تاني.'**
  String get notAuthBody;

  /// No description provided for @notAuthHome.
  ///
  /// In ar, this message translates to:
  /// **'روح لصفحتي'**
  String get notAuthHome;

  /// No description provided for @notAuthSwitch.
  ///
  /// In ar, this message translates to:
  /// **'ادخل بحساب تاني'**
  String get notAuthSwitch;

  /// No description provided for @pwaTitle.
  ///
  /// In ar, this message translates to:
  /// **'ثبّت سمارت هيلث'**
  String get pwaTitle;

  /// No description provided for @pwaBody.
  ///
  /// In ar, this message translates to:
  /// **'يفتح أسرع، ومساعدك وكارتك الطبي يشتغلوا من غير إنترنت.'**
  String get pwaBody;

  /// No description provided for @pwaInstall.
  ///
  /// In ar, this message translates to:
  /// **'تثبيت التطبيق'**
  String get pwaInstall;

  /// No description provided for @pwaIos.
  ///
  /// In ar, this message translates to:
  /// **'على الآيفون: دوس زر المشاركة، وبعدين «إضافة للشاشة الرئيسية».'**
  String get pwaIos;

  /// No description provided for @pwaLater.
  ///
  /// In ar, this message translates to:
  /// **'بعدين'**
  String get pwaLater;

  /// No description provided for @homeNextTitle.
  ///
  /// In ar, this message translates to:
  /// **'اللي جاي'**
  String get homeNextTitle;

  /// No description provided for @homeNextVisit.
  ///
  /// In ar, this message translates to:
  /// **'الكشف الجاي'**
  String get homeNextVisit;

  /// No description provided for @homeNextNoVisit.
  ///
  /// In ar, this message translates to:
  /// **'مفيش كشف محجوز. تحب تحجز؟'**
  String get homeNextNoVisit;

  /// No description provided for @homeNextDose.
  ///
  /// In ar, this message translates to:
  /// **'الجرعة الجاية'**
  String get homeNextDose;

  /// No description provided for @homeNextNoDose.
  ///
  /// In ar, this message translates to:
  /// **'مفيش جرعات فاضلة النهارده'**
  String get homeNextNoDose;

  /// No description provided for @homeNextDoses.
  ///
  /// In ar, this message translates to:
  /// **'دوا النهارده'**
  String get homeNextDoses;

  /// No description provided for @homeNextOf.
  ///
  /// In ar, this message translates to:
  /// **'{taken} من {all}'**
  String homeNextOf(Object all, Object taken);

  /// No description provided for @homeActTitle.
  ///
  /// In ar, this message translates to:
  /// **'اعمل بسرعة'**
  String get homeActTitle;

  /// No description provided for @homeActBook.
  ///
  /// In ar, this message translates to:
  /// **'احجز كشف'**
  String get homeActBook;

  /// No description provided for @homeActMedicines.
  ///
  /// In ar, this message translates to:
  /// **'أدويتي'**
  String get homeActMedicines;

  /// No description provided for @homeActAsk.
  ///
  /// In ar, this message translates to:
  /// **'اسأل المساعد'**
  String get homeActAsk;

  /// No description provided for @homeActPickup.
  ///
  /// In ar, this message translates to:
  /// **'كود الصيدلية'**
  String get homeActPickup;

  /// No description provided for @homeActScan.
  ///
  /// In ar, this message translates to:
  /// **'صوّر علبة دوا'**
  String get homeActScan;

  /// No description provided for @homeActOffline.
  ///
  /// In ar, this message translates to:
  /// **'الكارت من غير نت'**
  String get homeActOffline;

  /// No description provided for @homeActCall.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بالإسعاف 123'**
  String get homeActCall;

  /// No description provided for @homeActRedeem.
  ///
  /// In ar, this message translates to:
  /// **'كود المشاركة'**
  String get homeActRedeem;

  /// No description provided for @homeActClinic.
  ///
  /// In ar, this message translates to:
  /// **'عيادة النهارده'**
  String get homeActClinic;

  /// No description provided for @homeActPatients.
  ///
  /// In ar, this message translates to:
  /// **'ملفات المرضى'**
  String get homeActPatients;

  /// No description provided for @homeActPrescriptions.
  ///
  /// In ar, this message translates to:
  /// **'الروشتات'**
  String get homeActPrescriptions;

  /// No description provided for @homeActUsers.
  ///
  /// In ar, this message translates to:
  /// **'المستخدمين'**
  String get homeActUsers;

  /// No description provided for @homeActAudit.
  ///
  /// In ar, this message translates to:
  /// **'سجل الرقابة'**
  String get homeActAudit;

  /// No description provided for @homeActReview.
  ///
  /// In ar, this message translates to:
  /// **'مراجعة الطوارئ'**
  String get homeActReview;

  /// No description provided for @homeActSystem.
  ///
  /// In ar, this message translates to:
  /// **'صحة النظام'**
  String get homeActSystem;

  /// No description provided for @homeActHistory.
  ///
  /// In ar, this message translates to:
  /// **'سجل الصرف'**
  String get homeActHistory;

  /// No description provided for @safeRxTitle.
  ///
  /// In ar, this message translates to:
  /// **'إزاي تصرف بأمان'**
  String get safeRxTitle;

  /// No description provided for @safeRxS1.
  ///
  /// In ar, this message translates to:
  /// **'صوّر الكود أو اكتب رقم الروشتة'**
  String get safeRxS1;

  /// No description provided for @safeRxS2.
  ///
  /// In ar, this message translates to:
  /// **'استنى الختم الأخضر'**
  String get safeRxS2;

  /// No description provided for @safeRxS3.
  ///
  /// In ar, this message translates to:
  /// **'راجع الاسم والحساسية والكمية'**
  String get safeRxS3;

  /// No description provided for @safeRxS4.
  ///
  /// In ar, this message translates to:
  /// **'أكّد الصرف'**
  String get safeRxS4;

  /// No description provided for @safeErTitle.
  ///
  /// In ar, this message translates to:
  /// **'بالترتيب'**
  String get safeErTitle;

  /// No description provided for @safeErS1.
  ///
  /// In ar, this message translates to:
  /// **'أمّن المكان واطلب دعم لو محتاج'**
  String get safeErS1;

  /// No description provided for @safeErS2.
  ///
  /// In ar, this message translates to:
  /// **'النفس والنبض الأول'**
  String get safeErS2;

  /// No description provided for @safeErS3.
  ///
  /// In ar, this message translates to:
  /// **'اعرف المريض: وش، كارت، أو رقم قومي'**
  String get safeErS3;

  /// No description provided for @safeErS4.
  ///
  /// In ar, this message translates to:
  /// **'بص على الحساسية قبل أي دوا'**
  String get safeErS4;

  /// No description provided for @medProgressTitle.
  ///
  /// In ar, this message translates to:
  /// **'التزامك بالدوا'**
  String get medProgressTitle;

  /// No description provided for @medProgressToday.
  ///
  /// In ar, this message translates to:
  /// **'{taken} من {all} النهارده'**
  String medProgressToday(Object all, Object taken);

  /// No description provided for @medProgressNone.
  ///
  /// In ar, this message translates to:
  /// **'مفيش جرعات النهارده'**
  String get medProgressNone;

  /// No description provided for @medProgressStreak.
  ///
  /// In ar, this message translates to:
  /// **'{days, plural, =0 {ابدأ النهارده} one {يوم كامل ورا بعض} other {# أيام كاملة ورا بعض}}'**
  String medProgressStreak(num days);

  /// No description provided for @medProgressDay.
  ///
  /// In ar, this message translates to:
  /// **'{date}: {taken} من {all}'**
  String medProgressDay(Object all, Object date, Object taken);

  /// No description provided for @medSnooze.
  ///
  /// In ar, this message translates to:
  /// **'فكّرني بعدين'**
  String get medSnooze;

  /// No description provided for @medSnoozed.
  ///
  /// In ar, this message translates to:
  /// **'هنفكّرك الساعة {time}'**
  String medSnoozed(Object time);

  /// No description provided for @medQueued.
  ///
  /// In ar, this message translates to:
  /// **'اتسجل على جهازك، وهيتبعت لما النت يرجع'**
  String get medQueued;

  /// No description provided for @medRemind.
  ///
  /// In ar, this message translates to:
  /// **'التنبيه'**
  String get medRemind;

  /// No description provided for @medRemindFor.
  ///
  /// In ar, this message translates to:
  /// **'تنبيه {name}'**
  String medRemindFor(Object name);

  /// No description provided for @medEdit.
  ///
  /// In ar, this message translates to:
  /// **'غيّر المواعيد'**
  String get medEdit;

  /// No description provided for @medSaveTimes.
  ///
  /// In ar, this message translates to:
  /// **'احفظ المواعيد'**
  String get medSaveTimes;

  /// No description provided for @medEvery8.
  ///
  /// In ar, this message translates to:
  /// **'كل 8 ساعات'**
  String get medEvery8;

  /// No description provided for @medEvery12.
  ///
  /// In ar, this message translates to:
  /// **'الصبح وبالليل'**
  String get medEvery12;

  /// No description provided for @medDaily.
  ///
  /// In ar, this message translates to:
  /// **'مرة في اليوم'**
  String get medDaily;

  /// No description provided for @medCustom.
  ///
  /// In ar, this message translates to:
  /// **'مواعيد تانية'**
  String get medCustom;

  /// No description provided for @medSnoozeFor.
  ///
  /// In ar, this message translates to:
  /// **'«بعدين» يعني بعد'**
  String get medSnoozeFor;

  /// No description provided for @medMinutes.
  ///
  /// In ar, this message translates to:
  /// **'{n} دقيقة'**
  String medMinutes(Object n);

  /// No description provided for @medAlertTitle.
  ///
  /// In ar, this message translates to:
  /// **'ميعاد الدوا'**
  String get medAlertTitle;

  /// No description provided for @authChooseRole.
  ///
  /// In ar, this message translates to:
  /// **'هتدخل بصفتك'**
  String get authChooseRole;

  /// No description provided for @authRoleHint.
  ///
  /// In ar, this message translates to:
  /// **'ده بيجهّز الشاشة بس. حسابك هو اللي بيحدد صلاحياتك.'**
  String get authRoleHint;

  /// No description provided for @authDemo.
  ///
  /// In ar, this message translates to:
  /// **'حسابات تجربة'**
  String get authDemo;

  /// No description provided for @authDemoNote.
  ///
  /// In ar, this message translates to:
  /// **'بيانات وهمية للتجربة. دوس على حساب وهيملّي الخانات.'**
  String get authDemoNote;

  /// No description provided for @authDemoUse.
  ///
  /// In ar, this message translates to:
  /// **'استخدم حساب {role}'**
  String authDemoUse(Object role);

  /// No description provided for @authRolesPatient.
  ///
  /// In ar, this message translates to:
  /// **'مريض'**
  String get authRolesPatient;

  /// No description provided for @authRolesDoctor.
  ///
  /// In ar, this message translates to:
  /// **'دكتور'**
  String get authRolesDoctor;

  /// No description provided for @authRolesPharmacist.
  ///
  /// In ar, this message translates to:
  /// **'صيدلي'**
  String get authRolesPharmacist;

  /// No description provided for @authRolesParamedic.
  ///
  /// In ar, this message translates to:
  /// **'مسعف'**
  String get authRolesParamedic;

  /// No description provided for @authRolesAdmin.
  ///
  /// In ar, this message translates to:
  /// **'إدارة'**
  String get authRolesAdmin;

  /// No description provided for @authEmailInvalid.
  ///
  /// In ar, this message translates to:
  /// **'اكتب الإيميل كامل، زي name@example.com'**
  String get authEmailInvalid;

  /// No description provided for @authStaffWeb.
  ///
  /// In ar, this message translates to:
  /// **'حسابات الدكاترة والإدارة بتفتح من بوابة الويب. لو سجّلت هنا هنوصّلك لها.'**
  String get authStaffWeb;

  /// No description provided for @medAlertAllow.
  ///
  /// In ar, this message translates to:
  /// **'اسمح بالإشعارات عشان نفكّرك بالدوا حتى والتطبيق مقفول'**
  String get medAlertAllow;

  /// No description provided for @medAlertAllowButton.
  ///
  /// In ar, this message translates to:
  /// **'اسمح بالإشعارات'**
  String get medAlertAllowButton;

  /// No description provided for @medAlertBlocked.
  ///
  /// In ar, this message translates to:
  /// **'إشعارات التطبيق مقفولة من إعدادات الموبايل. افتح الإعدادات، بعدين التطبيقات، بعدين سمارت هيلث، واسمح بالإشعارات.'**
  String get medAlertBlocked;

  /// No description provided for @medAlertOn.
  ///
  /// In ar, this message translates to:
  /// **'التذكير شغال، حتى والتطبيق مقفول أو من غير إنترنت'**
  String get medAlertOn;

  /// No description provided for @medAlertUnsupported.
  ///
  /// In ar, this message translates to:
  /// **'المتصفح ده مش بيفكّرك والصفحة مقفولة. نزّل تطبيق أندرويد عشان التذكير يوصلك دايماً.'**
  String get medAlertUnsupported;

  /// No description provided for @medAlertBody.
  ///
  /// In ar, this message translates to:
  /// **'{name}، {dose}'**
  String medAlertBody(Object dose, Object name);

  /// No description provided for @medChannel.
  ///
  /// In ar, this message translates to:
  /// **'تذكير الدوا'**
  String get medChannel;

  /// No description provided for @setVoiceNoneApp.
  ///
  /// In ar, this message translates to:
  /// **'الجهاز ده مفيهوش صوت للقراءة.'**
  String get setVoiceNoneApp;

  /// No description provided for @hubOpenCard.
  ///
  /// In ar, this message translates to:
  /// **'افتح كارت الطوارئ كامل'**
  String get hubOpenCard;

  /// No description provided for @assistantOfflineNote.
  ///
  /// In ar, this message translates to:
  /// **'بترد دلوقتي من المعلومات المحفوظة على جهازك، من غير إنترنت ولا ذكاء اصطناعي.'**
  String get assistantOfflineNote;

  /// No description provided for @assistantIdeasTitle.
  ///
  /// In ar, this message translates to:
  /// **'اسأل عن حاجة من دي'**
  String get assistantIdeasTitle;

  /// No description provided for @assistantIdea1.
  ///
  /// In ar, this message translates to:
  /// **'عندي صداع من الصبح'**
  String get assistantIdea1;

  /// No description provided for @assistantIdea2.
  ///
  /// In ar, this message translates to:
  /// **'سخونية ابني أعمل إيه؟'**
  String get assistantIdea2;

  /// No description provided for @assistantIdea3.
  ///
  /// In ar, this message translates to:
  /// **'نسيت جرعة الدوا'**
  String get assistantIdea3;

  /// No description provided for @loadingLabel.
  ///
  /// In ar, this message translates to:
  /// **'بنحمّل البيانات'**
  String get loadingLabel;

  /// No description provided for @payLStatusInitiated.
  ///
  /// In ar, this message translates to:
  /// **'لسه مبدأش'**
  String get payLStatusInitiated;

  /// No description provided for @payLStatusAwaitingProof.
  ///
  /// In ar, this message translates to:
  /// **'مستني تحوّل'**
  String get payLStatusAwaitingProof;

  /// No description provided for @payLStatusPendingAtDesk.
  ///
  /// In ar, this message translates to:
  /// **'الدفع كاش'**
  String get payLStatusPendingAtDesk;

  /// No description provided for @payLStatusProcessingGateway.
  ///
  /// In ar, this message translates to:
  /// **'الدفع شغال'**
  String get payLStatusProcessingGateway;

  /// No description provided for @payLStatusAwaitingVerification.
  ///
  /// In ar, this message translates to:
  /// **'بنراجع التحويل'**
  String get payLStatusAwaitingVerification;

  /// No description provided for @payLStatusPendingReconciliation.
  ///
  /// In ar, this message translates to:
  /// **'تحت المطابقة'**
  String get payLStatusPendingReconciliation;

  /// No description provided for @payLStatusConfirmed.
  ///
  /// In ar, this message translates to:
  /// **'مدفوع'**
  String get payLStatusConfirmed;

  /// No description provided for @payLStatusPartiallyPaid.
  ///
  /// In ar, this message translates to:
  /// **'مدفوع جزء'**
  String get payLStatusPartiallyPaid;

  /// No description provided for @payLStatusFailed.
  ///
  /// In ar, this message translates to:
  /// **'الدفع منجحش'**
  String get payLStatusFailed;

  /// No description provided for @payLStatusExpired.
  ///
  /// In ar, this message translates to:
  /// **'الوقت خلص'**
  String get payLStatusExpired;

  /// No description provided for @payLStatusCancelled.
  ///
  /// In ar, this message translates to:
  /// **'اتلغى'**
  String get payLStatusCancelled;

  /// No description provided for @payLStatusRefundPending.
  ///
  /// In ar, this message translates to:
  /// **'الفلوس راجعة'**
  String get payLStatusRefundPending;

  /// No description provided for @payLStatusRefunded.
  ///
  /// In ar, this message translates to:
  /// **'الفلوس رجعت'**
  String get payLStatusRefunded;

  /// No description provided for @payLStatusPartiallyRefunded.
  ///
  /// In ar, this message translates to:
  /// **'رجع جزء'**
  String get payLStatusPartiallyRefunded;

  /// No description provided for @payLStatusDisputed.
  ///
  /// In ar, this message translates to:
  /// **'في شكوى'**
  String get payLStatusDisputed;

  /// No description provided for @payLMethodInstapay.
  ///
  /// In ar, this message translates to:
  /// **'إنستاباي'**
  String get payLMethodInstapay;

  /// No description provided for @payLMethodCash.
  ///
  /// In ar, this message translates to:
  /// **'كاش'**
  String get payLMethodCash;

  /// No description provided for @payLMethodFallbackGateway.
  ///
  /// In ar, this message translates to:
  /// **'كارت / محفظة / فوري'**
  String get payLMethodFallbackGateway;

  /// No description provided for @payLChannelCard.
  ///
  /// In ar, this message translates to:
  /// **'كارت بنكي'**
  String get payLChannelCard;

  /// No description provided for @payLChannelWallet.
  ///
  /// In ar, this message translates to:
  /// **'محفظة موبايل'**
  String get payLChannelWallet;

  /// No description provided for @payLChannelFawry.
  ///
  /// In ar, this message translates to:
  /// **'فوري'**
  String get payLChannelFawry;

  /// No description provided for @payLTest.
  ///
  /// In ar, this message translates to:
  /// **'تجربة، من غير فلوس حقيقية'**
  String get payLTest;

  /// No description provided for @payMTitle.
  ///
  /// In ar, this message translates to:
  /// **'هتدفع إزاي؟'**
  String get payMTitle;

  /// No description provided for @payMInstapay.
  ///
  /// In ar, this message translates to:
  /// **'حوّل من تطبيق البنك واكتب رقم العملية'**
  String get payMInstapay;

  /// No description provided for @payMCash.
  ///
  /// In ar, this message translates to:
  /// **'ادفع في المكان، أو للمندوب عند الاستلام'**
  String get payMCash;

  /// No description provided for @payMGateway.
  ///
  /// In ar, this message translates to:
  /// **'الدفع عن طريق شركة دفع'**
  String get payMGateway;

  /// No description provided for @payMInstapayOutage.
  ///
  /// In ar, this message translates to:
  /// **'إنستاباي واقف دلوقتي. اختار طريقة تانية.'**
  String get payMInstapayOutage;

  /// No description provided for @payMPayeeHasNoIpa.
  ///
  /// In ar, this message translates to:
  /// **'لسه مضافش حساب إنستاباي'**
  String get payMPayeeHasNoIpa;

  /// No description provided for @payMGatewayOff.
  ///
  /// In ar, this message translates to:
  /// **'مش متاح دلوقتي'**
  String get payMGatewayOff;

  /// No description provided for @payMTestMode.
  ///
  /// In ar, this message translates to:
  /// **'وضع التجربة: مفيش فلوس حقيقية'**
  String get payMTestMode;

  /// No description provided for @payMCod.
  ///
  /// In ar, this message translates to:
  /// **'الدفع عند الاستلام متوقف لحسابك'**
  String get payMCod;

  /// No description provided for @payTo.
  ///
  /// In ar, this message translates to:
  /// **'لـ'**
  String get payTo;

  /// No description provided for @payDue.
  ///
  /// In ar, this message translates to:
  /// **'المطلوب'**
  String get payDue;

  /// No description provided for @payPaid.
  ///
  /// In ar, this message translates to:
  /// **'اتدفع'**
  String get payPaid;

  /// No description provided for @payBack.
  ///
  /// In ar, this message translates to:
  /// **'رجع'**
  String get payBack;

  /// No description provided for @payLeft.
  ///
  /// In ar, this message translates to:
  /// **'الباقي'**
  String get payLeft;

  /// No description provided for @payReference.
  ///
  /// In ar, this message translates to:
  /// **'رقم الدفعة'**
  String get payReference;

  /// No description provided for @payCopied.
  ///
  /// In ar, this message translates to:
  /// **'اتنسخ'**
  String get payCopied;

  /// No description provided for @payCopy.
  ///
  /// In ar, this message translates to:
  /// **'انسخ'**
  String get payCopy;

  /// No description provided for @payReceipt.
  ///
  /// In ar, this message translates to:
  /// **'الإيصال'**
  String get payReceipt;

  /// No description provided for @payRefresh.
  ///
  /// In ar, this message translates to:
  /// **'تحديث'**
  String get payRefresh;

  /// No description provided for @payHow.
  ///
  /// In ar, this message translates to:
  /// **'حوّل بإنستاباي'**
  String get payHow;

  /// No description provided for @payS1.
  ///
  /// In ar, this message translates to:
  /// **'افتح تطبيق البنك أو إنستاباي وحوّل المبلغ ده بالظبط:'**
  String get payS1;

  /// No description provided for @payS2.
  ///
  /// In ar, this message translates to:
  /// **'على العنوان ده:'**
  String get payS2;

  /// No description provided for @payOrPhone.
  ///
  /// In ar, this message translates to:
  /// **'أو الموبايل:'**
  String get payOrPhone;

  /// No description provided for @payS3.
  ///
  /// In ar, this message translates to:
  /// **'اكتب الرقم ده في خانة الملاحظات:'**
  String get payS3;

  /// No description provided for @payS4.
  ///
  /// In ar, this message translates to:
  /// **'ارجع هنا واكتب رقم العملية اللي ظهرلك.'**
  String get payS4;

  /// No description provided for @payRef.
  ///
  /// In ar, this message translates to:
  /// **'رقم العملية'**
  String get payRef;

  /// No description provided for @payRefHint.
  ///
  /// In ar, this message translates to:
  /// **'زي ما ظاهر في إيصال التحويل: ٦ أرقام أو حروف أو أكتر'**
  String get payRefHint;

  /// No description provided for @payAmount.
  ///
  /// In ar, this message translates to:
  /// **'المبلغ اللي حوّلته'**
  String get payAmount;

  /// No description provided for @payShot.
  ///
  /// In ar, this message translates to:
  /// **'صورة الإيصال (اختياري)'**
  String get payShot;

  /// No description provided for @payShotOk.
  ///
  /// In ar, this message translates to:
  /// **'الصورة اتضافت'**
  String get payShotOk;

  /// No description provided for @payBadShot.
  ///
  /// In ar, this message translates to:
  /// **'الملف ده مش صورة'**
  String get payBadShot;

  /// No description provided for @paySend.
  ///
  /// In ar, this message translates to:
  /// **'أنا حوّلت'**
  String get paySend;

  /// No description provided for @payLate.
  ///
  /// In ar, this message translates to:
  /// **'الوقت خلص، بس لو حوّلت فعلاً ابعت رقم العملية وإحنا هنلاقيها.'**
  String get payLate;

  /// No description provided for @payAgain.
  ///
  /// In ar, this message translates to:
  /// **'الفلوس اتخصمت ومحدش ردّ؟'**
  String get payAgain;

  /// No description provided for @payPush.
  ///
  /// In ar, this message translates to:
  /// **'استعجلهم'**
  String get payPush;

  /// No description provided for @payChecking.
  ///
  /// In ar, this message translates to:
  /// **'استلمنا رقم العملية. الاستقبال بيراجعها، ومكانك محجوز لحد ما يأكدوا.'**
  String get payChecking;

  /// No description provided for @payRecon.
  ///
  /// In ar, this message translates to:
  /// **'الفلوس خرجت من عندك ومستنيين تأكيدها. حجزك محفوظ، متحوّلش تاني. لو الموضوع طوّل قدّم شكوى.'**
  String get payRecon;

  /// No description provided for @payCash.
  ///
  /// In ar, this message translates to:
  /// **'ادفع كاش في المكان أو للمندوب. الإيصال هيظهر هنا أول ما يستلموا.'**
  String get payCash;

  /// No description provided for @payOther.
  ///
  /// In ar, this message translates to:
  /// **'ادفع بطريقة تانية'**
  String get payOther;

  /// No description provided for @paySwitch.
  ///
  /// In ar, this message translates to:
  /// **'كمّل بالطريقة دي'**
  String get paySwitch;

  /// No description provided for @payFailed.
  ///
  /// In ar, this message translates to:
  /// **'الدفع منجحش ومفيش حاجة اتخصمت. اختار طريقة تانية؛ حجزك أو طلبك محفوظ.'**
  String get payFailed;

  /// No description provided for @payOpen.
  ///
  /// In ar, this message translates to:
  /// **'افتح صفحة الدفع'**
  String get payOpen;

  /// No description provided for @payFawry.
  ///
  /// In ar, this message translates to:
  /// **'كود فوري: ادفع بيه من أي محل فوري'**
  String get payFawry;

  /// No description provided for @payUnclear.
  ///
  /// In ar, this message translates to:
  /// **'شركة الدفع لسه مردّتش بنتيجة واضحة. متدفعش تاني دلوقتي، بنسألهم كل دقيقة.'**
  String get payUnclear;

  /// No description provided for @payAsk.
  ///
  /// In ar, this message translates to:
  /// **'اسألهم تاني'**
  String get payAsk;

  /// No description provided for @payRefused.
  ///
  /// In ar, this message translates to:
  /// **'التحويل اللي بعته متلقاش. راجع رقم العملية وابعته تاني، ولو فلوسك اتخصمت فعلًا قدّم شكوى من تحت.'**
  String get payRefused;

  /// No description provided for @paySandbox.
  ///
  /// In ar, this message translates to:
  /// **'صفحة دفع تجريبية'**
  String get paySandbox;

  /// No description provided for @paySandboxNote.
  ///
  /// In ar, this message translates to:
  /// **'مفيش شركة دفع حقيقية وراها. اختار النتيجة اللي عايز تجرّبها.'**
  String get paySandboxNote;

  /// No description provided for @payApprove.
  ///
  /// In ar, this message translates to:
  /// **'الدفع ينجح'**
  String get payApprove;

  /// No description provided for @payDecline.
  ///
  /// In ar, this message translates to:
  /// **'الكارت يترفض'**
  String get payDecline;

  /// No description provided for @payTimeoutPaid.
  ///
  /// In ar, this message translates to:
  /// **'النت يقطع (والفلوس اتدفعت)'**
  String get payTimeoutPaid;

  /// No description provided for @payTimeoutFailed.
  ///
  /// In ar, this message translates to:
  /// **'النت يقطع (ومتدفعتش)'**
  String get payTimeoutFailed;

  /// No description provided for @payRefund.
  ///
  /// In ar, this message translates to:
  /// **'فلوس راجعالك'**
  String get payRefund;

  /// No description provided for @payRefundWhere.
  ///
  /// In ar, this message translates to:
  /// **'تحب المبلغ يرجعلك فين؟'**
  String get payRefundWhere;

  /// No description provided for @payIpa.
  ///
  /// In ar, this message translates to:
  /// **'على إنستاباي'**
  String get payIpa;

  /// No description provided for @payCredit.
  ///
  /// In ar, this message translates to:
  /// **'رصيد تستخدمه المرة الجاية'**
  String get payCredit;

  /// No description provided for @payCashBack.
  ///
  /// In ar, this message translates to:
  /// **'كاش من المكان'**
  String get payCashBack;

  /// No description provided for @payYourIpa.
  ///
  /// In ar, this message translates to:
  /// **'عنوان إنستاباي بتاعك'**
  String get payYourIpa;

  /// No description provided for @payConfirm.
  ///
  /// In ar, this message translates to:
  /// **'تأكيد'**
  String get payConfirm;

  /// No description provided for @payRefundStateNeedsDestination.
  ///
  /// In ar, this message translates to:
  /// **'مستني اختيارك'**
  String get payRefundStateNeedsDestination;

  /// No description provided for @payRefundStatePending.
  ///
  /// In ar, this message translates to:
  /// **'هيتبعت قريب'**
  String get payRefundStatePending;

  /// No description provided for @payRefundStateDone.
  ///
  /// In ar, this message translates to:
  /// **'اتبعت'**
  String get payRefundStateDone;

  /// No description provided for @payTransfers.
  ///
  /// In ar, this message translates to:
  /// **'التحويلات'**
  String get payTransfers;

  /// No description provided for @payTStatePending.
  ///
  /// In ar, this message translates to:
  /// **'بيتراجع'**
  String get payTStatePending;

  /// No description provided for @payTStateAccepted.
  ///
  /// In ar, this message translates to:
  /// **'مقبول'**
  String get payTStateAccepted;

  /// No description provided for @payTStateRejected.
  ///
  /// In ar, this message translates to:
  /// **'مرفوض'**
  String get payTStateRejected;

  /// No description provided for @payTStateVoided.
  ///
  /// In ar, this message translates to:
  /// **'اتلغى'**
  String get payTStateVoided;

  /// No description provided for @payTKindInstapay.
  ///
  /// In ar, this message translates to:
  /// **'إنستاباي'**
  String get payTKindInstapay;

  /// No description provided for @payTKindCash.
  ///
  /// In ar, this message translates to:
  /// **'كاش'**
  String get payTKindCash;

  /// No description provided for @payTKindGateway.
  ///
  /// In ar, this message translates to:
  /// **'شركة الدفع'**
  String get payTKindGateway;

  /// No description provided for @payTKindCredit.
  ///
  /// In ar, this message translates to:
  /// **'رصيد'**
  String get payTKindCredit;

  /// No description provided for @payWhy.
  ///
  /// In ar, this message translates to:
  /// **'السبب'**
  String get payWhy;

  /// No description provided for @payDispute.
  ///
  /// In ar, this message translates to:
  /// **'قدّم شكوى'**
  String get payDispute;

  /// No description provided for @payDisputeAbout.
  ///
  /// In ar, this message translates to:
  /// **'الشكوى عن إيه؟'**
  String get payDisputeAbout;

  /// No description provided for @payTell.
  ///
  /// In ar, this message translates to:
  /// **'احكيلنا اللي حصل'**
  String get payTell;

  /// No description provided for @payDisputeOpen.
  ///
  /// In ar, this message translates to:
  /// **'شكوتك مفتوحة. المكان والإدارة شايفينها.'**
  String get payDisputeOpen;

  /// No description provided for @payDisputeDone.
  ///
  /// In ar, this message translates to:
  /// **'الشكوى اتقفلت'**
  String get payDisputeDone;

  /// No description provided for @payUntil.
  ///
  /// In ar, this message translates to:
  /// **'ينفع تقدّم شكوى لحد'**
  String get payUntil;

  /// No description provided for @payCatsNotReceived.
  ///
  /// In ar, this message translates to:
  /// **'دفعت وبيقولوا موصلش'**
  String get payCatsNotReceived;

  /// No description provided for @payCatsWrongAmount.
  ///
  /// In ar, this message translates to:
  /// **'المبلغ غلط'**
  String get payCatsWrongAmount;

  /// No description provided for @payCatsDoubleCharge.
  ///
  /// In ar, this message translates to:
  /// **'اتخصم مرتين'**
  String get payCatsDoubleCharge;

  /// No description provided for @payCatsRejectedProof.
  ///
  /// In ar, this message translates to:
  /// **'رفضوا إيصال صحيح'**
  String get payCatsRejectedProof;

  /// No description provided for @payCatsItemProblem.
  ///
  /// In ar, this message translates to:
  /// **'مشكلة في الأدوية'**
  String get payCatsItemProblem;

  /// No description provided for @payCatsServiceNotGiven.
  ///
  /// In ar, this message translates to:
  /// **'الكشف أو الخدمة متعملتش'**
  String get payCatsServiceNotGiven;

  /// No description provided for @payCatsOther.
  ///
  /// In ar, this message translates to:
  /// **'حاجة تانية'**
  String get payCatsOther;

  /// No description provided for @payCancel.
  ///
  /// In ar, this message translates to:
  /// **'الغي الدفع'**
  String get payCancel;

  /// No description provided for @payCancelQ.
  ///
  /// In ar, this message translates to:
  /// **'متأكد إنك عايز تلغي الدفع؟ الحجز أو الطلب مش هيتلغي.'**
  String get payCancelQ;

  /// No description provided for @payNTitle.
  ///
  /// In ar, this message translates to:
  /// **'ادفع لـ'**
  String get payNTitle;

  /// No description provided for @payNDue.
  ///
  /// In ar, this message translates to:
  /// **'المطلوب'**
  String get payNDue;

  /// No description provided for @payNCredit.
  ///
  /// In ar, this message translates to:
  /// **'استخدم رصيدك'**
  String get payNCredit;

  /// No description provided for @payNCreditHint.
  ///
  /// In ar, this message translates to:
  /// **'هيتخصم من المطلوب'**
  String get payNCreditHint;

  /// No description provided for @payNLeft.
  ///
  /// In ar, this message translates to:
  /// **'هتدفع'**
  String get payNLeft;

  /// No description provided for @payNGo.
  ///
  /// In ar, this message translates to:
  /// **'كمّل'**
  String get payNGo;

  /// No description provided for @payNFree.
  ///
  /// In ar, this message translates to:
  /// **'مفيش حاجة مطلوبة.'**
  String get payNFree;

  /// No description provided for @paysTitle.
  ///
  /// In ar, this message translates to:
  /// **'مدفوعاتي'**
  String get paysTitle;

  /// No description provided for @paysEmpty.
  ///
  /// In ar, this message translates to:
  /// **'لسه مفيش مدفوعات'**
  String get paysEmpty;

  /// No description provided for @paysHint.
  ///
  /// In ar, this message translates to:
  /// **'لما تحجز كشف أو تطلب دوا هتلاقي الدفع والإيصال هنا.'**
  String get paysHint;

  /// No description provided for @paysCredit.
  ///
  /// In ar, this message translates to:
  /// **'رصيدك'**
  String get paysCredit;

  /// No description provided for @paysCreditHint.
  ///
  /// In ar, this message translates to:
  /// **'بيتخصم لوحده من اللي هتدفعه المرة الجاية في نفس المكان.'**
  String get paysCreditHint;

  /// No description provided for @paysVisit.
  ///
  /// In ar, this message translates to:
  /// **'كشف'**
  String get paysVisit;

  /// No description provided for @paysOrder.
  ///
  /// In ar, this message translates to:
  /// **'طلب أدوية'**
  String get paysOrder;

  /// No description provided for @shopCart.
  ///
  /// In ar, this message translates to:
  /// **'السلة'**
  String get shopCart;

  /// No description provided for @shopFromRx.
  ///
  /// In ar, this message translates to:
  /// **'جهّزنالك أدوية روشتاتك اللي لسه مصرفتهاش.'**
  String get shopFromRx;

  /// No description provided for @shopEmpty.
  ///
  /// In ar, this message translates to:
  /// **'السلة فاضية'**
  String get shopEmpty;

  /// No description provided for @shopEmptyHint.
  ///
  /// In ar, this message translates to:
  /// **'دوّر على دوا من غير روشتة وضيفه، أو هات روشتة من الدكتور.'**
  String get shopEmptyHint;

  /// No description provided for @shopRefill.
  ///
  /// In ar, this message translates to:
  /// **'رجّع أدوية الروشتات'**
  String get shopRefill;

  /// No description provided for @shopAdd.
  ///
  /// In ar, this message translates to:
  /// **'ضيف حاجة تانية'**
  String get shopAdd;

  /// No description provided for @shopSearch.
  ///
  /// In ar, this message translates to:
  /// **'دوّر على دوا أو منتج'**
  String get shopSearch;

  /// No description provided for @shopAddOne.
  ///
  /// In ar, this message translates to:
  /// **'ضيف'**
  String get shopAddOne;

  /// No description provided for @shopNone.
  ///
  /// In ar, this message translates to:
  /// **'مفيش نتيجة هنا'**
  String get shopNone;

  /// No description provided for @shopHow.
  ///
  /// In ar, this message translates to:
  /// **'هتستلم إزاي؟'**
  String get shopHow;

  /// No description provided for @shopDelivery.
  ///
  /// In ar, this message translates to:
  /// **'توصيل للبيت'**
  String get shopDelivery;

  /// No description provided for @shopPickup.
  ///
  /// In ar, this message translates to:
  /// **'هستلم من الصيدلية'**
  String get shopPickup;

  /// No description provided for @shopAddress.
  ///
  /// In ar, this message translates to:
  /// **'عنوان التوصيل'**
  String get shopAddress;

  /// No description provided for @shopChange.
  ///
  /// In ar, this message translates to:
  /// **'غيّر العنوان'**
  String get shopChange;

  /// No description provided for @shopPhone.
  ///
  /// In ar, this message translates to:
  /// **'موبايل الاستلام'**
  String get shopPhone;

  /// No description provided for @shopBackup.
  ///
  /// In ar, this message translates to:
  /// **'موبايل تاني (اختياري)'**
  String get shopBackup;

  /// No description provided for @shopNote.
  ///
  /// In ar, this message translates to:
  /// **'ملحوظة للمندوب (اختياري)'**
  String get shopNote;

  /// No description provided for @shopSubtotal.
  ///
  /// In ar, this message translates to:
  /// **'الأدوية'**
  String get shopSubtotal;

  /// No description provided for @shopFee.
  ///
  /// In ar, this message translates to:
  /// **'التوصيل'**
  String get shopFee;

  /// No description provided for @shopTotal.
  ///
  /// In ar, this message translates to:
  /// **'الإجمالي'**
  String get shopTotal;

  /// No description provided for @shopEta.
  ///
  /// In ar, this message translates to:
  /// **'بيوصل خلال حوالي'**
  String get shopEta;

  /// No description provided for @shopReady.
  ///
  /// In ar, this message translates to:
  /// **'بيجهز خلال حوالي'**
  String get shopReady;

  /// No description provided for @shopMin.
  ///
  /// In ar, this message translates to:
  /// **'دقيقة'**
  String get shopMin;

  /// No description provided for @shopGo.
  ///
  /// In ar, this message translates to:
  /// **'أكّد الطلب'**
  String get shopGo;

  /// No description provided for @shopPick.
  ///
  /// In ar, this message translates to:
  /// **'اختار طريقة الدفع الأول'**
  String get shopPick;

  /// No description provided for @shopProblemAreaNotCovered.
  ///
  /// In ar, this message translates to:
  /// **'الصيدلية مش بتوصّل للحي ده. غيّر العنوان، أو اختار الاستلام بنفسك، أو صيدلية تانية.'**
  String get shopProblemAreaNotCovered;

  /// No description provided for @shopProblemPharmacyClosed.
  ///
  /// In ar, this message translates to:
  /// **'الصيدلية قافلة دلوقتي. جرّب في مواعيد العمل أو اختار صيدلية تانية.'**
  String get shopProblemPharmacyClosed;

  /// No description provided for @shopProblemBlockedLines.
  ///
  /// In ar, this message translates to:
  /// **'في أدوية مينفعش تتطلب. شيلها أو عدّلها عشان تكمّل.'**
  String get shopProblemBlockedLines;

  /// No description provided for @shopProblemNotAccepting.
  ///
  /// In ar, this message translates to:
  /// **'الصيدلية مش بتستقبل طلبات دلوقتي.'**
  String get shopProblemNotAccepting;

  /// No description provided for @lineLess.
  ///
  /// In ar, this message translates to:
  /// **'قلّل'**
  String get lineLess;

  /// No description provided for @lineMore.
  ///
  /// In ar, this message translates to:
  /// **'زوّد'**
  String get lineMore;

  /// No description provided for @lineRemove.
  ///
  /// In ar, this message translates to:
  /// **'شيل'**
  String get lineRemove;

  /// No description provided for @lineRx.
  ///
  /// In ar, this message translates to:
  /// **'بروشتة'**
  String get lineRx;

  /// No description provided for @lineControlled.
  ///
  /// In ar, this message translates to:
  /// **'دوا خاضع للرقابة'**
  String get lineControlled;

  /// No description provided for @lineApproval.
  ///
  /// In ar, this message translates to:
  /// **'محتاج موافقة الصيدلي'**
  String get lineApproval;

  /// No description provided for @lineApprovalWhy.
  ///
  /// In ar, this message translates to:
  /// **'أكتر من المكتوب في الروشتة أو كمية كبيرة'**
  String get lineApprovalWhy;

  /// No description provided for @linePrescribed.
  ///
  /// In ar, this message translates to:
  /// **'المكتوب في الروشتة'**
  String get linePrescribed;

  /// No description provided for @linePack.
  ///
  /// In ar, this message translates to:
  /// **'علبة'**
  String get linePack;

  /// No description provided for @lineEach.
  ///
  /// In ar, this message translates to:
  /// **'للعلبة'**
  String get lineEach;

  /// No description provided for @lineLeft.
  ///
  /// In ar, this message translates to:
  /// **'المتاح'**
  String get lineLeft;

  /// No description provided for @lineBlockedOutOfStock.
  ///
  /// In ar, this message translates to:
  /// **'الكمية مش موجودة'**
  String get lineBlockedOutOfStock;

  /// No description provided for @lineBlockedRxRequired.
  ///
  /// In ar, this message translates to:
  /// **'لازم روشتة'**
  String get lineBlockedRxRequired;

  /// No description provided for @lineBlockedRxExpired.
  ///
  /// In ar, this message translates to:
  /// **'الروشتة انتهت. اطلب من الدكتور يجددها'**
  String get lineBlockedRxExpired;

  /// No description provided for @lineBlockedRxCancelled.
  ///
  /// In ar, this message translates to:
  /// **'الدكتور لغى الروشتة'**
  String get lineBlockedRxCancelled;

  /// No description provided for @lineBlockedRxDispensed.
  ///
  /// In ar, this message translates to:
  /// **'الدوا ده اتصرف قبل كده'**
  String get lineBlockedRxDispensed;

  /// No description provided for @lineBlockedRxInOtherOrder.
  ///
  /// In ar, this message translates to:
  /// **'موجود في طلب تاني مفتوح'**
  String get lineBlockedRxInOtherOrder;

  /// No description provided for @lineBlockedControlledOverLimit.
  ///
  /// In ar, this message translates to:
  /// **'مينفعش أكتر من المكتوب في الروشتة'**
  String get lineBlockedControlledOverLimit;

  /// No description provided for @lineBlockedNotSoldHere.
  ///
  /// In ar, this message translates to:
  /// **'مش موجود في الصيدلية دي'**
  String get lineBlockedNotSoldHere;

  /// No description provided for @ordOrder.
  ///
  /// In ar, this message translates to:
  /// **'طلب'**
  String get ordOrder;

  /// No description provided for @ordTrack.
  ///
  /// In ar, this message translates to:
  /// **'متابعة الطلب'**
  String get ordTrack;

  /// No description provided for @ordEta.
  ///
  /// In ar, this message translates to:
  /// **'الوصول المتوقع'**
  String get ordEta;

  /// No description provided for @ordRetry.
  ///
  /// In ar, this message translates to:
  /// **'هنجرّب تاني'**
  String get ordRetry;

  /// No description provided for @ordCourier.
  ///
  /// In ar, this message translates to:
  /// **'المندوب'**
  String get ordCourier;

  /// No description provided for @ordCall.
  ///
  /// In ar, this message translates to:
  /// **'كلّم'**
  String get ordCall;

  /// No description provided for @ordItems.
  ///
  /// In ar, this message translates to:
  /// **'الأدوية'**
  String get ordItems;

  /// No description provided for @ordEdit.
  ///
  /// In ar, this message translates to:
  /// **'عدّل الكميات'**
  String get ordEdit;

  /// No description provided for @ordSave.
  ///
  /// In ar, this message translates to:
  /// **'احفظ التعديل'**
  String get ordSave;

  /// No description provided for @ordBack.
  ///
  /// In ar, this message translates to:
  /// **'رجوع'**
  String get ordBack;

  /// No description provided for @ordEditNote.
  ///
  /// In ar, this message translates to:
  /// **'تقدر تعدّل لحد ما الصيدلي يراجع الطلب.'**
  String get ordEditNote;

  /// No description provided for @ordLess.
  ///
  /// In ar, this message translates to:
  /// **'قلّل'**
  String get ordLess;

  /// No description provided for @ordMore.
  ///
  /// In ar, this message translates to:
  /// **'زوّد'**
  String get ordMore;

  /// No description provided for @ordSub.
  ///
  /// In ar, this message translates to:
  /// **'الصيدلية بتقترح بديل بنفس المادة الفعالة:'**
  String get ordSub;

  /// No description provided for @ordYes.
  ///
  /// In ar, this message translates to:
  /// **'موافق على البديل'**
  String get ordYes;

  /// No description provided for @ordNo.
  ///
  /// In ar, this message translates to:
  /// **'لأ، رجّعلي فلوسه'**
  String get ordNo;

  /// No description provided for @ordPacked.
  ///
  /// In ar, this message translates to:
  /// **'اتجهّز'**
  String get ordPacked;

  /// No description provided for @ordPartial.
  ///
  /// In ar, this message translates to:
  /// **'جزء من الطلب مكانش موجود، وفلوسه بترجعلك.'**
  String get ordPartial;

  /// No description provided for @ordSubtotal.
  ///
  /// In ar, this message translates to:
  /// **'الأدوية'**
  String get ordSubtotal;

  /// No description provided for @ordFee.
  ///
  /// In ar, this message translates to:
  /// **'التوصيل'**
  String get ordFee;

  /// No description provided for @ordTotal.
  ///
  /// In ar, this message translates to:
  /// **'الإجمالي'**
  String get ordTotal;

  /// No description provided for @ordPay.
  ///
  /// In ar, this message translates to:
  /// **'الدفع'**
  String get ordPay;

  /// No description provided for @ordCancel.
  ///
  /// In ar, this message translates to:
  /// **'الغي الطلب'**
  String get ordCancel;

  /// No description provided for @ordCancelQ.
  ///
  /// In ar, this message translates to:
  /// **'متأكد؟ لو دفعت هترجعلك فلوسك.'**
  String get ordCancelQ;

  /// No description provided for @ordAddress.
  ///
  /// In ar, this message translates to:
  /// **'العنوان'**
  String get ordAddress;

  /// No description provided for @ordPickup.
  ///
  /// In ar, this message translates to:
  /// **'استلام من الصيدلية'**
  String get ordPickup;

  /// No description provided for @ordApproval.
  ///
  /// In ar, this message translates to:
  /// **'محتاج موافقة الصيدلي'**
  String get ordApproval;

  /// No description provided for @ordSPlaced.
  ///
  /// In ar, this message translates to:
  /// **'اتطلب'**
  String get ordSPlaced;

  /// No description provided for @ordSPharmacistVerified.
  ///
  /// In ar, this message translates to:
  /// **'الصيدلي راجعه'**
  String get ordSPharmacistVerified;

  /// No description provided for @ordSPreparing.
  ///
  /// In ar, this message translates to:
  /// **'بيتجهّز'**
  String get ordSPreparing;

  /// No description provided for @ordSReadyForPickup.
  ///
  /// In ar, this message translates to:
  /// **'جاهز للاستلام'**
  String get ordSReadyForPickup;

  /// No description provided for @ordSOutForDelivery.
  ///
  /// In ar, this message translates to:
  /// **'في الطريق'**
  String get ordSOutForDelivery;

  /// No description provided for @ordSDeliveryFailed.
  ///
  /// In ar, this message translates to:
  /// **'معرفناش نوصّله'**
  String get ordSDeliveryFailed;

  /// No description provided for @ordSDelivered.
  ///
  /// In ar, this message translates to:
  /// **'اتسلّم'**
  String get ordSDelivered;

  /// No description provided for @ordSCodRefused.
  ///
  /// In ar, this message translates to:
  /// **'اترفض عند الاستلام'**
  String get ordSCodRefused;

  /// No description provided for @ordSCancelled.
  ///
  /// In ar, this message translates to:
  /// **'اتلغى'**
  String get ordSCancelled;

  /// No description provided for @ordSEventsEdited.
  ///
  /// In ar, this message translates to:
  /// **'الطلب اتعدّل'**
  String get ordSEventsEdited;

  /// No description provided for @ordSEventsSubstituteOffered.
  ///
  /// In ar, this message translates to:
  /// **'بديل متقترح'**
  String get ordSEventsSubstituteOffered;

  /// No description provided for @ordSEventsSubstituteApproved.
  ///
  /// In ar, this message translates to:
  /// **'البديل اتوافق عليه'**
  String get ordSEventsSubstituteApproved;

  /// No description provided for @ordSEventsSubstituteRefused.
  ///
  /// In ar, this message translates to:
  /// **'البديل اترفض'**
  String get ordSEventsSubstituteRefused;

  /// No description provided for @ordSEventsPartial.
  ///
  /// In ar, this message translates to:
  /// **'جزء مش متاح'**
  String get ordSEventsPartial;

  /// No description provided for @pharTitle.
  ///
  /// In ar, this message translates to:
  /// **'اختار صيدلية'**
  String get pharTitle;

  /// No description provided for @pharNear.
  ///
  /// In ar, this message translates to:
  /// **'رتّب حسب الأقرب ليا'**
  String get pharNear;

  /// No description provided for @pharDelivers.
  ///
  /// In ar, this message translates to:
  /// **'بتوصّل لحد عندي'**
  String get pharDelivers;

  /// No description provided for @pharKm.
  ///
  /// In ar, this message translates to:
  /// **'كم'**
  String get pharKm;

  /// No description provided for @pharOpen.
  ///
  /// In ar, this message translates to:
  /// **'فاتحة'**
  String get pharOpen;

  /// No description provided for @pharClosed.
  ///
  /// In ar, this message translates to:
  /// **'قافلة دلوقتي'**
  String get pharClosed;

  /// No description provided for @pharAlways.
  ///
  /// In ar, this message translates to:
  /// **'٢٤ ساعة'**
  String get pharAlways;

  /// No description provided for @pharDelivery.
  ///
  /// In ar, this message translates to:
  /// **'توصيل'**
  String get pharDelivery;

  /// No description provided for @pharPickup.
  ///
  /// In ar, this message translates to:
  /// **'استلام من الصيدلية'**
  String get pharPickup;

  /// No description provided for @pharFree.
  ///
  /// In ar, this message translates to:
  /// **'مجاني'**
  String get pharFree;

  /// No description provided for @pharNotHere.
  ///
  /// In ar, this message translates to:
  /// **'مش بتوصّل للحي ده'**
  String get pharNotHere;

  /// No description provided for @pharMin.
  ///
  /// In ar, this message translates to:
  /// **'دقيقة'**
  String get pharMin;

  /// No description provided for @pharMatch.
  ///
  /// In ar, this message translates to:
  /// **'من أدوية روشتاتك موجودة'**
  String get pharMatch;

  /// No description provided for @pharOrder.
  ///
  /// In ar, this message translates to:
  /// **'اطلب من هنا'**
  String get pharOrder;

  /// No description provided for @pharEmpty.
  ///
  /// In ar, this message translates to:
  /// **'مفيش صيدليات مشتركة هنا'**
  String get pharEmpty;

  /// No description provided for @pharHint.
  ///
  /// In ar, this message translates to:
  /// **'جرّب محافظة أو حي تاني، أو شيل علامة التوصيل.'**
  String get pharHint;

  /// No description provided for @pharDenied.
  ///
  /// In ar, this message translates to:
  /// **'الجهاز مش سامح بالموقع. اختار المحافظة والحي.'**
  String get pharDenied;

  /// No description provided for @ordsTitle.
  ///
  /// In ar, this message translates to:
  /// **'طلباتي'**
  String get ordsTitle;

  /// No description provided for @ordsEmpty.
  ///
  /// In ar, this message translates to:
  /// **'لسه مطلبتش أدوية'**
  String get ordsEmpty;

  /// No description provided for @ordsHint.
  ///
  /// In ar, this message translates to:
  /// **'اطلب أدوية روشتتك من أقرب صيدلية وتابعها لحد ما توصل.'**
  String get ordsHint;

  /// No description provided for @ordsOrder.
  ///
  /// In ar, this message translates to:
  /// **'اطلب دواك'**
  String get ordsOrder;

  /// No description provided for @ordsItems.
  ///
  /// In ar, this message translates to:
  /// **'أصناف'**
  String get ordsItems;

  /// No description provided for @profComplete.
  ///
  /// In ar, this message translates to:
  /// **'ملفك مكتمل بنسبة'**
  String get profComplete;

  /// No description provided for @profPhoto.
  ///
  /// In ar, this message translates to:
  /// **'الصورة'**
  String get profPhoto;

  /// No description provided for @profChange.
  ///
  /// In ar, this message translates to:
  /// **'غيّر الصورة'**
  String get profChange;

  /// No description provided for @profRemove.
  ///
  /// In ar, this message translates to:
  /// **'امسح الصورة'**
  String get profRemove;

  /// No description provided for @profPhotoHint.
  ///
  /// In ar, this message translates to:
  /// **'الصورة بتتصغّر على جهازك قبل ما تتبعت.'**
  String get profPhotoHint;

  /// No description provided for @profBadPhoto.
  ///
  /// In ar, this message translates to:
  /// **'الملف ده مش صورة. جرّب JPEG أو PNG.'**
  String get profBadPhoto;

  /// No description provided for @profIdentity.
  ///
  /// In ar, this message translates to:
  /// **'الاسم والهوية'**
  String get profIdentity;

  /// No description provided for @profAr.
  ///
  /// In ar, this message translates to:
  /// **'الاسم بالكامل بالعربي'**
  String get profAr;

  /// No description provided for @profEn.
  ///
  /// In ar, this message translates to:
  /// **'الاسم بالكامل بالإنجليزي'**
  String get profEn;

  /// No description provided for @profNid.
  ///
  /// In ar, this message translates to:
  /// **'الرقم القومي'**
  String get profNid;

  /// No description provided for @profNidSaved.
  ///
  /// In ar, this message translates to:
  /// **'محفوظ. مش بنعرض غير آخر ٤ أرقام.'**
  String get profNidSaved;

  /// No description provided for @profNidHint.
  ///
  /// In ar, this message translates to:
  /// **'١٤ رقم. بيتحفظ مشفّر.'**
  String get profNidHint;

  /// No description provided for @profNidBad.
  ///
  /// In ar, this message translates to:
  /// **'الرقم القومي ١٤ رقم'**
  String get profNidBad;

  /// No description provided for @profPhones.
  ///
  /// In ar, this message translates to:
  /// **'التليفونات'**
  String get profPhones;

  /// No description provided for @profPhone.
  ///
  /// In ar, this message translates to:
  /// **'الموبايل الأساسي'**
  String get profPhone;

  /// No description provided for @profSecond.
  ///
  /// In ar, this message translates to:
  /// **'موبايل تاني (اختياري)'**
  String get profSecond;

  /// No description provided for @profPhoneHint.
  ///
  /// In ar, this message translates to:
  /// **'010 أو 011 أو 012 أو 015'**
  String get profPhoneHint;

  /// No description provided for @profBackup.
  ///
  /// In ar, this message translates to:
  /// **'حد نكلمه لو معرفناش نوصلك'**
  String get profBackup;

  /// No description provided for @profBackupOn.
  ///
  /// In ar, this message translates to:
  /// **'ضيف شخص للطوارئ'**
  String get profBackupOn;

  /// No description provided for @profBackupName.
  ///
  /// In ar, this message translates to:
  /// **'اسمه'**
  String get profBackupName;

  /// No description provided for @profRelation.
  ///
  /// In ar, this message translates to:
  /// **'صلته بيك'**
  String get profRelation;

  /// No description provided for @profBackupPhone.
  ///
  /// In ar, this message translates to:
  /// **'موبايله'**
  String get profBackupPhone;

  /// No description provided for @profClear.
  ///
  /// In ar, this message translates to:
  /// **'امسح'**
  String get profClear;

  /// No description provided for @profAddress.
  ///
  /// In ar, this message translates to:
  /// **'العنوان'**
  String get profAddress;

  /// No description provided for @profAddAddress.
  ///
  /// In ar, this message translates to:
  /// **'ضيف عنواني'**
  String get profAddAddress;

  /// No description provided for @profMoney.
  ///
  /// In ar, this message translates to:
  /// **'حساب استرجاع الفلوس'**
  String get profMoney;

  /// No description provided for @profIpa.
  ///
  /// In ar, this message translates to:
  /// **'عنوان إنستاباي بتاعك'**
  String get profIpa;

  /// No description provided for @profIpaHint.
  ///
  /// In ar, this message translates to:
  /// **'لو في مبلغ راجعلك بيتبعت هنا. مثال: name@instapay'**
  String get profIpaHint;

  /// No description provided for @profSave.
  ///
  /// In ar, this message translates to:
  /// **'احفظ'**
  String get profSave;

  /// No description provided for @profSaved.
  ///
  /// In ar, this message translates to:
  /// **'اتحفظ'**
  String get profSaved;

  /// No description provided for @profWork.
  ///
  /// In ar, this message translates to:
  /// **'بيانات الشغل'**
  String get profWork;

  /// No description provided for @profLicense.
  ///
  /// In ar, this message translates to:
  /// **'رقم الترخيص'**
  String get profLicense;

  /// No description provided for @profSpecialty.
  ///
  /// In ar, this message translates to:
  /// **'التخصص'**
  String get profSpecialty;

  /// No description provided for @profPlace.
  ///
  /// In ar, this message translates to:
  /// **'مكان الشغل'**
  String get profPlace;

  /// No description provided for @profClinic.
  ///
  /// In ar, this message translates to:
  /// **'العيادة: الاسم والمكان والأسعار وإنستاباي'**
  String get profClinic;

  /// No description provided for @profHours.
  ///
  /// In ar, this message translates to:
  /// **'المواعيد وأيام الإجازة'**
  String get profHours;

  /// No description provided for @profPharmacy.
  ///
  /// In ar, this message translates to:
  /// **'الصيدلية: المكان والتوصيل وإنستاباي'**
  String get profPharmacy;

  /// No description provided for @profRights.
  ///
  /// In ar, this message translates to:
  /// **'صلاحياتك'**
  String get profRights;

  /// No description provided for @addrGov.
  ///
  /// In ar, this message translates to:
  /// **'المحافظة'**
  String get addrGov;

  /// No description provided for @addrDistrict.
  ///
  /// In ar, this message translates to:
  /// **'الحي / المركز'**
  String get addrDistrict;

  /// No description provided for @addrChoose.
  ///
  /// In ar, this message translates to:
  /// **'اختار…'**
  String get addrChoose;

  /// No description provided for @addrStreet.
  ///
  /// In ar, this message translates to:
  /// **'الشارع'**
  String get addrStreet;

  /// No description provided for @addrBuilding.
  ///
  /// In ar, this message translates to:
  /// **'رقم العمارة'**
  String get addrBuilding;

  /// No description provided for @addrFloor.
  ///
  /// In ar, this message translates to:
  /// **'الدور'**
  String get addrFloor;

  /// No description provided for @addrApartment.
  ///
  /// In ar, this message translates to:
  /// **'الشقة'**
  String get addrApartment;

  /// No description provided for @addrLandmark.
  ///
  /// In ar, this message translates to:
  /// **'علامة مميزة'**
  String get addrLandmark;

  /// No description provided for @addrLandmarkHint.
  ///
  /// In ar, this message translates to:
  /// **'زي: جنب الجامع، فوق الصيدلية'**
  String get addrLandmarkHint;

  /// No description provided for @mapMap.
  ///
  /// In ar, this message translates to:
  /// **'الخريطة'**
  String get mapMap;

  /// No description provided for @mapHere.
  ///
  /// In ar, this message translates to:
  /// **'استخدم مكاني الحالي'**
  String get mapHere;

  /// No description provided for @mapSearch.
  ///
  /// In ar, this message translates to:
  /// **'دوّر على عنوان أو مكان'**
  String get mapSearch;

  /// No description provided for @mapFind.
  ///
  /// In ar, this message translates to:
  /// **'بحث'**
  String get mapFind;

  /// No description provided for @mapDrag.
  ///
  /// In ar, this message translates to:
  /// **'اسحب العلامة أو دوس على الخريطة لتحديد المكان بالظبط.'**
  String get mapDrag;

  /// No description provided for @mapDenied.
  ///
  /// In ar, this message translates to:
  /// **'الجهاز مش سامح بالموقع. فعّله من إعدادات الموقع، أو حدد المكان على الخريطة.'**
  String get mapDenied;

  /// No description provided for @mapFar.
  ///
  /// In ar, this message translates to:
  /// **'مكانك الحالي بره مصر. حدد العنوان على الخريطة.'**
  String get mapFar;

  /// No description provided for @mapNone.
  ///
  /// In ar, this message translates to:
  /// **'ملقيناش العنوان ده. جرّب اسم الشارع والمدينة.'**
  String get mapNone;

  /// No description provided for @mapTrouble.
  ///
  /// In ar, this message translates to:
  /// **'صور الخريطة مش بتحمّل دلوقتي. اكتب العنوان بالتفصيل وهيوصل عادي.'**
  String get mapTrouble;

  /// No description provided for @queueNow.
  ///
  /// In ar, this message translates to:
  /// **'دورك دلوقتي، اتفضل'**
  String get queueNow;

  /// No description provided for @queueWait.
  ///
  /// In ar, this message translates to:
  /// **'دورك تقريباً الساعة'**
  String get queueWait;

  /// No description provided for @queueMin.
  ///
  /// In ar, this message translates to:
  /// **'دقيقة'**
  String get queueMin;

  /// No description provided for @queueAhead.
  ///
  /// In ar, this message translates to:
  /// **'قبلك'**
  String get queueAhead;

  /// No description provided for @queueServing.
  ///
  /// In ar, this message translates to:
  /// **'بيكشف دلوقتي رقم'**
  String get queueServing;

  /// No description provided for @visitNew.
  ///
  /// In ar, this message translates to:
  /// **'كشف جديد'**
  String get visitNew;

  /// No description provided for @visitFollowUp.
  ///
  /// In ar, this message translates to:
  /// **'استشارة'**
  String get visitFollowUp;

  /// No description provided for @visitToNew.
  ///
  /// In ar, this message translates to:
  /// **'غيّرها لكشف'**
  String get visitToNew;

  /// No description provided for @visitToFollow.
  ///
  /// In ar, this message translates to:
  /// **'غيّرها لاستشارة'**
  String get visitToFollow;

  /// No description provided for @mineRx.
  ///
  /// In ar, this message translates to:
  /// **'روشتات جاهزة للصرف'**
  String get mineRx;

  /// No description provided for @mineRxHint.
  ///
  /// In ar, this message translates to:
  /// **'اطلبها من أقرب صيدلية بضغطة، توصيل أو استلام.'**
  String get mineRxHint;

  /// No description provided for @mineOrder.
  ///
  /// In ar, this message translates to:
  /// **'اطلب من الصيدلية'**
  String get mineOrder;

  /// No description provided for @mineOrders.
  ///
  /// In ar, this message translates to:
  /// **'آخر طلباتي'**
  String get mineOrders;

  /// No description provided for @minePays.
  ///
  /// In ar, this message translates to:
  /// **'آخر مدفوعاتي'**
  String get minePays;

  /// No description provided for @mineNone.
  ///
  /// In ar, this message translates to:
  /// **'لسه مفيش'**
  String get mineNone;

  /// No description provided for @eviSources.
  ///
  /// In ar, this message translates to:
  /// **'المصادر'**
  String get eviSources;

  /// No description provided for @eviConfidenceHigh.
  ///
  /// In ar, this message translates to:
  /// **'ثقة عالية'**
  String get eviConfidenceHigh;

  /// No description provided for @eviConfidenceMedium.
  ///
  /// In ar, this message translates to:
  /// **'ثقة متوسطة'**
  String get eviConfidenceMedium;

  /// No description provided for @eviConfidenceLow.
  ///
  /// In ar, this message translates to:
  /// **'ثقة ضعيفة، راجعها بنفسك'**
  String get eviConfidenceLow;

  /// No description provided for @eviKindDrug.
  ///
  /// In ar, this message translates to:
  /// **'دوا'**
  String get eviKindDrug;

  /// No description provided for @eviKindInteraction.
  ///
  /// In ar, this message translates to:
  /// **'تعارض'**
  String get eviKindInteraction;

  /// No description provided for @eviKindTriage.
  ///
  /// In ar, this message translates to:
  /// **'دليل أعراض'**
  String get eviKindTriage;

  /// No description provided for @eviKindAlternative.
  ///
  /// In ar, this message translates to:
  /// **'بديل'**
  String get eviKindAlternative;

  /// No description provided for @errPayStateInvalid.
  ///
  /// In ar, this message translates to:
  /// **'حالة الدفع اتغيرت. حدّث الصفحة وشوف آخر حالة.'**
  String get errPayStateInvalid;

  /// No description provided for @errPayReferenceUsed.
  ///
  /// In ar, this message translates to:
  /// **'رقم العملية ده اتسجل قبل كده. راجعه واكتب رقم العملية الجديدة.'**
  String get errPayReferenceUsed;

  /// No description provided for @errPayMethodUnavailable.
  ///
  /// In ar, this message translates to:
  /// **'طريقة الدفع دي مش متاحة دلوقتي. اختار طريقة تانية، وحجزك أو سلتك زي ما هي.'**
  String get errPayMethodUnavailable;

  /// No description provided for @errStillWorking.
  ///
  /// In ar, this message translates to:
  /// **'الطلب ده لسه بيتنفّذ. استنى دقيقة، وبعدين اضغط نفس الزرار تاني.'**
  String get errStillWorking;

  /// No description provided for @errPayGatewayUnresolved.
  ///
  /// In ar, this message translates to:
  /// **'شركة الدفع لسه ما أكدتش. ما تدفعش تاني، وهنبلغك أول ما نعرف.'**
  String get errPayGatewayUnresolved;

  /// No description provided for @errOrderNotAvailable.
  ///
  /// In ar, this message translates to:
  /// **'الصيدلية مش بتستقبل الطلب ده دلوقتي. جرّب صيدلية تانية أو الاستلام من الفرع.'**
  String get errOrderNotAvailable;

  /// No description provided for @errOrderOutOfStock.
  ///
  /// In ar, this message translates to:
  /// **'الكمية دي خلصت. قلل الكمية أو اختار صيدلية تانية.'**
  String get errOrderOutOfStock;

  /// No description provided for @errOrderStateInvalid.
  ///
  /// In ar, this message translates to:
  /// **'مش ممكن تعمل كده في المرحلة دي من الطلب.'**
  String get errOrderStateInvalid;

  /// No description provided for @errOrderCodBlocked.
  ///
  /// In ar, this message translates to:
  /// **'الدفع عند الاستلام متوقف لحسابك بسبب طلبات مرفوضة. ادفع بإنستاباي أو أونلاين.'**
  String get errOrderCodBlocked;

  /// No description provided for @authRolesSecretary.
  ///
  /// In ar, this message translates to:
  /// **'سكرتارية'**
  String get authRolesSecretary;

  /// No description provided for @authRolesPharmacyManager.
  ///
  /// In ar, this message translates to:
  /// **'مدير صيدلية'**
  String get authRolesPharmacyManager;

  /// No description provided for @authRolesPharmacyStaff.
  ///
  /// In ar, this message translates to:
  /// **'موظف صيدلية'**
  String get authRolesPharmacyStaff;

  /// No description provided for @homeActOrder.
  ///
  /// In ar, this message translates to:
  /// **'اطلب دواك'**
  String get homeActOrder;

  /// No description provided for @homeActOrders.
  ///
  /// In ar, this message translates to:
  /// **'طلباتي'**
  String get homeActOrders;

  /// No description provided for @homeActPayments.
  ///
  /// In ar, this message translates to:
  /// **'مدفوعاتي'**
  String get homeActPayments;

  /// No description provided for @homeActProfile.
  ///
  /// In ar, this message translates to:
  /// **'بياناتي'**
  String get homeActProfile;

  /// No description provided for @apptPay.
  ///
  /// In ar, this message translates to:
  /// **'ادفع الكشف'**
  String get apptPay;

  /// No description provided for @apptPaySee.
  ///
  /// In ar, this message translates to:
  /// **'الدفع والإيصال'**
  String get apptPaySee;

  /// No description provided for @apptKind.
  ///
  /// In ar, this message translates to:
  /// **'نوع الزيارة'**
  String get apptKind;

  /// No description provided for @rcpTitle.
  ///
  /// In ar, this message translates to:
  /// **'إيصال رقمي'**
  String get rcpTitle;

  /// No description provided for @rcpNo.
  ///
  /// In ar, this message translates to:
  /// **'رقم الإيصال'**
  String get rcpNo;

  /// No description provided for @rcpPrint.
  ///
  /// In ar, this message translates to:
  /// **'اطبع أو احفظ PDF'**
  String get rcpPrint;

  /// No description provided for @rcpScan.
  ///
  /// In ar, this message translates to:
  /// **'امسح الكود عشان تتأكد إن الإيصال سليم.'**
  String get rcpScan;

  /// No description provided for @rcpSaved.
  ///
  /// In ar, this message translates to:
  /// **'نسخة محفوظة: تعذر الوصول لقاعدة البيانات دلوقتي.'**
  String get rcpSaved;

  /// No description provided for @rcpPayer.
  ///
  /// In ar, this message translates to:
  /// **'الدافع'**
  String get rcpPayer;

  /// No description provided for @rcpPayee.
  ///
  /// In ar, this message translates to:
  /// **'المستلم'**
  String get rcpPayee;

  /// No description provided for @rcpAt.
  ///
  /// In ar, this message translates to:
  /// **'التاريخ'**
  String get rcpAt;

  /// No description provided for @rcpMethod.
  ///
  /// In ar, this message translates to:
  /// **'الطريقة'**
  String get rcpMethod;

  /// No description provided for @rcpVerify.
  ///
  /// In ar, this message translates to:
  /// **'افتح صفحة التأكد'**
  String get rcpVerify;

  /// No description provided for @payLeftTime.
  ///
  /// In ar, this message translates to:
  /// **'فاضل'**
  String get payLeftTime;

  /// No description provided for @payYes.
  ///
  /// In ar, this message translates to:
  /// **'متأكد'**
  String get payYes;

  /// No description provided for @payNo.
  ///
  /// In ar, this message translates to:
  /// **'لأ، رجوع'**
  String get payNo;

  /// No description provided for @roleGeneral.
  ///
  /// In ar, this message translates to:
  /// **'عام'**
  String get roleGeneral;

  /// No description provided for @appIcon.
  ///
  /// In ar, this message translates to:
  /// **'أيقونة التطبيق حسب دورك'**
  String get appIcon;

  /// No description provided for @appIconHint.
  ///
  /// In ar, this message translates to:
  /// **'بتتغير على الشاشة الرئيسية للموبايل. ممكن الشاشة تاخد ثواني لحد ما تتحدّث.'**
  String get appIconHint;

  /// No description provided for @callNone.
  ///
  /// In ar, this message translates to:
  /// **'الجهاز ده مابيعملش مكالمات. الرقم هو {number}.'**
  String callNone(String number);

  /// No description provided for @callCopy.
  ///
  /// In ar, this message translates to:
  /// **'انسخ الرقم'**
  String get callCopy;

  /// No description provided for @callCopied.
  ///
  /// In ar, this message translates to:
  /// **'اتنسخ'**
  String get callCopied;

  /// No description provided for @callClose.
  ///
  /// In ar, this message translates to:
  /// **'قفل'**
  String get callClose;

  /// No description provided for @callAmbulance.
  ///
  /// In ar, this message translates to:
  /// **'الإسعاف المصري، مجاني وشغال ليل ونهار'**
  String get callAmbulance;

  /// No description provided for @callBody.
  ///
  /// In ar, this message translates to:
  /// **'ممكن الكمبيوتر ده مايكونش عليه برنامج مكالمات. اطلب الرقم من أي تليفون.'**
  String get callBody;

  /// No description provided for @ecCall.
  ///
  /// In ar, this message translates to:
  /// **'اتصل بالإسعاف: 123'**
  String get ecCall;

  /// No description provided for @ecNid.
  ///
  /// In ar, this message translates to:
  /// **'الرقم القومي'**
  String get ecNid;

  /// No description provided for @ecLive.
  ///
  /// In ar, this message translates to:
  /// **'محدّث'**
  String get ecLive;

  /// No description provided for @ecSaved.
  ///
  /// In ar, this message translates to:
  /// **'محفوظ على الجهاز'**
  String get ecSaved;

  /// No description provided for @ecQrOffline.
  ///
  /// In ar, this message translates to:
  /// **'أي كاميرا موبايل بتقرا الكود ده من غير نت'**
  String get ecQrOffline;

  /// No description provided for @ecQrSigned.
  ///
  /// In ar, this message translates to:
  /// **'لتطبيق فريق الطوارئ: موقّع ومايتزوّرش'**
  String get ecQrSigned;

  /// No description provided for @ecKeep.
  ///
  /// In ar, this message translates to:
  /// **'سيب الكارت على الجهاز بعد ما أخرج'**
  String get ecKeep;

  /// No description provided for @ecKeepNote.
  ///
  /// In ar, this message translates to:
  /// **'على موبايلك انت بس، لأن أي حد يفتح الجهاز هيقدر يقرا الكارت.'**
  String get ecKeepNote;

  /// No description provided for @ecEmpty.
  ///
  /// In ar, this message translates to:
  /// **'مفيش كارت محفوظ على الجهاز.'**
  String get ecEmpty;

  /// No description provided for @ecEmptyBody.
  ///
  /// In ar, this message translates to:
  /// **'سجّل دخول مرة واحدة كمريض وانت متصل، والكارت هيتحفظ هنا ويفتح من غير نت كمان.'**
  String get ecEmptyBody;

  /// No description provided for @ecSignIn.
  ///
  /// In ar, this message translates to:
  /// **'سجّل دخول وافتح الكارت'**
  String get ecSignIn;

  /// No description provided for @ecNoDetails.
  ///
  /// In ar, this message translates to:
  /// **'تفاصيل الكارت لسه ما نزلتش.'**
  String get ecNoDetails;

  /// No description provided for @ecNoDetailsBody.
  ///
  /// In ar, this message translates to:
  /// **'ده مش معناه إن مفيش حساسية أو أمراض. افتح الكارت تاني وانت متصل بالنت.'**
  String get ecNoDetailsBody;

  /// No description provided for @ecRetry.
  ///
  /// In ar, this message translates to:
  /// **'جرّب تاني'**
  String get ecRetry;

  /// No description provided for @errApptFollowUp.
  ///
  /// In ar, this message translates to:
  /// **'لا يمكن حجز استشارة بدون كشف حديث مع نفس الطبيب. يمكنك حجز كشف جديد.'**
  String get errApptFollowUp;

  /// No description provided for @fuOk.
  ///
  /// In ar, this message translates to:
  /// **'متاح حتى {until} (متبقي {days} أيام من كشفك بتاريخ {exam})'**
  String fuOk(String until, int days, String exam);

  /// No description provided for @fuToday.
  ///
  /// In ar, this message translates to:
  /// **'آخر يوم للاستشارة هو النهارده (كشفك كان بتاريخ {exam})'**
  String fuToday(String exam);

  /// No description provided for @fuNone.
  ///
  /// In ar, this message translates to:
  /// **'لا يمكن حجز استشارة بدون كشف حديث مع نفس الطبيب خلال آخر {days} يوم — يمكنك حجز كشف جديد'**
  String fuNone(int days);

  /// No description provided for @fuUsed.
  ///
  /// In ar, this message translates to:
  /// **'استخدمت الاستشارة بتاعة كشفك بتاريخ {exam} — يمكنك حجز كشف جديد'**
  String fuUsed(String exam);

  /// No description provided for @fuPending.
  ///
  /// In ar, this message translates to:
  /// **'الاستشارة بتتفتح بعد ما الكشف يتم. كشفك مع الطبيب ده لسه ماخلصش.'**
  String get fuPending;

  /// No description provided for @fuNotOffered.
  ///
  /// In ar, this message translates to:
  /// **'العيادة دي مابتقدمش استشارات — يمكنك حجز كشف جديد'**
  String get fuNotOffered;

  /// No description provided for @fuBookExam.
  ///
  /// In ar, this message translates to:
  /// **'احجز كشف جديد'**
  String get fuBookExam;

  /// No description provided for @payInstapayLink.
  ///
  /// In ar, this message translates to:
  /// **'ادفع من تطبيق إنستاباي'**
  String get payInstapayLink;

  /// No description provided for @healthTitle.
  ///
  /// In ar, this message translates to:
  /// **'القياسات والتحاليل'**
  String get healthTitle;

  /// No description provided for @healthYes.
  ///
  /// In ar, this message translates to:
  /// **'أيوه'**
  String get healthYes;

  /// No description provided for @homeActHealth.
  ///
  /// In ar, this message translates to:
  /// **'الضغط والسكر والتحاليل'**
  String get homeActHealth;

  /// No description provided for @vitBp.
  ///
  /// In ar, this message translates to:
  /// **'الضغط'**
  String get vitBp;

  /// No description provided for @vitSugar.
  ///
  /// In ar, this message translates to:
  /// **'السكر'**
  String get vitSugar;

  /// No description provided for @vitHeart.
  ///
  /// In ar, this message translates to:
  /// **'النبض'**
  String get vitHeart;

  /// No description provided for @vitOxygen.
  ///
  /// In ar, this message translates to:
  /// **'الأكسجين'**
  String get vitOxygen;

  /// No description provided for @vitWeight.
  ///
  /// In ar, this message translates to:
  /// **'الوزن'**
  String get vitWeight;

  /// No description provided for @vitUnitBp.
  ///
  /// In ar, this message translates to:
  /// **'مم زئبق'**
  String get vitUnitBp;

  /// No description provided for @vitUnitSugar.
  ///
  /// In ar, this message translates to:
  /// **'مجم/دل'**
  String get vitUnitSugar;

  /// No description provided for @vitUnitHeart.
  ///
  /// In ar, this message translates to:
  /// **'في الدقيقة'**
  String get vitUnitHeart;

  /// No description provided for @vitUnitWeight.
  ///
  /// In ar, this message translates to:
  /// **'كجم'**
  String get vitUnitWeight;

  /// No description provided for @vitUpper.
  ///
  /// In ar, this message translates to:
  /// **'الرقم الكبير'**
  String get vitUpper;

  /// No description provided for @vitLower.
  ///
  /// In ar, this message translates to:
  /// **'الرقم الصغير'**
  String get vitLower;

  /// No description provided for @vitFasting.
  ///
  /// In ar, this message translates to:
  /// **'صايم'**
  String get vitFasting;

  /// No description provided for @vitAfterMeal.
  ///
  /// In ar, this message translates to:
  /// **'بعد الأكل'**
  String get vitAfterMeal;

  /// No description provided for @vitRandom.
  ///
  /// In ar, this message translates to:
  /// **'أي وقت'**
  String get vitRandom;

  /// No description provided for @vitLevelOk.
  ///
  /// In ar, this message translates to:
  /// **'في المعتاد'**
  String get vitLevelOk;

  /// No description provided for @vitLevelLow.
  ///
  /// In ar, this message translates to:
  /// **'أقل من المعتاد'**
  String get vitLevelLow;

  /// No description provided for @vitLevelHigh.
  ///
  /// In ar, this message translates to:
  /// **'أعلى من المعتاد'**
  String get vitLevelHigh;

  /// No description provided for @vitLevelUrgent.
  ///
  /// In ar, this message translates to:
  /// **'محتاج تتصرف دلوقتي'**
  String get vitLevelUrgent;

  /// No description provided for @vitAdd.
  ///
  /// In ar, this message translates to:
  /// **'سجّل قياس'**
  String get vitAdd;

  /// No description provided for @vitSave.
  ///
  /// In ar, this message translates to:
  /// **'احفظ القياس'**
  String get vitSave;

  /// No description provided for @vitSaved.
  ///
  /// In ar, this message translates to:
  /// **'اتسجّل'**
  String get vitSaved;

  /// No description provided for @vitBad.
  ///
  /// In ar, this message translates to:
  /// **'راجع الرقم. في الضغط، الرقم الأول أكبر من التاني.'**
  String get vitBad;

  /// No description provided for @vitUrgent.
  ///
  /// In ar, this message translates to:
  /// **'الرقم ده خطر. لو حاسس بألم في الصدر أو دوخة أو صعوبة في النفس، اتصل بالإسعاف دلوقتي. ولو كويس، ارتاح خمس دقايق وقيس تاني وكلّم دكتورك.'**
  String get vitUrgent;

  /// No description provided for @vitTrends.
  ///
  /// In ar, this message translates to:
  /// **'قياساتي في 3 شهور'**
  String get vitTrends;

  /// No description provided for @vitNone.
  ///
  /// In ar, this message translates to:
  /// **'لسه مفيش قياسات. سجّل أول واحد.'**
  String get vitNone;

  /// No description provided for @vitTable.
  ///
  /// In ar, this message translates to:
  /// **'كل القراءات'**
  String get vitTable;

  /// No description provided for @vitRemove.
  ///
  /// In ar, this message translates to:
  /// **'امسح'**
  String get vitRemove;

  /// No description provided for @vitRemoveAsk.
  ///
  /// In ar, this message translates to:
  /// **'تمسح القياس ده؟'**
  String get vitRemoveAsk;

  /// No description provided for @vitGeneral.
  ///
  /// In ar, this message translates to:
  /// **'الحدود دي عامة للكبار ومش تشخيص. دكتورك ممكن يحدد لك أرقام تانية.'**
  String get vitGeneral;

  /// No description provided for @labTitle.
  ///
  /// In ar, this message translates to:
  /// **'التحاليل'**
  String get labTitle;

  /// No description provided for @labName.
  ///
  /// In ar, this message translates to:
  /// **'اسم التحليل'**
  String get labName;

  /// No description provided for @labNameHint.
  ///
  /// In ar, this message translates to:
  /// **'مثال: صورة دم كاملة'**
  String get labNameHint;

  /// No description provided for @labNameFirst.
  ///
  /// In ar, this message translates to:
  /// **'اكتب اسم التحليل الأول.'**
  String get labNameFirst;

  /// No description provided for @labCamera.
  ///
  /// In ar, this message translates to:
  /// **'صوّر التحليل'**
  String get labCamera;

  /// No description provided for @labGallery.
  ///
  /// In ar, this message translates to:
  /// **'من الصور'**
  String get labGallery;

  /// No description provided for @labPdf.
  ///
  /// In ar, this message translates to:
  /// **'ملف PDF'**
  String get labPdf;

  /// No description provided for @labFileHint.
  ///
  /// In ar, this message translates to:
  /// **'لحد 3 ميجا. بيتحفظ مشفّر ومحدش يشوفه غيرك والدكتور اللي تديله إذن.'**
  String get labFileHint;

  /// No description provided for @labTooBig.
  ///
  /// In ar, this message translates to:
  /// **'الملف أكبر من 3 ميجا.'**
  String get labTooBig;

  /// No description provided for @labNone.
  ///
  /// In ar, this message translates to:
  /// **'لسه مفيش تحاليل محفوظة.'**
  String get labNone;

  /// No description provided for @labOpen.
  ///
  /// In ar, this message translates to:
  /// **'افتح الصورة'**
  String get labOpen;

  /// No description provided for @labOpenPdf.
  ///
  /// In ar, this message translates to:
  /// **'افتحه في الموقع'**
  String get labOpenPdf;

  /// No description provided for @labExplain.
  ///
  /// In ar, this message translates to:
  /// **'اشرحه بكلام بسيط'**
  String get labExplain;

  /// No description provided for @labExplaining.
  ///
  /// In ar, this message translates to:
  /// **'بنقرا التحليل…'**
  String get labExplaining;

  /// No description provided for @labRemoveAsk.
  ///
  /// In ar, this message translates to:
  /// **'تمسح التحليل ده وملفه؟'**
  String get labRemoveAsk;

  /// No description provided for @labConsent.
  ///
  /// In ar, this message translates to:
  /// **'الملف هيتبعت لخدمة ذكاء اصطناعي عشان تقراه. موافق؟'**
  String get labConsent;

  /// No description provided for @labNoAi.
  ///
  /// In ar, this message translates to:
  /// **'خدمة القراية مش متاحة دلوقتي. ده كلام عام، جرّب تاني بعد شوية.'**
  String get labNoAi;

  /// No description provided for @labNotDoctor.
  ///
  /// In ar, this message translates to:
  /// **'الشرح من ذكاء اصطناعي وممكن يغلط، ومش تشخيص. ورّي التحليل لدكتور.'**
  String get labNotDoctor;

  /// No description provided for @devTitle.
  ///
  /// In ar, this message translates to:
  /// **'الأجهزة الداخلة على حسابك'**
  String get devTitle;

  /// No description provided for @devHint.
  ///
  /// In ar, this message translates to:
  /// **'لو شفت جهاز مش بتاعك، خرّجه وغيّر كلمة السر.'**
  String get devHint;

  /// No description provided for @devSeen.
  ///
  /// In ar, this message translates to:
  /// **'آخر استخدام'**
  String get devSeen;

  /// No description provided for @devHere.
  ///
  /// In ar, this message translates to:
  /// **'الجهاز ده'**
  String get devHere;

  /// No description provided for @devMore.
  ///
  /// In ar, this message translates to:
  /// **'اعرض الباقي'**
  String get devMore;

  /// No description provided for @devUnknown.
  ///
  /// In ar, this message translates to:
  /// **'جهاز غير معروف'**
  String get devUnknown;

  /// No description provided for @devEnd.
  ///
  /// In ar, this message translates to:
  /// **'خرّجه'**
  String get devEnd;

  /// No description provided for @devEndAsk.
  ///
  /// In ar, this message translates to:
  /// **'الجهاز ده هيحتاج يسجل دخول من جديد. متأكد؟'**
  String get devEndAsk;

  /// No description provided for @devOthers.
  ///
  /// In ar, this message translates to:
  /// **'خرّج كل الأجهزة التانية'**
  String get devOthers;

  /// No description provided for @devOthersAsk.
  ///
  /// In ar, this message translates to:
  /// **'كل الأجهزة هتخرج ما عدا ده. متأكد؟'**
  String get devOthersAsk;

  /// No description provided for @devAll.
  ///
  /// In ar, this message translates to:
  /// **'خرّج كل الأجهزة وأنا كمان'**
  String get devAll;

  /// No description provided for @devAllAsk.
  ///
  /// In ar, this message translates to:
  /// **'هتخرج من هنا ومن كل مكان. متأكد؟'**
  String get devAllAsk;

  /// No description provided for @voiceTalk.
  ///
  /// In ar, this message translates to:
  /// **'اتكلم بدل ما تكتب'**
  String get voiceTalk;

  /// No description provided for @voiceStop.
  ///
  /// In ar, this message translates to:
  /// **'كفاية كده'**
  String get voiceStop;

  /// No description provided for @voiceListening.
  ///
  /// In ar, this message translates to:
  /// **'سامعك… اتكلم'**
  String get voiceListening;

  /// No description provided for @voiceRead.
  ///
  /// In ar, this message translates to:
  /// **'اقراهولي'**
  String get voiceRead;

  /// No description provided for @voiceQuiet.
  ///
  /// In ar, this message translates to:
  /// **'وقّف القراية'**
  String get voiceQuiet;

  /// No description provided for @voiceBlocked.
  ///
  /// In ar, this message translates to:
  /// **'اسمح للتطبيق بالميكروفون من إعدادات الموبايل، أو اكتب.'**
  String get voiceBlocked;

  /// No description provided for @voiceSilence.
  ///
  /// In ar, this message translates to:
  /// **'ما سمعتش حاجة. قرّب من الموبايل وجرّب تاني.'**
  String get voiceSilence;

  /// No description provided for @voiceService.
  ///
  /// In ar, this message translates to:
  /// **'خدمة الصوت مش شغالة على الجهاز ده. اكتب سؤالك.'**
  String get voiceService;

  /// No description provided for @logVitals.
  ///
  /// In ar, this message translates to:
  /// **'شاف قياساتك'**
  String get logVitals;

  /// No description provided for @logLabOpened.
  ///
  /// In ar, this message translates to:
  /// **'فتح تحليل من تحاليلك'**
  String get logLabOpened;

  /// No description provided for @logWhy.
  ///
  /// In ar, this message translates to:
  /// **'السبب'**
  String get logWhy;

  /// No description provided for @whyUnconscious.
  ///
  /// In ar, this message translates to:
  /// **'فاقد الوعي'**
  String get whyUnconscious;

  /// No description provided for @whyCannotSpeak.
  ///
  /// In ar, this message translates to:
  /// **'مش قادر يتكلم'**
  String get whyCannotSpeak;

  /// No description provided for @whyConfused.
  ///
  /// In ar, this message translates to:
  /// **'وعيه مش كامل'**
  String get whyConfused;

  /// No description provided for @whyLanguage.
  ///
  /// In ar, this message translates to:
  /// **'مشكلة في اللغة'**
  String get whyLanguage;

  /// No description provided for @whyOther.
  ///
  /// In ar, this message translates to:
  /// **'سبب تاني'**
  String get whyOther;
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
