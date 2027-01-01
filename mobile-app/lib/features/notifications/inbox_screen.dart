import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/providers/app_providers.dart';
import '../../core/widgets/holo_skeleton.dart';
import '../../core/services/push_service.dart';
import '../../core/theme/sh_colors.dart';
import '../../core/widgets/page_tools.dart';
import '../../core/widgets/home_or_back_button.dart';
import '../../core/widgets/problem_card.dart';
import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';
import '../patient/presentation/patient_widgets.dart';
import 'notification_center.dart';

/// Every message of the last 90 days, newest first. A tap marks it as read and opens its page.
class InboxScreen extends ConsumerStatefulWidget {
  const InboxScreen({super.key});

  @override
  ConsumerState<InboxScreen> createState() => _InboxScreenState();
}

class _InboxScreenState extends ConsumerState<InboxScreen> {
  List<AppNotification>? _items;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final List<AppNotification> items = await ref.read(notificationCenterProvider.notifier).load();
      if (mounted) {
        setState(() {
          _items = items;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _open(AppNotification n) async {
    await ref.read(notificationCenterProvider.notifier).markRead(n.id);
    if (!mounted) return;
    if (n.route != null) {
      context.go(n.route!);
    } else {
      await _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final InboxState state = ref.watch(notificationCenterProvider);
    ref.listen<int>(
      notificationCenterProvider.select((InboxState s) => s.unread),
      (_, _) => _load(),
    );
    return Scaffold(
      // `/login` sends a signed-in person on to the home page of their role.
      appBar: AppBar(
        leading: const HomeOrBackButton(home: '/login'),
        title: Text(l.inboxTitle),
        actions: const <Widget>[PageTools(guide: 'inbox')],
      ),
      body: ShAdaptiveBody(
        maxWidth: 720,
        child: RefreshIndicator(
          onRefresh: () {
            ref.read(apiClientProvider).forgetAnswers();
            return _load();
          },
          child: ListView(
            key: const Key('inbox-list'),
            padding: const EdgeInsetsDirectional.all(16),
            children: <Widget>[
              if (state.push == PushPermission.off || state.push == PushPermission.blocked)
                _pushOffer(l, state.push),
              if (state.unread > 0)
                Align(
                  alignment: AlignmentDirectional.centerEnd,
                  child: TextButton.icon(
                    key: const Key('inbox-read-all'),
                    onPressed: () => ref.read(notificationCenterProvider.notifier).markRead(),
                    icon: const Icon(Icons.done_all),
                    label: Text(l.inboxReadAll),
                  ),
                ),
              if (_error != null) ShProblemCard(error: _error!, onRetry: _load),
              if (_items == null && _error == null) const HoloLoader(),
              if (_items?.isEmpty ?? false)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 48),
                  child: Text(l.inboxEmpty, textAlign: TextAlign.center),
                ),
              for (final AppNotification n in _items ?? const <AppNotification>[]) _tile(l, n),
            ],
          ),
        ),
      ),
    );
  }

  Widget _pushOffer(AppLocalizations l, PushPermission permission) {
    final bool blocked = permission == PushPermission.blocked;
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsetsDirectional.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(blocked ? l.pushBlocked : l.pushOffer),
            if (!blocked) ...<Widget>[
              const SizedBox(height: 12),
              FilledButton.icon(
                key: const Key('push-turn-on'),
                onPressed: () => ref.read(notificationCenterProvider.notifier).linkDevice(ask: true),
                icon: const Icon(Icons.notifications_active_outlined),
                label: Text(l.pushTurnOn),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _tile(AppLocalizations l, AppNotification n) {
    final ShColors colors = context.shColors;
    final String lang = Localizations.localeOf(context).languageCode;
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        key: Key('inbox-${n.id}'),
        onTap: () => _open(n),
        leading: Icon(
          n.urgent ? Icons.warning_amber_rounded : Icons.notifications_outlined,
          color: n.urgent ? colors.danger : (n.read ? colors.mutedForeground : colors.primary),
        ),
        title: Text(
          n.title[lang] ?? '',
          style: TextStyle(fontWeight: n.read ? FontWeight.w500 : FontWeight.w800),
        ),
        subtitle: Text(
          '${n.body[lang] ?? ''}\n${cairoFormat(context, n.createdAt.toIso8601String(), 'd MMM, h:mm a')}',
        ),
        // Not by colour alone: unread messages also carry a word.
        trailing: n.read ? null : Badge(label: Text(l.inboxUnread), backgroundColor: colors.primary),
      ),
    );
  }
}
