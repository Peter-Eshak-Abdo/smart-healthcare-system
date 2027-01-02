import 'package:firebase_auth/firebase_auth.dart';

import '../../features/auth/data/auth_repository.dart';
import '../../l10n/app_localizations.dart';
import '../network/api_exception.dart';

/// Visual/semantic family of an error — drives icon, colour and default advice.
enum ProblemCategory {
  network,
  auth,
  forbidden,
  validation,
  conflict,
  notFound,
  rateLimit,
  maintenance,
  server,
}

/// What the user can do next; rendered as buttons by [ShProblemCard].
enum ProblemAction { retry, login, register, home, wait }

class ProblemFieldIssue {
  const ProblemFieldIssue(this.label, this.message);
  final String label;
  final String message;
}

class DescribedProblem {
  const DescribedProblem({
    required this.title,
    required this.help,
    required this.category,
    required this.actions,
    this.fields = const <ProblemFieldIssue>[],
    this.requestId,
  });

  final String title;
  final String help;
  final ProblemCategory category;
  final List<ProblemAction> actions;
  final List<ProblemFieldIssue> fields;
  final String? requestId;

  /// Server field paths in this problem (e.g. `email`), to decide which form step to show.
  static Set<String> fieldPathsOf(Object error) => error is ApiException
      ? error.fieldErrors.map((ApiFieldError e) => e.path).toSet()
      : <String>{};
}

/// Machine reason of an error: backend `detail` / first field message / code / Firebase code.
String problemKey(Object error) {
  if (error is AuthFlowException) return error.key;
  if (error is ApiException) {
    if (RegExp('^(APPT|PAY|ORDER|IDEMPOTENCY)_').hasMatch(error.code)) return error.code;
    final RegExp machine = RegExp(r'^[a-z_]+$');
    if (machine.hasMatch(error.message)) return error.message;
    for (final ApiFieldError f in error.fieldErrors) {
      if (machine.hasMatch(f.message)) return f.message;
    }
    return error.code;
  }
  if (error is FirebaseAuthException) {
    return switch (error.code) {
      'invalid-credential' ||
      'invalid-login-credentials' ||
      'wrong-password' ||
      'user-not-found' ||
      'invalid-email' => 'INVALID_CREDENTIALS',
      'too-many-requests' => 'TOO_MANY_ATTEMPTS',
      'network-request-failed' => 'NETWORK_OFFLINE',
      'not-configured' || 'invalid-api-key' => 'FIREBASE_NOT_CONFIGURED',
      'user-disabled' => 'ACCOUNT_SUSPENDED',
      _ => 'GENERIC',
    };
  }
  return 'GENERIC';
}

ProblemCategory _categoryFor(String key, Object error) {
  switch (key) {
    case 'NETWORK_OFFLINE':
      return ProblemCategory.network;
    case 'encryption_not_configured':
    case 'database_quota_exceeded':
    case 'AI_SERVICE_UNAVAILABLE':
    case 'FIREBASE_NOT_CONFIGURED':
      return ProblemCategory.maintenance;
    case 'TOO_MANY_ATTEMPTS':
    case 'RATE_LIMITED':
      return ProblemCategory.rateLimit;
    case 'INVALID_CREDENTIALS':
    case 'profile_not_found':
    case 'AUTH_TOKEN_EXPIRED':
    case 'AUTH_SESSION_REVOKED':
    case 'AUTH_TOKEN_INVALID':
    case 'AUTH_TOKEN_MISSING':
      return ProblemCategory.auth;
    case 'email_already_registered':
    case 'phone_already_registered':
    case 'duplicate_national_id':
      return ProblemCategory.conflict;
    case 'ACCOUNT_SUSPENDED':
    case 'suspended':
    case 'LICENSE_NOT_VALID':
    case 'RBAC_FORBIDDEN':
      return ProblemCategory.forbidden;
  }
  if (error is ApiException) {
    final int s = error.statusCode;
    if (s == 401) return ProblemCategory.auth;
    if (s == 403) return ProblemCategory.forbidden;
    if (s == 404) return ProblemCategory.notFound;
    if (s == 409) return ProblemCategory.conflict;
    if (s == 400 || s == 422) return ProblemCategory.validation;
    if (s == 429) return ProblemCategory.rateLimit;
    if (s == 503) return ProblemCategory.maintenance;
    return ProblemCategory.server;
  }
  return ProblemCategory.server;
}

