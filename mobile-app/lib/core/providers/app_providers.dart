import 'dart:ui' show PlatformDispatcher;

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/firebase_config.dart';
import '../network/api_client.dart';
import '../offline/snapshots.dart';
import '../platform/platform_services.dart';
import '../prefs/preferences.dart';
import '../security/device_key_service.dart';
import '../security/encrypted_storage.dart';
import '../security/step_up_service.dart';
import '../theme/app_theme.dart';

enum AppPortalMode { patient, paramedic, pharmacist }

final localeProvider = StateProvider<Locale>(
  (Ref ref) => Locale(ref.watch(sharedPreferencesProvider)?.getString(localeSlot) == 'en' ? 'en' : 'ar'),
);
const String localeSlot = 'sh-locale';

/// Light or dark of the device, for people who chose "same as device". The app keeps it up to date.
final deviceBrightnessProvider = StateProvider<Brightness>(
  (Ref ref) => PlatformDispatcher.instance.platformBrightness,
);

final themeModeProvider = Provider<ShThemeMode>((Ref ref) {
  return switch (ref.watch(preferencesProvider.select((Preferences p) => p.theme))) {
    'light' => ShThemeMode.light,
    'emergency' => ShThemeMode.emergency,
    'sunlight' => ShThemeMode.sunlight,
    'system' => ref.watch(deviceBrightnessProvider) == Brightness.light ? ShThemeMode.light : ShThemeMode.dark,
    _ => ShThemeMode.dark,
  };
});
final activeRoleModeProvider = StateProvider<AppPortalMode>(
  (Ref ref) => AppPortalMode.patient,
);

final String _envApiBase = FirebaseConfig.clean(
  const String.fromEnvironment('API_BASE_URL'),
).replaceAll(RegExp(r'/+$'), '');

final encryptedStorageProvider = Provider<EncryptedStorage>(
  (Ref ref) => EncryptedStorage(),
);

final snapshotStoreProvider = Provider<SnapshotStore>(
  (Ref ref) => SnapshotStore(ref.watch(encryptedStorageProvider).openEncryptedEmergencyBox),
);

/// Shows "internet needed" and answers true once the connection is back. The running app says how.
class OnlineGuard {
  Future<bool> Function()? ask;
}

final onlineGuardProvider = Provider<OnlineGuard>((Ref ref) => OnlineGuard());

final deviceKeyServiceProvider = Provider<DeviceKeyService>(
  (Ref ref) => DeviceKeyService(),
);

final apiClientProvider = Provider<ApiClient>((Ref ref) {
  final String baseUrl = _envApiBase.isNotEmpty
      ? _envApiBase
      : PlatformServices.defaultApiBaseUrl();
  return ApiClient(
    baseUrl: baseUrl,
    tokenProvider: FirebaseConfig.currentIdToken,
    localeProvider: () => ref.read(localeProvider).languageCode,
    snapshots: ref.read(snapshotStoreProvider),
    waitForConnection: () => ref.read(onlineGuardProvider).ask?.call() ?? Future<bool>.value(false),
  );
});

final stepUpServiceProvider = Provider<StepUpService>((Ref ref) {
  return StepUpService(
    api: ref.read(apiClientProvider),
    deviceKey: ref.read(deviceKeyServiceProvider),
  );
});
