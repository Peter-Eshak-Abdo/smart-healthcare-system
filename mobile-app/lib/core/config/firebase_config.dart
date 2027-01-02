import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';

/// Multi-platform Firebase bootstrap & authentication helper.
/// Reads compile-time `--dart-define` keys when provided so Android, iOS,
/// Web, Windows, macOS, and Linux all initialize cleanly without secrets in VCS.
class FirebaseConfig {
  FirebaseConfig._();

  /// Strips copy/paste debris from `--dart-define` values. Values pasted from the Firebase
  /// console's JS snippet end in `,` (e.g. `AIza…,`), which makes Firebase reject the key with
  /// "API key not valid" and blocks every sign-in.
  static String clean(String raw) {
    String v = raw.trim().replaceAll(RegExp(r'[,;]+$'), '').trim();
    if (v.length >= 2 &&
        ((v.startsWith('"') && v.endsWith('"')) ||
            (v.startsWith("'") && v.endsWith("'")))) {
      v = v.substring(1, v.length - 1).trim();
    }
    return v;
  }

  static final String apiKey =
      clean(const String.fromEnvironment('FIREBASE_API_KEY'));
  static final String appId =
      clean(const String.fromEnvironment('FIREBASE_APP_ID'));
  static final String messagingSenderId =
      clean(const String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID'));
  static final String projectId =
      clean(const String.fromEnvironment('FIREBASE_PROJECT_ID'));
  static final String authDomain =
      clean(const String.fromEnvironment('FIREBASE_AUTH_DOMAIN'));
  static final String storageBucket =
      clean(const String.fromEnvironment('FIREBASE_STORAGE_BUCKET'));
  static const String androidApkDownloadUrl = String.fromEnvironment(
    'ANDROID_APK_DOWNLOAD_URL',
    defaultValue: '/downloads/smarthealth.apk',
  );

  /// Where doctors and administrators work.
  static const String webPortalUrl = String.fromEnvironment(
    'WEB_PORTAL_URL',
    defaultValue: 'https://smart-healthcare-system-web-admin.vercel.app',
  );

  /// `host:port` of the Firebase Auth emulator for local demos / tests, e.g. `10.0.2.2:9099`.
  static final String authEmulatorHost =
      clean(const String.fromEnvironment('FIREBASE_AUTH_EMULATOR_HOST'));

  static bool _initialized = false;
  static bool _emulatorConfigured = false;
  static Future<void>? _initFuture;

  static bool get isInitialized => _initialized;

  static FirebaseOptions? get _explicitOptions {
    if (apiKey.isEmpty ||
        appId.isEmpty ||
        messagingSenderId.isEmpty ||
        projectId.isEmpty) {
      return null;
    }
    return FirebaseOptions(
      apiKey: apiKey,
      appId: appId,
      messagingSenderId: messagingSenderId,
      projectId: projectId,
      authDomain: authDomain.isEmpty ? '$projectId.firebaseapp.com' : authDomain,
      storageBucket:
          storageBucket.isEmpty ? '$projectId.firebasestorage.app' : storageBucket,
    );
  }

  /// Ensures `useAuthEmulator` is attached strictly BEFORE any persisted auth state / token call
  /// (critical on Flutter Web reloads where IndexedDB holds a cached emulator session).
  static Future<void> _configureAuthEmulatorIfNeeded() async {
    if (_emulatorConfigured || !authEmulatorHost.contains(':')) return;
    final List<String> parts = authEmulatorHost.split(':');
    final String host = parts.first.trim();
    final int port = int.tryParse(parts.last.trim()) ?? 9099;
    if (host.isEmpty) return;
    await FirebaseAuth.instance.useAuthEmulator(host, port);
    _emulatorConfigured = true;
  }

  static Future<void> initializeSafely() {
    return _initFuture ??= _doInitialize();
  }

  static Future<void> _doInitialize() async {
    if (_initialized && (!authEmulatorHost.contains(':') || _emulatorConfigured)) {
      return;
    }
    try {
      if (Firebase.apps.isEmpty) {
        final FirebaseOptions? opts = _explicitOptions;
        if (opts != null) {
          await Firebase.initializeApp(options: opts);
        } else {
          await Firebase.initializeApp();
        }
      }
      // Always attach Auth emulator before reading currentUser or refreshing persisted tokens.
      await _configureAuthEmulatorIfNeeded();
      _initialized = true;
    } catch (_) {
      // Allows widget tests and offline emergency card access without native Firebase config.
      _initialized = false;
      _initFuture = null;
    }
  }

  static bool get isSignedIn {
    if (!_initialized || (authEmulatorHost.contains(':') && !_emulatorConfigured)) {
      return false;
    }
    try {
      return FirebaseAuth.instance.currentUser != null;
    } catch (_) {
      return false;
    }
  }

  static String? get uid => isSignedIn ? FirebaseAuth.instance.currentUser?.uid : null;

  static Future<String?> currentIdToken({bool forceRefresh = false}) async {
    await initializeSafely();
    if (!_initialized && Firebase.apps.isEmpty) return null;
    try {
      return await FirebaseAuth.instance.currentUser?.getIdToken(forceRefresh);
    } catch (_) {
      return null;
    }
  }

  /// The role in the signed token, for choosing pages. The API checks it again for every answer.
  static Future<String?> currentRole() async {
    if (!isSignedIn) return null;
    try {
      return (await FirebaseAuth.instance.currentUser!.getIdTokenResult()).claims?['role'] as String?;
    } catch (_) {
      return null; // offline with an expired token
    }
  }

  /// True now and after every sign-in, false after every sign-out. Silent without Firebase.
  static Stream<bool> get signedInChanges => _initialized
      ? FirebaseAuth.instance.authStateChanges().map((User? u) => u != null).distinct()
      : const Stream<bool>.empty();

  static Future<UserCredential> signInWithEmailAndPassword({
    required String email,
    required String password,
  }) async {
    await initializeSafely();
    if (!_initialized && Firebase.apps.isEmpty) {
      throw FirebaseAuthException(code: 'not-configured');
    }
    return FirebaseAuth.instance.signInWithEmailAndPassword(
      email: email.trim(),
      password: password,
    );
  }

  /// Emails a reset link. An unknown address is not reported, so nobody can test who has an account.
  static Future<void> sendPasswordReset(String email) async {
    await initializeSafely();
    if (!_initialized && Firebase.apps.isEmpty) {
      throw FirebaseAuthException(code: 'not-configured');
    }
    try {
      await FirebaseAuth.instance.sendPasswordResetEmail(email: email.trim());
    } on FirebaseAuthException catch (e) {
      if (e.code != 'user-not-found') rethrow;
    }
  }

  static Future<void> signOut() async {
    if (!_initialized && Firebase.apps.isEmpty) return;
    try {
      await _configureAuthEmulatorIfNeeded();
      await FirebaseAuth.instance.signOut();
    } catch (_) {}
  }
}
