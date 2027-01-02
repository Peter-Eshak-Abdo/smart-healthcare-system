import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:onesignal_flutter/onesignal_flutter.dart';

import '../config/firebase_config.dart';

enum PushPermission { unsupported, blocked, off, on }

/// Runs in its own isolate while the app is in the background or closed. The system shows the message
/// by itself, and a tap brings `data` back through [PushService.listen], so there is nothing more to do.
@pragma('vm:entry-point')
Future<void> onBackgroundPush(RemoteMessage message) async {
  await FirebaseConfig.initializeSafely();
}

/// The page a push message opens. Anything that is not a plain path of this app is ignored.
String? pushRoute(Map<String, dynamic> data) {
  final Object? route = data['route_mobile'];
  if (route is! String || !RegExp(r'^/(p|er|rx)/[a-z-]+$').hasMatch(route)) return null;
  return route;
}

/// A campaign written in the Firebase console. It is not in the inbox of the API, so the open app shows it from here.
@immutable
class Campaign {
  const Campaign({required this.title, required this.body, this.route, this.card = false});

  final String title;
  final String body;
  final String? route;

  /// A card in the middle of the page that stays until it is closed, instead of a line at the bottom.
  final bool card;
}

/// Null for messages of the API (they carry the number of their inbox entry) and for messages without text.
Campaign? campaignOf(RemoteMessage m) {
  final String title = m.notification?.title?.trim() ?? '';
  final String body = m.notification?.body?.trim() ?? '';
  if (m.data.containsKey('notification_id') || (title.isEmpty && body.isEmpty)) return null;
  return Campaign(title: title, body: body, route: pushRoute(m.data), card: m.data['show'] == 'card');
}

/// Everything the app needs from Firebase Cloud Messaging. Every call is safe on platforms without it
/// (Windows, Linux, tests): it answers `unsupported` or does nothing.
class PushService {
  const PushService();

  bool get _available =>
      FirebaseConfig.isInitialized &&
      Firebase.apps.isNotEmpty &&
      // Firebase has no messaging behind local `demo-` projects.
      !FirebaseConfig.projectId.startsWith('demo-') &&
      (kIsWeb ||
          defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS ||
          defaultTargetPlatform == TargetPlatform.macOS);

  static PushPermission _read(AuthorizationStatus status) => switch (status) {
        AuthorizationStatus.authorized || AuthorizationStatus.provisional => PushPermission.on,
        AuthorizationStatus.denied => PushPermission.blocked,
        _ => PushPermission.off,
      };

  /// Without [ask] the system's permission question never appears.
  Future<PushPermission> permission({bool ask = false}) async {
    if (!_available) return PushPermission.unsupported;
    try {
      final FirebaseMessaging fcm = FirebaseMessaging.instance;
      if (kIsWeb && !await fcm.isSupported()) return PushPermission.unsupported;
      final NotificationSettings settings =
          ask ? await fcm.requestPermission() : await fcm.getNotificationSettings();
      return _read(settings.authorizationStatus);
    } catch (_) {
      return PushPermission.unsupported;
    }
  }

  Future<String?> token() async {
    try {
      // The API sends to registration tokens; `register()` gives an installation id instead.
      // ignore: deprecated_member_use
      return await FirebaseMessaging.instance.getToken();
    } catch (_) {
      return null;
    }
  }

  /// The address of this phone. With the keys of OneSignal on the server ([config]) it is OneSignal's number of this phone,
  /// and the Firebase address goes along for when OneSignal does not answer. The website always uses Firebase.
  Future<({String token, String? fallback})?> address(Map<String, Object?>? config) async {
    final String? firebase = await token();
    final Object? one = config?['onesignal'];
    if (!kIsWeb && one is Map) {
      final String? id = await _linkOneSignal('${one['app_id']}', '${one['external_id']}');
      if (id != null) return (token: 'onesignal:$id', fallback: firebase);
    }
    return firebase == null ? null : (token: firebase, fallback: null);
  }

  static bool _oneSignalStarted = false;
  static void Function(Campaign? campaign)? _onMessage;
  static void Function(String route)? _onOpen;

  Future<String?> _linkOneSignal(String appId, String externalId) async {
    try {
      if (!_oneSignalStarted) {
        await OneSignal.initialize(appId);
        _oneSignalStarted = true;
        OneSignal.Notifications.addForegroundWillDisplayListener((OSNotificationWillDisplayEvent e) {
          // The app shows its own line, as it does for messages of Firebase.
          e.preventDefault();
          _onMessage?.call(null);
        });
        OneSignal.Notifications.addClickListener((OSNotificationClickEvent e) {
          final String? route = pushRoute(e.notification.additionalData ?? const <String, dynamic>{});
          if (route != null) _onOpen?.call(route);
        });
      }
      await OneSignal.login(externalId);
      final OneSignalPushSubscription sub = OneSignal.User.pushSubscription;
      // The number comes from OneSignal's server a moment after the start. Without it, or without a push address
      // (OneSignal has no Firebase key of this app), the phone stays with Firebase.
      for (int i = 0; i < 20; i++) {
        if (sub.id != null && sub.token != null && sub.optedIn == true) return sub.id;
        await Future<void>.delayed(const Duration(milliseconds: 500));
      }
    } catch (_) {
      // Firebase takes over.
    }
    return null;
  }

  /// After sign-out: the next person on this phone must not see this person's messages.
  Future<void> forget() async {
    if (_oneSignalStarted) await OneSignal.logout().catchError((Object _) {});
    if (await permission() != PushPermission.on) return;
    try {
      // ignore: deprecated_member_use
      await FirebaseMessaging.instance.deleteToken().timeout(const Duration(seconds: 4));
    } catch (_) {
      // The API has already removed the token on sign-out.
    }
  }

  /// [onMessage]: arrived while the app is open, with its text if the inbox does not have it. [onOpen]: a notification was tapped, also when the
  /// tap started the app. Returns a function that stops listening.
  Future<void> Function() listen({
    required void Function(Campaign? campaign) onMessage,
    required void Function(String route) onOpen,
  }) {
    if (!_available) return () async {};
    _onMessage = onMessage;
    _onOpen = onOpen;
    void open(RemoteMessage? m) {
      final String? route = m == null ? null : pushRoute(m.data);
      if (route != null) onOpen(route);
    }

    if (!kIsWeb) {
      FirebaseMessaging.onBackgroundMessage(onBackgroundPush);
      unawaited(FirebaseMessaging.instance.getInitialMessage().then(open, onError: (Object _) {}));
    }
    final List<StreamSubscription<RemoteMessage>> subs = <StreamSubscription<RemoteMessage>>[
      FirebaseMessaging.onMessage.listen((RemoteMessage m) => onMessage(campaignOf(m))),
      FirebaseMessaging.onMessageOpenedApp.listen(open),
    ];
    return () async {
      for (final StreamSubscription<RemoteMessage> s in subs) {
        await s.cancel();
      }
    };
  }
}

final pushServiceProvider = Provider<PushService>((Ref ref) => const PushService());
