import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';
import '../../core/platform/app_visible.dart';
import '../../core/providers/app_providers.dart';
import '../../core/services/push_service.dart';

/// One line of the inbox, in both languages, exactly as the API sends it.
@immutable
class AppNotification {
  const AppNotification({
    required this.id,
    required this.title,
    required this.body,
    required this.route,
    required this.urgent,
    required this.read,
    required this.createdAt,
  });

  factory AppNotification.fromJson(Map<String, Object?> json) {
    Map<String, String> text(String key) =>
        (json[key]! as Map<Object?, Object?>).map((Object? k, Object? v) => MapEntry<String, String>('$k', '$v'));
    final Map<Object?, Object?> route = json['route']! as Map<Object?, Object?>;
    return AppNotification(
      id: json['id']! as String,
      title: text('title'),
      body: text('body'),
      route: pushRoute(<String, dynamic>{'route_mobile': route['mobile']}),
      urgent: json['urgent'] == true,
      read: json['read_at'] != null,
      createdAt: DateTime.parse(json['created_at']! as String),
    );
  }

  final String id;
  final Map<String, String> title;
  final Map<String, String> body;
  final String? route;
  final bool urgent;
  final bool read;
  final DateTime createdAt;
}

@immutable
class InboxState {
  const InboxState({this.unread = 0, this.push = PushPermission.unsupported, this.fresh});

  final int unread;
  final PushPermission push;

  /// The newest message that arrived while the app was open; shown once as a snack bar.
  final AppNotification? fresh;

  InboxState copyWith({int? unread, PushPermission? push, AppNotification? fresh}) =>
      InboxState(unread: unread ?? this.unread, push: push ?? this.push, fresh: fresh ?? this.fresh);
}

/// Unread count, polling and the link between this device and the signed-in user. It lives as long as
/// a screen with the bell is open, so nothing runs before sign-in or after sign-out.
class NotificationCenter extends StateNotifier<InboxState> {
  NotificationCenter(this._api, this._push, {Duration poll = const Duration(seconds: 45)})
      : super(const InboxState()) {
    unawaited(refresh());
    unawaited(linkDevice());
    _timer = Timer.periodic(poll, (_) => unawaited(refresh()));
  }

  final ApiClient _api;
  final PushService _push;
  late final Timer _timer;
  bool _counted = false;

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  Future<void> refresh() async {
    if (!isAppVisible) return;
    try {
      final Map<String, Object?> json = await _api.getJson('/v1/notifications/unread-count');
      final int now = (json['unread_count']! as num).toInt();
      if (!mounted) return;
      final bool grew = _counted && now > state.unread;
      _counted = true;
      state = state.copyWith(unread: now);
      if (!grew) return;
      // Somebody did something for this user, such as a new prescription: show it on the next screen.
      _api.forgetAnswers();
      final AppNotification? newest = (await load()).where((AppNotification n) => !n.read).firstOrNull;
      if (mounted && newest != null) state = state.copyWith(fresh: newest);
    } catch (_) {
      // Offline or signed out elsewhere: the next round tries again.
    }
  }

  Future<List<AppNotification>> load() async {
    final Map<String, Object?> json = await _api.getJson('/v1/notifications');
    return (json['data']! as List<Object?>)
        .map((Object? n) => AppNotification.fromJson((n! as Map<Object?, Object?>).cast<String, Object?>()))
        .toList();
  }

  /// Without an [id], everything is marked as read.
  Future<void> markRead([String? id]) async {
    try {
      final Map<String, Object?> json = await _api.postJson(
        '/v1/notifications/read',
        body: <String, Object?>{
          if (id != null) 'ids': <String>[id],
        },
      );
      if (mounted) state = state.copyWith(unread: (json['unread_count']! as num).toInt());
    } catch (_) {
      // It stays unread; no harm done.
    }
  }

  /// Sends this device's push address to the API. Only ever runs with a signed-in user.
  Future<void> linkDevice({bool ask = false}) async {
    final PushPermission permission = await _push.permission(ask: ask);
    if (!mounted) return;
    state = state.copyWith(push: permission);
    if (permission != PushPermission.on) return;
    await linkPushDevice(_api, _push);
  }
}

({DateTime at, DateTime until})? _planned;
DateTime? _told;

/// Through which service the server sends to phones. An older server does not know the question: then it is Firebase.
Future<Map<String, Object?>?> _pushConfig(ApiClient api) async {
  if (kIsWeb) return null;
  try {
    return await api.getJson('/v1/notifications/push-config');
  } catch (_) {
    return null;
  }
}

/// Sends this device's push address to the API, with the medicine alarms that the device rings by itself: the server
/// then stays quiet for those, and rings for what was added or changed elsewhere since.
Future<void> linkPushDevice(ApiClient api, PushService push, {({DateTime at, DateTime until})? planned}) async {
  if (planned != null) {
    // Every look at the medicines makes a new plan; the server only needs to hear of it now and then.
    final bool recent = _told != null && planned.at.difference(_told!) < const Duration(minutes: 5);
    _planned = planned;
    if (recent || await push.permission() != PushPermission.on) return;
  }
  final ({String token, String? fallback})? address = await push.address(await _pushConfig(api));
  if (address == null) return;
  try {
    await api.putJson(
      '/v1/notifications/push-tokens',
      body: <String, Object?>{
        'token': address.token,
        if (address.fallback != null) 'fallback': address.fallback,
        'platform': kIsWeb ? 'web' : (defaultTargetPlatform == TargetPlatform.android ? 'android' : 'ios'),
        if (_planned case (:final DateTime at, :final DateTime until))
          'own_reminders': <String, String>{
            'at': at.toUtc().toIso8601String(),
            'until': until.toUtc().toIso8601String(),
          },
      },
    );
    _told = _planned?.at;
  } catch (_) {
    // Tried again the next time a screen with the bell opens.
  }
}

/// After sign-out the plan belonged to somebody else.
void forgetPlannedAlarms() => _planned = _told = null;

/// Goes up by one for every push message that arrives while the app is open.
final pushArrivedProvider = StateProvider<int>((Ref ref) => 0);

final notificationCenterProvider =
    StateNotifierProvider.autoDispose<NotificationCenter, InboxState>(
  (Ref ref) {
    final NotificationCenter center =
        NotificationCenter(ref.read(apiClientProvider), ref.read(pushServiceProvider));
    ref.listen<int>(pushArrivedProvider, (_, _) => unawaited(center.refresh()));
    return center;
  },
);
