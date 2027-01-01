import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:smarthealth_mobile/core/widgets/problem_card.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/firebase_config.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/page_tools.dart';
import '../../../core/widgets/role_emblem.dart';
import '../../../l10n/app_localizations.dart';
import '../data/auth_repository.dart';
import 'sign_out_button.dart';
import '../../notifications/notification_bell.dart';

enum AccountStatusKind { pendingLicence, webPortalOnly }

/// Shown to clinicians whose licence is not verified yet, and to doctor/admin accounts
/// (their portals live on the web). Never redirects back into a portal on its own,
/// so there is no redirect loop.
class AccountStatusScreen extends ConsumerStatefulWidget {
  const AccountStatusScreen({super.key, required this.kind});

  final AccountStatusKind kind;

  @override
  ConsumerState<AccountStatusScreen> createState() => _AccountStatusScreenState();
}

class _AccountStatusScreenState extends ConsumerState<AccountStatusScreen> {
  bool _checking = false;
  /// Last failure, rendered as a friendly actionable card.
  Object? _error;

  Future<void> _checkAgain() async {
    setState(() {
      _checking = true;
      _error = null;
    });
    try {
      final AuthDestination dest =
          await ref.read(authRepositoryProvider).resolveCurrentSession();
      if (!mounted) return;
      if (dest != AuthDestination.pendingLicence && dest != AuthDestination.webPortalOnly) {
        context.go(dest.route);
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _checking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final bool pending = widget.kind == AccountStatusKind.pendingLicence;

    return Scaffold(
      appBar: AppBar(leading: const RoleEmblem(), title: Text(l10n.appName), actions: const <Widget>[PageTools(guide: 'status'), NotificationBell(), SignOutButton()]),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: Padding(
              padding: const EdgeInsetsDirectional.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Icon(
                    pending ? Icons.hourglass_top_rounded : Icons.computer_rounded,
                    size: 56,
                    color: pending ? colors.warning : Theme.of(context).colorScheme.primary,
                  ),
                  const SizedBox(height: 16),
                  Text(
                    pending ? l10n.authPendingTitle : l10n.authWebOnlyTitle,
                    style: Theme.of(context).textTheme.titleLarge,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    pending ? l10n.authPendingBody : l10n.authWebOnlyBody,
                    textAlign: TextAlign.center,
                    style: TextStyle(color: colors.mutedForeground),
                  ),
                  if (_error != null) ...<Widget>[
                    const SizedBox(height: 12),
                    ShProblemCard(error: _error!),
                  ],
                  if (pending) ...<Widget>[
                    const SizedBox(height: 20),
                    FilledButton.icon(
                      onPressed: _checking ? null : _checkAgain,
                      icon: const Icon(Icons.refresh_rounded),
                      label: Text(l10n.authCheckAgain),
                    ),
                  ] else ...<Widget>[
                    const SizedBox(height: 20),
                    FilledButton.icon(
                      key: const Key('open-web-portal'),
                      onPressed: () => launchUrl(Uri.parse(FirebaseConfig.webPortalUrl)),
                      icon: const Icon(Icons.open_in_new_rounded),
                      label: Text(l10n.authOpenPortal),
                    ),
                    const SizedBox(height: 10),
                    OutlinedButton.icon(
                      key: const Key('open-details'),
                      onPressed: () => context.push('/me'),
                      icon: const Icon(Icons.badge_outlined),
                      label: Text(l10n.homeActProfile),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
