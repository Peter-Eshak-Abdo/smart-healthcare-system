import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/pwa/bridge_stub.dart' if (dart.library.js_interop) '../../../core/pwa/bridge_web.dart';
import '../../../core/reminders/plan.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/voice/voice.dart';
import '../../../l10n/app_localizations.dart';
import '../data/dose_book.dart';

/// The reminder on an open page. In quiet hours it makes no sound.
Future<void> showDoseAlert(BuildContext context, WidgetRef ref, PlannedDose dose, {bool quiet = false}) {
  final AppLocalizations l = AppLocalizations.of(context);
  final String what = l.medAlertBody(dose.name, dose.dose);
  if (!quiet) {
    unawaited(SystemSound.play(SystemSoundType.alert));
    chime();
    unawaited(HapticFeedback.vibrate());
    ref.read(voiceProvider).alert('${l.medAlertTitle}. $what');
  }
  final String due = dose.dueAt.toUtc().toIso8601String();
  void answer(BuildContext dialog, Future<void> Function(DoseBook) work) {
    Navigator.pop(dialog);
    unawaited(work(ref.read(doseBookProvider.notifier)).catchError((Object _) {}));
  }

  return showDialog<void>(
    context: context,
    builder: (BuildContext dialog) => AlertDialog(
      key: const Key('dose-alert'),
      scrollable: true,
      icon: Icon(Icons.medication_rounded, size: 44, color: dialog.shColors.success),
      title: Text(l.medAlertTitle, textAlign: TextAlign.center),
      content: Text(what, textAlign: TextAlign.center, style: Theme.of(dialog).textTheme.titleMedium),
      actions: <Widget>[
        FilledButton.icon(
          key: const Key('alert-taken'),
          onPressed: () => answer(dialog, (DoseBook b) => b.answer(dose.scheduleId, due, 'taken')),
          icon: const Icon(Icons.check),
          label: Text(l.medTaken),
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          key: const Key('alert-later'),
          onPressed: () => answer(dialog, (DoseBook b) => b.snooze(dose.scheduleId, due)),
          icon: const Icon(Icons.snooze),
          label: Text('${l.medSnooze} (${l.medMinutes(dose.snoozeMinutes)})'),
        ),
      ],
    ),
  );
}
