import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/sh_colors.dart';
import '../../core/widgets/holo_skeleton.dart';
import '../../l10n/app_localizations.dart';

/// Booking, sharing, dispensing and the like need the medical network. This says so, and answers true once the
/// connection is back, so that the action goes on by itself.
class OnlineGuardDialog extends ConsumerStatefulWidget {
  const OnlineGuardDialog({super.key});

  static Future<bool>? _open;

  /// Several requests may fail together: they share one window.
  static Future<bool> ask(BuildContext context) => _open ??= showDialog<bool>(
        context: context,
        builder: (_) => const OnlineGuardDialog(),
      ).then((bool? v) => v ?? false).whenComplete(() => _open = null);

  @override
  ConsumerState<OnlineGuardDialog> createState() => _OnlineGuardDialogState();
}

class _OnlineGuardDialogState extends ConsumerState<OnlineGuardDialog> {
  Timer? _looking;

  @override
  void dispose() {
    _looking?.cancel();
    super.dispose();
  }

  Future<void> _look() async {
    final bool back = await ref.read(apiClientProvider).isReachable();
    if (back && mounted && _looking != null) {
      _looking!.cancel();
      _looking = null;
      Navigator.pop(context, true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final bool waiting = _looking != null;
    return AlertDialog(
      key: const Key('online-guard'),
      scrollable: true,
      icon: waiting ? const Beat(size: 36) : Icon(Icons.cloud_off_outlined, color: c.warning, size: 36),
      title: Text(l.guardTitle, textAlign: TextAlign.center),
      content: Semantics(liveRegion: true, child: Text(waiting ? l.guardWaiting : l.guardBody, textAlign: TextAlign.center)),
      actionsAlignment: MainAxisAlignment.center,
      actions: <Widget>[
        if (!waiting)
          FilledButton.icon(
            key: const Key('guard-retry'),
            onPressed: () {
              setState(() => _looking = Timer.periodic(const Duration(seconds: 4), (_) => unawaited(_look())));
              unawaited(_look());
            },
            icon: const Icon(Icons.sync),
            label: Text(l.guardRetry, textAlign: TextAlign.center),
          ),
        TextButton(
          key: const Key('guard-open'),
          onPressed: () {
            final GoRouter? router = GoRouter.maybeOf(context);
            Navigator.pop(context, false);
            unawaited(router?.push('/offline'));
          },
          child: Text(l.guardOpen, textAlign: TextAlign.center),
        ),
        TextButton(onPressed: () => Navigator.pop(context, false), child: Text(l.guardCancel)),
      ],
    );
  }
}
