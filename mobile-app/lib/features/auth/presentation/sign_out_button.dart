import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/prefs/preferences.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/reminders/reminder_service.dart';
import '../../../core/security/security_guards.dart';
import '../../../core/services/push_service.dart';
import '../../../core/widgets/tool_button.dart';
import '../../../l10n/app_localizations.dart';
import '../../emergency_card/card_keeper.dart';
import '../../notifications/notification_center.dart';
import '../../patient/data/dose_book.dart';
import '../data/auth_repository.dart';

/// Full sign-out used by every portal: backend revoke + wipe local PHI + scrub caches + Firebase sign-out.
Future<void> signOutAndReturnToLogin(BuildContext context, WidgetRef ref) async {
  SecurityGuards.cancelClipboardTimer();
  ref.read(stepUpServiceProvider).clear();
  await ref.read(authRepositoryProvider).signOut();
  await ref.read(pushServiceProvider).forget();
  await ref.read(encryptedStorageProvider).wipeAllOnSignOut(keepCard: keepsCard(ref.read(sharedPreferencesProvider)));
  ref
    ..invalidate(activeRoleModeProvider)
    ..invalidate(doseBookProvider);
  await ref.read(reminderServiceProvider).cancelAll();
  forgetPlannedAlarms();
  if (context.mounted) context.go('/login');
}

class SignOutButton extends ConsumerWidget {
  const SignOutButton({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return ToolButton(
      key: const Key('sign-out-button'),
      label: l10n.navCommonLogout,
      icon: const Icon(Icons.logout_rounded),
      onPressed: () => signOutAndReturnToLogin(context, ref),
    );
  }
}
