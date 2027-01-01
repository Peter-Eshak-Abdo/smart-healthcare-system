import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/services/haptic_service.dart';
import '../../../core/theme/motion_tokens.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../l10n/app_localizations.dart';
import '../data/dose_book.dart';
import 'patient_widgets.dart';

/// One dose of today: taken, skipped, or "later". Works without internet too.
class DoseTile extends ConsumerStatefulWidget {
  const DoseTile({super.key, required this.dose});

  final Json dose;

  @override
  ConsumerState<DoseTile> createState() => _DoseTileState();
}

class _DoseTileState extends ConsumerState<DoseTile> {
  bool _busy = false;
  DateTime? _again;

  Future<void> _run(Future<void> Function(DoseBook book) work) async {
    setState(() => _busy = true);
    try {
      await work(ref.read(doseBookProvider.notifier));
    } catch (e) {
      if (mounted) showProblem(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final Json d = widget.dose;
    final String id = '${d['schedule_id']}';
    final String due = '${d['due_at']}';
    final String key = '$id|$due';
    final String status = '${d['status']}';
    final bool answered = status == 'taken' || status == 'skipped';
    final DateTime? again = _again ?? DateTime.tryParse('${d['snoozed_until']}');
    final (String label, IconData icon, ShPillTone tone, Color line) = switch (status) {
      'taken' => (l.medStatusTaken, Icons.check_circle, ShPillTone.success, c.success),
      'skipped' => (l.medStatusSkipped, Icons.remove_circle_outline, ShPillTone.warning, c.warning),
      'missed' => (l.medStatusMissed, Icons.error_outline, ShPillTone.warning, c.warning),
      _ => (l.medStatusDue, Icons.schedule, ShPillTone.info, c.info),
    };
    Future<void> record(String? value) => _run((DoseBook book) async {
          await book.answer(id, due, value);
          if (value == 'taken') unawaited(HapticService.medium());
        });
    return AnimatedContainer(
      key: Key('dose-$key'),
      duration: MotionTokens.normal,
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(16),
        color: status == 'taken' ? c.successSurface : c.card.withValues(alpha: 0.6),
        border: Border.all(color: line.withValues(alpha: 0.5)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Wrap(
            spacing: 8,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: <Widget>[
              Text(cairoFormat(context, due, 'h:mm a'), style: const TextStyle(fontWeight: FontWeight.w800)),
              Text('${d['name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
              ShStatusPill(label: label, icon: icon, tone: tone),
            ],
          ),
          Text('${d['dose']}'),
          if (d['queued'] == true) Text(l.medQueued, style: TextStyle(color: c.warning, fontSize: 13)),
          if (!answered && again != null && again.isAfter(DateTime.now()))
            Text(
              l.medSnoozed(cairoFormat(context, again.toIso8601String(), 'h:mm a')),
              key: Key('snoozed-$key'),
              style: TextStyle(color: c.info, fontWeight: FontWeight.w600),
            ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: <Widget>[
              if (answered)
                TextButton(onPressed: _busy ? null : () => record(null), child: Text(l.medUndo))
              else ...<Widget>[
                FilledButton.icon(
                  key: Key('taken-$key'),
                  style: FilledButton.styleFrom(minimumSize: const Size(110, 48)),
                  onPressed: _busy ? null : () => record('taken'),
                  icon: const Icon(Icons.check),
                  label: Text(l.medTaken),
                ),
                OutlinedButton.icon(
                  key: Key('later-$key'),
                  style: OutlinedButton.styleFrom(minimumSize: const Size(110, 48)),
                  onPressed: _busy
                      ? null
                      : () => _run((DoseBook book) async {
                            final DateTime until = await book.snooze(id, due);
                            if (mounted) setState(() => _again = until);
                          }),
                  icon: const Icon(Icons.snooze),
                  label: Text(l.medSnooze),
                ),
                TextButton(
                  key: Key('skip-$key'),
                  onPressed: _busy ? null : () => record('skipped'),
                  child: Text(l.medSkip),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}
