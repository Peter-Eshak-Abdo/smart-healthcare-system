import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config/firebase_config.dart';
import '../../core/network/connectivity.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/sh_colors.dart';
import '../../core/widgets/status_page.dart';
import '../../l10n/app_localizations.dart';
import '../auth/presentation/role_selector.dart';
import '../auth/presentation/sign_out_button.dart';
import '../patient/presentation/patient_widgets.dart';

void _goHome(BuildContext context) {
  if (context.canPop()) {
    context.pop();
  } else {
    context.go('/login');
  }
}

Widget _emergencyFooter(BuildContext context, AppLocalizations l10n) {
  final ShColors colors = context.shColors;
  return Row(
    mainAxisAlignment: MainAxisAlignment.center,
    children: <Widget>[
      Icon(Icons.phone_in_talk_rounded, size: 16, color: colors.danger),
      const SizedBox(width: 6),
      Flexible(
        child: Text(
          l10n.statusEmergency,
          textAlign: TextAlign.center,
          style: TextStyle(
            color: colors.danger,
            fontWeight: FontWeight.w600,
            fontSize: 12.5,
          ),
        ),
      ),
    ],
  );
}

/// 404 for any route that doesn't exist (GoRouter errorBuilder).
class NotFoundScreen extends StatelessWidget {
  const NotFoundScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    return StatusPage(
      key: const Key('not-found-screen'),
      icon: Icons.explore_outlined,
      tone: colors.primary,
      code: '404',
      title: l10n.notFoundTitle,
      body: l10n.notFoundBody,
      tipsTitle: l10n.statusTipsTitle,
      tips: <String>[l10n.notFoundTip1, l10n.notFoundTip2, l10n.notFoundTip3],
      actions: <Widget>[
        FilledButton.icon(
          onPressed: () => _goHome(context),
          icon: const Icon(Icons.home_outlined),
          label: Text(l10n.notFoundHome),
        ),
        OutlinedButton.icon(
          onPressed: () => context.go('/login'),
          icon: const Icon(Icons.login_rounded),
          label: Text(l10n.notFoundLogin),
        ),
      ],
      footer: Text(
        l10n.statusHelp,
        textAlign: TextAlign.center,
        style: TextStyle(color: colors.mutedForeground, fontSize: 12.5),
      ),
    );
  }
}

/// Another role's page was opened by hand. Says whose account this is, with one button home and one to change accounts.
class NotAuthorizedScreen extends ConsumerStatefulWidget {
  const NotAuthorizedScreen({super.key});

  @override
  ConsumerState<NotAuthorizedScreen> createState() => _NotAuthorizedScreenState();
}

class _NotAuthorizedScreenState extends ConsumerState<NotAuthorizedScreen> {
  late final Future<String?> _role = FirebaseConfig.currentRole();

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return FutureBuilder<String?>(
      future: _role,
      builder: (BuildContext context, AsyncSnapshot<String?> role) => StatusPage(
        key: const Key('not-authorized-screen'),
        icon: Icons.lock_person_outlined,
        tone: context.shColors.warning,
        title: role.data == null ? l10n.errForbiddenTitle : l10n.notAuthSignedInAs(roleName(l10n, role.data!)),
        body: l10n.notAuthBody,
        actions: <Widget>[
          FilledButton.icon(
            key: const Key('own-home'),
            onPressed: () => context.go('/login'), // sends a signed-in person to the home page of their role
            icon: const Icon(Icons.home_outlined),
            label: Text(l10n.notAuthHome),
          ),
          OutlinedButton.icon(
            key: const Key('switch-account'),
            onPressed: () => signOutAndReturnToLogin(context, ref),
            icon: const Icon(Icons.switch_account_outlined),
            label: Text(l10n.notAuthSwitch),
          ),
        ],
        footer: _emergencyFooter(context, l10n),
      ),
    );
  }
}

/// Thin strip on top of every screen while offline, or while saved copies are shown (tap: what works offline).
class OfflineBanner extends ConsumerWidget {
  const OfflineBanner({super.key, required this.child, required this.router});

  final Widget child;
  final GoRouter router;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final bool online = ref.watch(onlineProvider).value ?? true;
    return ValueListenableBuilder<DateTime?>(
      valueListenable: ref.watch(snapshotStoreProvider).shownSince,
      builder: (BuildContext context, DateTime? saved, _) => _strip(context, online: online, saved: saved),
    );
  }

  Widget _strip(BuildContext context, {required bool online, required DateTime? saved}) {
    final ShColors colors = context.shColors;
    final AppLocalizations l10n = AppLocalizations.of(context);
    final bool quiet = online && saved == null;
    final Color ink = colors.warning.computeLuminance() > 0.35 ? const Color(0xFF111827) : Colors.white;
    final String text = <String>[
      if (!online) l10n.errOfflineTitle,
      if (saved != null) ...<String>[
        l10n.netSnapshot,
        l10n.netSnapshotAt(cairoFormat(context, saved.toIso8601String(), 'd MMM h:mm a')),
      ] else
        l10n.netHub,
    ].join(' · ');
    return Column(
      children: <Widget>[
        AnimatedSize(
          duration: const Duration(milliseconds: 250),
          child: quiet
              ? const SizedBox(width: double.infinity)
              : Material(
                  key: Key(online ? 'snapshot-banner' : 'offline-banner'),
                  color: colors.warning,
                  child: SafeArea(
                    bottom: false,
                    child: InkWell(
                      onTap: () => router.push('/offline'),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 8,
                        ),
                        child: Row(
                          children: <Widget>[
                            Icon(
                              online ? Icons.history_rounded : Icons.wifi_off_rounded,
                              size: 18,
                              color: ink,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                text,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  color: ink,
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
        ),
        Expanded(child: child),
      ],
    );
  }
}
