class ApiException implements Exception {
  const ApiException({
    required this.statusCode,
    required this.code,
    required this.message,
    this.requestId,
    this.title,
  });

  final int statusCode;
  final String code;
  final String message;
  final String? requestId;

  /// Localised, human-readable problem title from the server (RFC 9457 `title`), if any.
  final String? title;

  bool get isOffline => code == 'NETWORK_OFFLINE';
  bool get requiresStepUp => code == 'AUTH_STEP_UP_REQUIRED';
  bool get isGrantRevoked => code == 'ACCESS_GRANT_REVOKED';
  bool get isSignatureInvalid => code == 'RX_SIGNATURE_INVALID';

  @override
  String toString() => 'ApiException($statusCode, $code): $message';
}
