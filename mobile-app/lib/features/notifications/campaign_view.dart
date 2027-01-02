import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/services/push_service.dart';
import '../../l10n/app_localizations.dart';

/// Shows a campaign of the Firebase console while the app is open. An emergency crew only ever gets the line at the
/// bottom: nothing may cover a patient's data there.
void showCampaign(BuildContext page, GoRouter router, Campaign c) {
  final AppLocalizations l10n = AppLocalizations.of(page);
  final String? route = c.route;
  if (c.card && !router.routerDelegate.currentConfiguration.uri.path.startsWith('/er')) {
    unawaited(showDialog<void>(
      context: page,
      builder: (BuildContext ctx) => AlertDialog(
        key: const Key('campaign-card'),
        icon: const Icon(Icons.campaign_outlined, size: 36),
        title: c.title.isEmpty ? null : Text(c.title, textAlign: TextAlign.center),
        content: c.body.isEmpty ? null : SingleChildScrollView(child: Text(c.body, textAlign: TextAlign.center)),
        actionsOverflowAlignment: OverflowBarAlignment.center,
        actions: <Widget>[
          TextButton(onPressed: () => Navigator.of(ctx).pop(), child: Text(l10n.commonClose)),
          if (route != null)
            FilledButton(
              onPressed: () {
                Navigator.of(ctx).pop();
                unawaited(router.push<void>(route));
              },
              child: Text(l10n.inboxOpen),
            ),
        ],
      ),
    ));
    return;
  }
  ScaffoldMessenger.of(page).showSnackBar(
    SnackBar(
      key: const Key('campaign-toast'),
      behavior: SnackBarBehavior.floating,
      duration: const Duration(seconds: 8),
      content: Text(<String>[c.title, c.body].where((String s) => s.isNotEmpty).join('\n')),
      action: route == null
          ? null
          : SnackBarAction(label: l10n.inboxOpen, onPressed: () => unawaited(router.push<void>(route))),
    ),
  );
}