List<ProblemAction> _actionsFor(String key, ProblemCategory c) {
  switch (key) {
    case 'INVALID_CREDENTIALS':
    case 'profile_not_found':
      return const <ProblemAction>[ProblemAction.register];
    case 'email_already_registered':
    case 'phone_already_registered':
    case 'duplicate_national_id':
      return const <ProblemAction>[ProblemAction.login];
    case 'encryption_not_configured':
      return const <ProblemAction>[ProblemAction.retry];
  }
  return switch (c) {
    ProblemCategory.network => const <ProblemAction>[ProblemAction.retry],
    ProblemCategory.auth => const <ProblemAction>[ProblemAction.login],
    ProblemCategory.forbidden => const <ProblemAction>[ProblemAction.home],
    ProblemCategory.validation => const <ProblemAction>[],
    ProblemCategory.conflict => const <ProblemAction>[ProblemAction.retry],
    ProblemCategory.notFound => const <ProblemAction>[ProblemAction.home],
    ProblemCategory.rateLimit => const <ProblemAction>[ProblemAction.wait],
    ProblemCategory.maintenance => const <ProblemAction>[ProblemAction.retry],
    ProblemCategory.server => const <ProblemAction>[ProblemAction.retry],
  };
}

String _helpFor(String key, ProblemCategory c, AppLocalizations l) {
  switch (key) {
    case 'NETWORK_OFFLINE':
      return l.helpOffline;
    case 'INVALID_CREDENTIALS':
      return l.helpInvalidCredentials;
    case 'TOO_MANY_ATTEMPTS':
      return l.helpTooManyAttempts;
    case 'email_already_registered':
      return l.helpEmailTaken;
    case 'phone_already_registered':
      return l.helpPhoneTaken;
    case 'duplicate_national_id':
      return l.helpNationalIdTaken;
    case 'dob_mismatch_with_national_id':
      return l.helpDobMismatch;
    case 'invalid_national_id':
    case 'invalid_national_id_century':
    case 'invalid_national_id_governorate':
      return l.helpNationalIdInvalid;
    case 'invalid_phone':
      return l.helpInvalidPhone;
    case 'weak_password':
      return l.helpWeakPassword;
    case 'encryption_not_configured':
      return l.helpEncryption;
    case 'database_quota_exceeded':
      return l.helpDatabaseQuota;
    case 'profile_not_found':
      return l.helpProfileMissing;
    case 'FIREBASE_NOT_CONFIGURED':
      return l.helpFirebaseNotConfigured;
    case 'ACCOUNT_SUSPENDED':
    case 'suspended':
      return l.helpSuspended;
    case 'LICENSE_NOT_VALID':
      return l.helpLicense;
    case 'AUTH_TOKEN_EXPIRED':
    case 'AUTH_SESSION_REVOKED':
      return l.helpSessionEnded;
  }
  return switch (c) {
    ProblemCategory.network => l.helpNetwork,
    ProblemCategory.auth => l.helpAuth,
    ProblemCategory.forbidden => l.helpForbidden,
    ProblemCategory.validation => l.helpValidation,
    ProblemCategory.conflict => l.helpConflict,
    ProblemCategory.notFound => l.helpNotFound,
    ProblemCategory.rateLimit => l.helpRateLimit,
    ProblemCategory.maintenance => l.helpMaintenance,
    ProblemCategory.server => l.helpServer,
  };
}

