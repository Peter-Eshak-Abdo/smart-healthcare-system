import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:speech_to_text/speech_recognition_error.dart';
import 'package:speech_to_text/speech_recognition_result.dart';
import 'package:speech_to_text/speech_to_text.dart';

import '../providers/app_providers.dart';

/// Why nothing was written down.
enum DictationProblem { blocked, silence, service }

/// Speaking instead of typing, with the speech service of the phone or the browser, in Egyptian Arabic or English.
/// The words are only written down: the person reads them and presses send.
class Dictation {
  Dictation(this._ref, {SpeechToText? speech}) : _speech = speech ?? SpeechToText();

  final Ref _ref;
  final SpeechToText _speech;
  final ValueNotifier<bool> listening = ValueNotifier<bool>(false);
  final ValueNotifier<DictationProblem?> problem = ValueNotifier<DictationProblem?>(null);

  void _stopped(DictationProblem? why) {
    listening.value = false;
    if (why != null) problem.value = why;
  }

  /// [onText] gets everything heard so far.
  Future<void> start(void Function(String heard) onText) async {
    problem.value = null;
    try {
      final bool ready = await _speech.initialize(
        onStatus: (String s) {
          if (s == SpeechToText.doneStatus || s == SpeechToText.notListeningStatus) _stopped(null);
        },
        onError: (SpeechRecognitionError e) => _stopped(switch (e.errorMsg) {
          'error_no_match' || 'error_speech_timeout' || 'no-speech' => DictationProblem.silence,
          'error_permission' || 'not-allowed' || 'service-not-allowed' || 'audio-capture' => DictationProblem.blocked,
          'aborted' || 'error_client' => null,
          _ => DictationProblem.service,
        }),
      );
      if (!ready) return _stopped(await _speech.hasPermission ? DictationProblem.service : DictationProblem.blocked);
      listening.value = true;
      await _speech.listen(
        onResult: (SpeechRecognitionResult r) => onText(r.recognizedWords),
        listenOptions: SpeechListenOptions(partialResults: true, cancelOnError: true, localeId: _ref.read(localeProvider).languageCode == 'en' ? 'en_US' : 'ar_EG'),
      );
    } catch (_) {
      _stopped(DictationProblem.service);
    }
  }

  Future<void> stop() async {
    listening.value = false;
    try {
      await _speech.stop();
    } catch (_) {
      // Nothing was being heard.
    }
  }
}

final dictationProvider = Provider<Dictation>((Ref ref) => Dictation(ref));
