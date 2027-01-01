import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hive_ce_flutter/hive_flutter.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app.dart';
import 'core/config/firebase_config.dart';
import 'core/prefs/preferences.dart';
import 'core/theme/app_theme.dart';
import 'features/common/recovery.dart';

void main() => runZonedGuarded(_start, (Object error, StackTrace stack) {
      if (!kReleaseMode) debugPrint('[ZoneError] ${error.runtimeType}');
    });

Future<void> _start() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Real brand fonts (Cairo / IBM Plex Sans Arabic / Inter / JetBrains Mono); off in unit tests.
  ShFonts.enabled = true;
  installRecovery();

  SharedPreferences? store;
  await Future.wait(<Future<void>>[
    Hive.initFlutter().catchError((Object _) {}),
    FirebaseConfig.initializeSafely(),
    SharedPreferences.getInstance().then<void>((SharedPreferences s) => store = s, onError: (Object _) {}),
  ]);
  runApp(
    ProviderScope(
      overrides: [sharedPreferencesProvider.overrideWithValue(store)],
      child: const SmartHealthApp(),
    ),
  );
}
