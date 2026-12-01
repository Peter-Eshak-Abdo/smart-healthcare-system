import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/network/connectivity.dart';
import '../../core/theme/sh_colors.dart';
import '../../core/widgets/status_page.dart';
import '../../l10n/app_localizations.dart';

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

/// Full-screen offline state. Returns to the previous screen by itself when the connection is back.
class OfflineScreen extends ConsumerStatefulWidget {
  const OfflineScreen({super.key});

  @override
  ConsumerState<OfflineScreen> createState() => _OfflineScreenState();
}

class _OfflineScreenState extends ConsumerState<OfflineScreen> {
  bool _checking = false;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final bool online = ref.watch(onlineProvider).value ?? false;

    ref.listen<AsyncValue<bool>>(onlineProvider, (
      AsyncValue<bool>? prev,
      AsyncValue<bool> next,
    ) {
      if (next.value == true && prev?.value != true) {
        Future<void>.delayed(const Duration(milliseconds: 700), () {
          if (context.mounted) _goHome(context);
        });
      }
    });

    return StatusPage(
      key: const Key('offline-screen'),
      icon: Icons.wifi_off_rounded,
      tone: colors.warning,
      title: online ? l10n.offlineBackOnline : l10n.offlineTitle,
      body: l10n.offlineBody,
      tipsTitle: l10n.statusTipsTitle,
      tips: <String>[l10n.offlineTip1, l10n.offlineTip2, l10n.offlineTip3],
      actions: <Widget>[
        FilledButton.icon(
          onPressed: _checking
              ? null
              : () async {
                  setState(() => _checking = true);
                  ref.invalidate(onlineProvider);
                  await Future<void>.delayed(const Duration(milliseconds: 900));
                  if (mounted) setState(() => _checking = false);
                },
          icon: _checking
              ? const SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Icon(Icons.refresh_rounded),
          label: Text(_checking ? l10n.offlineChecking : l10n.offlineRetry),
        ),
        OutlinedButton.icon(
          onPressed: () => context.push('/card'),
          icon: const Icon(Icons.badge_outlined),
          label: Text(l10n.authOfflineCardBtn),
        ),
      ],
      footer: _emergencyFooter(context, l10n),
    );
  }
}

/// Thin banner shown on top of every screen while offline (tap -> full offline screen).
class OfflineBanner extends ConsumerWidget {
  const OfflineBanner({super.key, required this.child, required this.router});

  final Widget child;
  final GoRouter router;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final bool online = ref.watch(onlineProvider).value ?? true;
    final ShColors colors = context.shColors;
    final AppLocalizations l10n = AppLocalizations.of(context);
    return Column(
      children: <Widget>[
        AnimatedSize(
          duration: const Duration(milliseconds: 250),
          child: online
              ? const SizedBox(width: double.infinity)
              : Material(
                  key: const Key('offline-banner'),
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
                            const Icon(
                              Icons.wifi_off_rounded,
                              size: 18,
                              color: Colors.white,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                '${l10n.errOfflineTitle} — ${l10n.helpOffline}',
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  color: Colors.white,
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
