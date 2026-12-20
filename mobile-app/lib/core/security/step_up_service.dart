import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:local_auth/local_auth.dart';

import '../network/api_client.dart';
import '../network/api_exception.dart';
import '../platform/platform_services.dart';
import 'device_key_service.dart';

/// Thrown when the user cancels the identity confirmation.
class StepUpCancelled implements Exception {
  const StepUpCancelled();
}

/// Step-up ("confirm it's you") for sensitive patient actions — share code, pharmacy pickup code.
///
/// 1. Presence: device biometrics where available, otherwise the user's password
///    ([confirmPassword] re-authenticates with Firebase — that also satisfies the server's
///    "signed in within the last 5 minutes" rule for registering a device).
/// 2. Registers this device's P-256 key once per user (`POST /v1/auth/devices`).
/// 3. Signs the server challenge and returns the short-lived step-up token (cached until expiry).
class StepUpService {
  StepUpService({
    required this._api,
    required this._deviceKey,
    LocalAuthentication? localAuth,
  }) : _localAuth = localAuth ?? LocalAuthentication();

  final ApiClient _api;
  final DeviceKeyService _deviceKey;
  final LocalAuthentication _localAuth;
  final Map<String, (String, DateTime)> _cache = <String, (String, DateTime)>{};

  /// SEC-15: Purge cached step-up tokens on sign-out.
  void clear() {
    _cache.clear();
  }

  /// Returns a step-up token for [purpose], asking the user to confirm their identity if needed.
  /// [confirmPassword] shows a password dialog and returns false if the user cancels.
  Future<String> obtain({
    required String purpose,
    required String biometricReason,
    required Future<bool> Function() confirmPassword,
  }) async {
    final (String, DateTime)? hit = _cache[purpose];
    if (hit != null && DateTime.now().isBefore(hit.$2)) return hit.$1;

    final User? user = FirebaseAuth.instance.currentUser;
    if (user == null) throw const ApiException(statusCode: 401, code: 'AUTH_TOKEN_MISSING', message: 'signed_out');

    bool passwordConfirmed = false;
    Future<void> requirePassword() async {
      if (passwordConfirmed) return;
      if (!await confirmPassword()) throw const StepUpCancelled();
      passwordConfirmed = true;
      await user.getIdToken(true); // fresh auth_time for the API
    }

    // 1) presence
    if (!await _biometric(biometricReason)) await requirePassword();

    // 2) register this device key (once per user)
    final String deviceId = await _deviceKey.getOrCreateDeviceId();
    if (!await _deviceKey.isRegisteredFor(user.uid)) {
      final String spkiB64 = await _deviceKey.exportPublicSpkiB64();
      Future<void> register() => _api.postJson(
            '/v1/auth/devices',
            body: <String, Object?>{
              'device_id': deviceId,
              'platform': kIsWeb ? 'web' : (defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android'),
              'model': kIsWeb ? 'web-browser' : defaultTargetPlatform.name,
              'public_key_spki_b64': spkiB64,
              'key_algorithm': 'ES256',
              'biometric_bound': false,
            },
          );
      try {
        await register();
      } on ApiException catch (e) {
        // Registering a device needs a sign-in within the last 5 minutes.
        if (e.code != 'AUTH_STEP_UP_REQUIRED' || passwordConfirmed) rethrow;
        await requirePassword();
        await register();
      }
      await _deviceKey.markRegisteredFor(user.uid);
    }

    // 3) challenge -> sign -> verify
    Future<String> run() async {
      final Map<String, Object?> ch = await _api.postJson(
        '/v1/auth/step-up/challenge',
        body: <String, Object?>{'device_id': deviceId, 'purpose': purpose},
      );
      final String signature = await _deviceKey.signStepUpChallenge(
        nonceB64: ch['nonce_b64']?.toString() ?? '',
        purpose: purpose,
        deviceId: deviceId,
      );
      final Map<String, Object?> verified = await _api.postJson(
        '/v1/auth/step-up/verify',
        body: <String, Object?>{
          'challenge_id': ch['challenge_id'],
          'device_id': deviceId,
          'signature_b64': signature,
        },
      );
      final String token = verified['step_up_token']?.toString() ?? '';
      final int ttl = (verified['expires_in'] as num?)?.toInt() ?? 300;
      _cache[purpose] = (token, DateTime.now().add(Duration(seconds: (ttl - 20).clamp(10, 3600))));
      return token;
    }

    try {
      return await run();
    } on ApiException catch (e) {
      // The server no longer knows this device (e.g. revoked): register again once.
      if (e.code != 'AUTH_STEP_UP_INVALID') rethrow;
      await _deviceKey.markRegisteredFor('');
      _cache.remove(purpose);
      return obtain(purpose: purpose, biometricReason: biometricReason, confirmPassword: confirmPassword);
    }
  }

  Future<bool> _biometric(String reason) async {
    if (!PlatformServices.supportsBiometrics) return false;
    try {
      if (!await _localAuth.isDeviceSupported()) return false;
      return await _localAuth.authenticate(
        localizedReason: reason,
        options: const AuthenticationOptions(biometricOnly: false, stickyAuth: true),
      );
    } catch (_) {
      return false;
    }
  }
}