String _title(String key, Object error, ProblemCategory c, AppLocalizations l) {
  switch (key) {
    case 'NETWORK_OFFLINE':
      return l.errOfflineTitle;
    case 'encryption_not_configured':
      return l.errEncryptionNotConfigured;
    case 'database_quota_exceeded':
      return l.errDatabaseQuota;
    case 'dob_mismatch_with_national_id':
      return l.errDobMismatch;
    case 'LICENSE_NOT_VALID':
      return l.errLicenseTitle;
    case 'APPT_SLOT_TAKEN':
      return l.errApptSlotTaken;
    case 'APPT_PATIENT_CONFLICT':
      return l.errApptPatientConflict;
    case 'APPT_NOT_AVAILABLE':
      return l.errApptNotAvailable;
    case 'APPT_FOLLOW_UP_NOT_ALLOWED':
      return l.errApptFollowUp;
    case 'APPT_LIMIT_REACHED':
      return l.errApptLimitReached;
    case 'APPT_STATE_INVALID':
      return l.errApptStateInvalid;
    case 'PAY_STATE_INVALID':
      return l.errPayStateInvalid;
    case 'PAY_REFERENCE_USED':
      return l.errPayReferenceUsed;
    case 'PAY_METHOD_UNAVAILABLE':
      return l.errPayMethodUnavailable;
    case 'IDEMPOTENCY_KEY_CONFLICT':
      return l.errStillWorking;
    case 'PAY_GATEWAY_UNRESOLVED':
      return l.errPayGatewayUnresolved;
    case 'ORDER_NOT_AVAILABLE':
      return l.errOrderNotAvailable;
    case 'ORDER_OUT_OF_STOCK':
      return l.errOrderOutOfStock;
    case 'ORDER_STATE_INVALID':
      return l.errOrderStateInvalid;
    case 'ORDER_COD_BLOCKED':
      return l.errOrderCodBlocked;
  }
  // Existing, well-tested copy for sign-in/sign-up errors.
  final String fromAuth = describeAuthError(error, l);
  if (fromAuth != l.errGeneric) return fromAuth;
  return switch (c) {
    ProblemCategory.network => l.errUnreachableTitle,
    ProblemCategory.forbidden => l.errForbiddenTitle,
    ProblemCategory.notFound => l.errNotFoundTitle,
    ProblemCategory.conflict => l.errConflictTitle,
    ProblemCategory.validation => l.errValidation,
    _ => fromAuth,
  };
}

String _fieldLabel(String path, AppLocalizations l) => switch (path) {
  'email' => l.authEmail,
  'phone' => l.authPhone,
  'password' => l.authPassword,
  'confirm_password' => l.authConfirmPassword,
  'full_name' => l.authFullName,
  'national_id' => l.authNationalId,
  'date_of_birth' => l.authDateOfBirth,
  'sex' => l.authSex,
  'blood_type' => l.authBloodType,
  'license_number' => l.authLicenseNumber,
  'specialty_code' => l.authSpecialty,
  'accept_terms' => l.authAcceptTerms,
  _ => path,
};

String _fieldMessage(ApiFieldError f, AppLocalizations l) {
  switch (f.message) {
    case 'dob_mismatch_with_national_id':
      return l.errDobMismatch;
    case 'duplicate_national_id':
      return l.errNationalIdTaken;
    case 'invalid_phone':
      return l.authErrPhone;
  }
  return switch (f.code) {
    'too_small' => l.errFieldTooShort,
    'too_big' => l.errFieldTooLong,
    'invalid_string' ||
    'invalid_enum_value' ||
    'invalid_date' => l.errFieldInvalidFormat,
    'invalid_type' => l.errFieldRequired,
    'invalid_literal' => l.errFieldMustAccept,
    _ => l.errFieldInvalid,
  };
}

/// Turns any thrown value into something the UI can explain and act on.
DescribedProblem describeProblem(Object error, AppLocalizations l) {
  final String key = problemKey(error);
  final ProblemCategory category = _categoryFor(key, error);
  final List<ProblemFieldIssue> fields = <ProblemFieldIssue>[];
  if (error is ApiException) {
    final Set<String> seen = <String>{};
    for (final ApiFieldError f in error.fieldErrors) {
      if (seen.add(f.path)) {
        fields.add(
          ProblemFieldIssue(_fieldLabel(f.path, l), _fieldMessage(f, l)),
        );
      }
    }
  }
  return DescribedProblem(
    title: _title(key, error, category, l),
    help: _helpFor(key, category, l),
    category: category,
    actions: _actionsFor(key, category),
    fields: fields,
    requestId: error is ApiException ? error.requestId : null,
  );
}
