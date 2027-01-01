import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';

import '../prefs/preferences.dart';
import '../providers/app_providers.dart';

/// Reads aloud with the voice of the device, calmly and in the language of the app.
class Voice {
  Voice(this._ref);

  final Ref _ref;
  FlutterTts? _tts;

  /// The text being read, so that its button can offer "stop".
  final ValueNotifier<String?> reading = ValueNotifier<String?>(null);

  Future<bool> speak(String text) async {
    try {
      final FlutterTts tts = _tts ??= FlutterTts()
        ..setCompletionHandler(() => reading.value = null)
        ..setErrorHandler((Object? _) => reading.value = null);
      await tts.stop();
      await tts.setLanguage(_ref.read(localeProvider).languageCode == 'en' ? 'en-US' : 'ar-EG');
      // On phones 0.5 is the normal speed of the plugin; in browsers it is 1.
      await tts.setSpeechRate(_ref.read(preferencesProvider).rate * (kIsWeb ? 1 : 0.5));
      reading.value = text;
      return await tts.speak(text) != 0;
    } catch (_) {
      reading.value = null;
      return false;
    }
  }

  Future<void> stop() async {
    reading.value = null;
    try {
      await _tts?.stop();
    } catch (_) {
      // Nothing was being read.
    }
  }

  /// Important news is read by itself when the person asked for that.
  void alert(String text) {
    if (_ref.read(preferencesProvider).autoRead) unawaited(speak(text));
  }
}

final voiceProvider = Provider<Voice>((Ref ref) => Voice(ref));
