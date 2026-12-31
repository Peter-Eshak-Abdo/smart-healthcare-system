import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hive_ce_flutter/hive_flutter.dart';

import 'app.dart';
import 'core/config/firebase_config.dart';
import 'core/theme/app_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Real brand fonts (Cairo / IBM Plex Sans Arabic / Inter / JetBrains Mono); off in unit tests.
  ShFonts.enabled = true;

  FlutterError.onError = (details) {
    if (!kReleaseMode) {
      FlutterError.presentError(details);
      debugPrint('[FlutterError] ${details.exception.runtimeType}');
    }
  };

  PlatformDispatcher.instance.onError = (error, stack) {
    if (!kReleaseMode) {
      debugPrint('[PlatformError] ${error.runtimeType}');
    }
    return true;
  };

  await Future.wait(<Future<void>>[
    Hive.initFlutter().catchError((Object _) {}),
    FirebaseConfig.initializeSafely(),
  ]);
  runApp(const ProviderScope(child: SmartHealthApp()));
}
