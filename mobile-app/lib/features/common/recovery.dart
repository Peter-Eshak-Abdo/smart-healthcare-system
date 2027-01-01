import 'package:flutter/foundation.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/sh_colors.dart';
import '../../l10n/app_localizations.dart';

/// Stands in for a part of the page that failed to draw; the rest of the page goes on.
class RecoveryCard extends StatelessWidget {
  const RecoveryCard({super.key});

  void _again(BuildContext context) => context.visitAncestorElements((Element failed) {
        failed.markNeedsBuild();
        return false;
      });

  @override
  Widget build(BuildContext context) {
    // The failure may be above the texts, the theme or the router, so nothing here may depend on them.
    final AppLocalizations? l = Localizations.of<AppLocalizations>(context, AppLocalizations);
    final ShColors c = Theme.of(context).extension<ShColors>() ?? ShColors.dark;
    final GoRouter? router = GoRouter.maybeOf(context);
    return Directionality(
      textDirection: Directionality.maybeOf(context) ?? TextDirection.rtl,
      child: Material(
        type: MaterialType.transparency,
        child: SingleChildScrollView(
          key: const Key('recovery-card'),
          padding: const EdgeInsets.all(12),
          child: Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: c.card,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: c.warning),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Icon(Icons.healing_outlined, size: 40, color: c.warning),
                const SizedBox(height: 8),
                Text(
                  l?.stopTitle ?? 'الجزء ده وقف · This part stopped',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: c.foreground, fontWeight: FontWeight.w800, fontSize: 17),
                ),
                Text(
                  l?.stopBody ?? 'باقي الصفحة شغّال · The rest of the page works',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: c.mutedForeground),
                ),
                const SizedBox(height: 12),
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 8,
                  children: <Widget>[
                    TextButton(onPressed: () => _again(context), child: Text(l?.stopRetry ?? 'حاول تاني · Retry')),
                    if (router != null) ...<Widget>[
                      TextButton(onPressed: () => router.go('/offline'), child: Text(l?.stopOffline ?? 'Offline')),
                      TextButton(onPressed: () => router.go('/login'), child: Text(l?.stopHome ?? 'Home')),
                    ],
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// No red or grey boxes, and nothing about the error in what is published.
void installRecovery() {
  ErrorWidget.builder = (FlutterErrorDetails details) => const RecoveryCard();
  FlutterError.onError = (FlutterErrorDetails details) {
    if (!kReleaseMode) FlutterError.presentError(details);
  };
  PlatformDispatcher.instance.onError = (Object error, StackTrace stack) {
    if (!kReleaseMode) debugPrint('[PlatformError] ${error.runtimeType}');
    return true;
  };
}
