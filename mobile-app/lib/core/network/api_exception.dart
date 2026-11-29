/// One field-level problem from an RFC 9457 `errors[]` entry (e.g. 422 validation).
class ApiFieldError {
  const ApiFieldError({
    required this.path,
    required this.code,
    required this.message,
  });

  /// Request field, e.g. `date_of_birth`.
  final String path;

  /// Zod issue code, e.g. `too_small`, `custom`.
  final String code;

  /// Machine reason when the server has one (e.g. `dob_mismatch_with_national_id`).
  final String message;
}

class ApiException implements Exception {
  const ApiException({
    required this.statusCode,
    required this.code,
    required this.message,
    this.requestId,
    this.title,
    this.fieldErrors = const <ApiFieldError>[],
  });

  final int statusCode;
  final String code;

  /// Problem `detail` (machine reason such as `email_already_registered`) or the title.
  final String message;
  final String? requestId;

  /// Localised, human-readable problem title from the server (RFC 9457 `title`), if any.
  final String? title;

  /// Per-field problems (`errors[]`), used to point the user at what to fix.
  final List<ApiFieldError> fieldErrors;

  bool get isOffline => code == 'NETWORK_OFFLINE';
  bool get requiresStepUp => code == 'AUTH_STEP_UP_REQUIRED';
  bool get isGrantRevoked => code == 'ACCESS_GRANT_REVOKED';
  bool get isSignatureInvalid => code == 'RX_SIGNATURE_INVALID';

  @override
  String toString() => 'ApiException($statusCode, $code): $message';
}
