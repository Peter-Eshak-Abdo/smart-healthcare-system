import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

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

  /// After sign-out: the next person on this phone must not see this person's messages.
  Future<void> forget() async {
    if (await permission() != PushPermission.on) return;
    try {
      // ignore: deprecated_member_use
      await FirebaseMessaging.instance.deleteToken().timeout(const Duration(seconds: 4));
    } catch (_) {
      // The API has already removed the token on sign-out.
    }
  }

  /// [onMessage]: arrived while the app is open. [onOpen]: a notification was tapped, also when the
  /// tap started the app. Returns a function that stops listening.
  Future<void> Function() listen({
    required void Function() onMessage,
    required void Function(String route) onOpen,
  }) {
    if (!_available) return () async {};
    void open(RemoteMessage? m) {
      final String? route = m == null ? null : pushRoute(m.data);
      if (route != null) onOpen(route);
    }

    if (!kIsWeb) {
      FirebaseMessaging.onBackgroundMessage(onBackgroundPush);
      unawaited(FirebaseMessaging.instance.getInitialMessage().then(open, onError: (Object _) {}));
    }
    final List<StreamSubscription<RemoteMessage>> subs = <StreamSubscription<RemoteMessage>>[
      FirebaseMessaging.onMessage.listen((_) => onMessage()),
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
