import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart' show Color;
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:timezone/data/latest_10y.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

import '../brand/role_icon.dart';
import '../prefs/preferences.dart';
import '../services/push_service.dart' show PushPermission;
import '../time/cairo_time.dart';
import 'plan.dart';

/// Words for the notifications, in the language of the app at the moment of planning.
typedef RingWords = ({String title, String Function(String name, String dose) body, String taken, String later, String channel});

/// What the person pressed on a notification. [action] is `taken`, `later`, or null for the notification itself.
typedef RingAnswer = ({String? action, String scheduleId, String dueAt});

/// Medicine alarms that the phone itself rings: also without internet, with the app closed, and after a restart.
/// Browsers have no such alarm; there the page reminds while it is open.
class ReminderService {
  ReminderService();

  final FlutterLocalNotificationsPlugin _plugin = FlutterLocalNotificationsPlugin();
  final StreamController<RingAnswer> _answers = StreamController<RingAnswer>.broadcast();
  Future<bool>? _ready;

  Stream<RingAnswer> get answers => _answers.stream;

  bool get supported =>
      !kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS ||
          defaultTargetPlatform == TargetPlatform.macOS);

  Future<bool> _start() => _ready ??= () async {
        if (!supported) return false;
        try {
          tzdata.initializeTimeZones();
          const DarwinInitializationSettings apple = DarwinInitializationSettings(
            requestAlertPermission: false,
            requestBadgePermission: false,
            requestSoundPermission: false,
          );
          await _plugin.initialize(
            settings: const InitializationSettings(
              android: AndroidInitializationSettings('ic_notification'),
              iOS: apple,
              macOS: apple,
            ),
            onDidReceiveNotificationResponse: _onAnswer,
          );
          return true;
        } catch (_) {
          // No plugin (tests, desktop): the app works, only without alarms of its own.
          return false;
        }
      }();

  void _onAnswer(NotificationResponse r) {
    final RingAnswer? a = _read(r);
    if (a != null) _answers.add(a);
  }

  static RingAnswer? _read(NotificationResponse? r) {
    try {
      final Map<String, Object?> p = jsonDecode(r!.payload!) as Map<String, Object?>;
      final String? action = r.actionId;
      return (
        action: action == null || action.isEmpty ? null : action,
        scheduleId: p['schedule_id']! as String,
        dueAt: p['due_at']! as String,
      );
    } catch (_) {
      return null;
    }
  }

  /// The answer that started the app, when it was closed.
  Future<RingAnswer?> firstAnswer() async {
    if (!await _start()) return null;
    final NotificationAppLaunchDetails? d = await _plugin.getNotificationAppLaunchDetails();
    return d?.didNotificationLaunchApp ?? false ? _read(d!.notificationResponse) : null;
  }

  AndroidFlutterLocalNotificationsPlugin? get _android =>
      _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();

  Future<PushPermission> permission({bool ask = false}) async {
    if (!await _start()) return PushPermission.unsupported;
    try {
      bool? on;
      if (defaultTargetPlatform == TargetPlatform.android) {
        on = ask ? await _android?.requestNotificationsPermission() : await _android?.areNotificationsEnabled();
      } else {
        final IOSFlutterLocalNotificationsPlugin? ios =
            _plugin.resolvePlatformSpecificImplementation<IOSFlutterLocalNotificationsPlugin>();
        on = ask
            ? await ios?.requestPermissions(alert: true, badge: true, sound: true)
            : (await ios?.checkPermissions())?.isEnabled;
      }
      if (on ?? false) return PushPermission.on;
      return ask ? PushPermission.blocked : PushPermission.off;
    } catch (_) {
      return PushPermission.unsupported;
    }
  }

  /// Replaces all planned alarms. Safe to call often: after every change, and when the app opens.
  Future<int> plan(List<Ring> rings, Preferences prefs, RingWords words) async {
    if (!await _start()) return 0;
    await cancelAll();
    if (!prefs.medicines) return 0;
    final tz.Location cairo = tz.getLocation('Africa/Cairo');
    int set = 0;
    for (final (int i, Ring r) in rings.take(mostRings).indexed) {
      final String clock = toCairo(r.at).toIso8601String().substring(11, 16);
      if (await _ring(1000 + i, r, tz.TZDateTime.from(r.at, cairo), words, quiet: prefs.isQuiet(clock))) set += 1;
    }
    return set;
  }

  Future<bool> _ring(int id, Ring r, tz.TZDateTime at, RingWords w, {required bool quiet}) async {
    final NotificationDetails details = NotificationDetails(
      android: AndroidNotificationDetails(
        quiet ? 'medicines-quiet' : 'medicines',
        quiet ? '${w.channel} 🔕' : w.channel,
        importance: quiet ? Importance.low : Importance.max,
        priority: quiet ? Priority.low : Priority.high,
        category: AndroidNotificationCategory.reminder,
        // A locked phone that hides private notifications hides the name of the medicine too.
        visibility: NotificationVisibility.private,
        color: const Color(0xFF2563EB),
        // The small sign in the status bar must be one colour; the picture beside the text shows the role.
        largeIcon: DrawableResourceAndroidBitmap(activeRole.value == null ? '@mipmap/ic_launcher' : '@mipmap/ic_role_${activeRole.value}'),
        actions: <AndroidNotificationAction>[
          AndroidNotificationAction('taken', w.taken, showsUserInterface: true),
          AndroidNotificationAction('later', w.later, showsUserInterface: true),
        ],
      ),
      iOS: DarwinNotificationDetails(presentSound: !quiet, interruptionLevel: InterruptionLevel.active),
      macOS: DarwinNotificationDetails(presentSound: !quiet),
    );
    Future<void> schedule(AndroidScheduleMode mode) => _plugin.zonedSchedule(
          id: id,
          scheduledDate: at,
          notificationDetails: details,
          androidScheduleMode: mode,
          title: w.title,
          body: w.body(r.dose.name, r.dose.dose),
          payload: jsonEncode(<String, String>{
            'schedule_id': r.dose.scheduleId,
            'due_at': r.dose.dueAt.toUtc().toIso8601String(),
          }),
        );
    try {
      await schedule(AndroidScheduleMode.exactAllowWhileIdle);
      return true;
    } catch (_) {
      try {
        // The phone does not allow exact alarms: a few minutes late is better than never.
        await schedule(AndroidScheduleMode.inexactAllowWhileIdle);
        return true;
      } catch (_) {
        return false;
      }
    }
  }

  Future<void> cancelAll() async {
    if (!await _start()) return;
    try {
      await _plugin.cancelAllPendingNotifications();
    } catch (_) {
      // Nothing was planned.
    }
  }
}

final reminderServiceProvider = Provider<ReminderService>((Ref ref) => ReminderService());
