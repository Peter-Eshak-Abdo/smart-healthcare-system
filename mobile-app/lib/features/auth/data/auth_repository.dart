import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/config/firebase_config.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/providers/app_providers.dart';
import '../../../l10n/app_localizations.dart';

/// Where an account lands after sign-in, decided from the backend `/v1/me` profile
/// (never from a UI toggle).
enum AuthDestination { patientHome, paramedic, pharmacist, pendingLicence, webPortalOnly }

extension AuthDestinationRoute on AuthDestination {
  String get route => switch (this) {
        AuthDestination.patientHome => '/p/home',
        AuthDestination.paramedic => '/er/scan',
        AuthDestination.pharmacist => '/rx/scan',
        AuthDestination.pendingLicence => '/pending',
        AuthDestination.webPortalOnly => '/web-only',
      };
}

/// Pure mapping so it can be unit-tested without Firebase.
AuthDestination destinationForMe(Map<String, Object?> me) {
  final String role = me['role']?.toString() ?? '';
  final Object? practitioner = me['practitioner'];
  final String licence = practitioner is Map
      ? practitioner['license_status']?.toString() ?? ''
      : '';
  final bool staff = role == 'doctor' || role == 'pharmacist' || role == 'paramedic';
  if (staff && licence != 'verified') return AuthDestination.pendingLicence;
  return switch (role) {
    'patient' => AuthDestination.patientHome,
    'paramedic' => AuthDestination.paramedic,
    'pharmacist' => AuthDestination.pharmacist,
    _ => AuthDestination.webPortalOnly,
  };
}

/// Error thrown by the auth flow carrying a stable message key.
class AuthFlowException implements Exception {
  const AuthFlowException(this.key);
  final String key;
  @override
  String toString() => 'AuthFlowException($key)';
}

/// Maps Firebase / backend errors to user-facing Egyptian-Arabic/English copy.
String describeAuthError(Object err, AppLocalizations l10n) {
  String key = 'generic';
  if (err is AuthFlowException) {
    key = err.key;
  } else if (err is FirebaseAuthException) {
    key = switch (err.code) {
      'invalid-credential' ||
      'invalid-login-credentials' ||
      'wrong-password' ||
      'user-not-found' ||
      'invalid-email' =>
        'invalid_credentials',
      'too-many-requests' => 'rate_limited',
      'network-request-failed' => 'offline',
      'not-configured' || 'invalid-api-key' => 'firebase_not_configured',
      'user-disabled' => 'suspended',
      _ => 'generic',
    };
  } else if (err is ApiException) {
    key = switch (err.code) {
      'NETWORK_OFFLINE' => 'offline',
      'RATE_LIMITED' => 'rate_limited',
      'ACCOUNT_SUSPENDED' => 'suspended',
      'AUTH_TOKEN_EXPIRED' || 'AUTH_SESSION_REVOKED' => 'session_ended',
      'VALIDATION_FAILED' || 'CONFLICT_VERSION' => err.message,
      _ => 'generic',
    };
  }
  return switch (key) {
    'invalid_credentials' => l10n.errInvalidCredentials,
    'rate_limited' => l10n.errTooManyAttempts,
    'offline' => l10n.errOffline,
    'firebase_not_configured' => l10n.errFirebaseNotConfigured,
    'email_already_registered' => l10n.errEmailTaken,
    'phone_already_registered' => l10n.errPhoneTaken,
    'duplicate_national_id' => l10n.errNationalIdTaken,
    'invalid_phone' => l10n.authErrPhone,
    'weak_password' => l10n.authErrPasswordShort,
    'invalid_national_id' ||
    'invalid_national_id_century' ||
    'invalid_national_id_governorate' ||
    'dob_mismatch_with_national_id' =>
      l10n.errNationalIdInvalid,
    'profile_not_found' => l10n.errProfileMissing,
    'suspended' => l10n.errSuspended,
    'session_ended' => l10n.errSessionEnded,
    _ when err is ApiException && err.code == 'VALIDATION_FAILED' => l10n.errValidation,
    // Unmapped server errors: show the server's localised title, never a raw exception string.
    _ when err is ApiException && (err.title ?? '').trim().isNotEmpty => err.title!.trim(),
    _ => l10n.errGeneric,
  };
}

class AuthRepository {
  AuthRepository(this._api);

  final ApiClient _api;

  /// POST /v1/auth/register. The backend creates the Firebase user, claims and Firestore
  /// profile atomically, so the very first sign-in token already carries the role.
  Future<void> register(Map<String, Object?> payload) async {
    await _api.postJson('/v1/auth/register', body: payload);
  }

  Future<AuthDestination> signInAndResolve({
    required String email,
    required String password,
  }) async {
    await FirebaseConfig.signInWithEmailAndPassword(email: email, password: password);
    return resolveCurrentSession();
  }

  Future<void> sendPasswordReset(String email) => FirebaseConfig.sendPasswordReset(email);

  /// Force-refresh the ID token (fresh custom claims), load /v1/me, pick the destination.
  Future<AuthDestination> resolveCurrentSession() async {
    await FirebaseConfig.currentIdToken(forceRefresh: true);
    try {
      final Map<String, Object?> me = await _api.getJson('/v1/me');
      return destinationForMe(me);
    } on ApiException catch (e) {
      if (e.statusCode == 401 || e.code == 'ACCOUNT_SUSPENDED') {
        await FirebaseConfig.signOut();
        if (e.message == 'profile_not_found') {
          throw const AuthFlowException('profile_not_found');
        }
      }
      rethrow;
    }
  }

  /// Revoke on the backend (session epoch bump), then drop the local Firebase session.
  Future<void> signOut() async {
    try {
      if (FirebaseConfig.isSignedIn) {
        // Never let a slow or dead network keep the user stuck on a signed-in screen.
        await _api
            .postJson('/v1/auth/logout')
            .timeout(const Duration(seconds: 5));
      }
    } catch (_) {
      // Offline or already revoked: still sign out locally.
    }
    await FirebaseConfig.signOut();
  }
}

final authRepositoryProvider = Provider<AuthRepository>(
  (Ref ref) => AuthRepository(ref.read(apiClientProvider)),
);
