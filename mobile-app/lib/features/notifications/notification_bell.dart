import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/widgets/tool_button.dart';
import '../../l10n/app_localizations.dart';
import 'notification_center.dart';

/// The bell in the app bar: a count of unread messages, and a snack bar when one arrives.
class NotificationBell extends ConsumerWidget {
  const NotificationBell({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final int unread = ref.watch(notificationCenterProvider.select((InboxState s) => s.unread));

    ref.listen<AppNotification?>(
      notificationCenterProvider.select((InboxState s) => s.fresh),
      (_, AppNotification? n) {
        if (n == null) return;
        final String lang = Localizations.localeOf(context).languageCode;
        final GoRouter router = GoRouter.of(context);
        final NotificationCenter center = ref.read(notificationCenterProvider.notifier);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            key: const Key('push-toast'),
            behavior: SnackBarBehavior.floating,
            duration: const Duration(seconds: 6),
            content: Text('${n.title[lang]}\n${n.body[lang]}'),
            action: SnackBarAction(
              label: l10n.inboxOpen,
              onPressed: () {
                center.markRead(n.id);
                router.push(n.route ?? '/notifications');
              },
            ),
          ),
        );
      },
    );

    return ToolButton(
      key: const Key('notification-bell'),
      label: l10n.inboxTitle,
      tooltip: unread > 0 ? '${l10n.inboxTitle} ($unread)' : l10n.inboxTitle,
      onPressed: () => context.push('/notifications'),
      icon: Badge(
        isLabelVisible: unread > 0,
        label: Text(unread > 99 ? '99+' : '$unread'),
        child: const Icon(Icons.notifications_outlined),
      ),
    );
  }
}
