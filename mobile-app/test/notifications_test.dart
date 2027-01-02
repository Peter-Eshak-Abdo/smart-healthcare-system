import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/core/network/api_client.dart';
import 'package:smarthealth_mobile/core/providers/app_providers.dart';
import 'package:smarthealth_mobile/core/services/push_service.dart';
import 'package:smarthealth_mobile/core/theme/app_theme.dart';
import 'package:smarthealth_mobile/features/notifications/campaign_view.dart';
import 'package:smarthealth_mobile/features/notifications/inbox_screen.dart';
import 'package:smarthealth_mobile/features/notifications/notification_bell.dart';
import 'package:smarthealth_mobile/features/notifications/notification_center.dart';
import 'package:smarthealth_mobile/l10n/app_localizations.dart';

class _Api implements HttpClientAdapter {
  final List<(String, Object?)> calls = <(String, Object?)>[];
  int unread = 1;

  Map<String, Object?> _item(String id, String route, {bool read = false, bool urgent = false}) => <String, Object?>{
        'id': id,
        'template': 'x',
        'title': <String, Object?>{'ar': 'عنوان $id', 'en': 'Title $id'},
        'body': <String, Object?>{'ar': 'نص $id', 'en': 'Body $id'},
        'route': <String, Object?>{'web': '/x', 'mobile': route},
        'urgent': urgent,
        'read_at': read ? '2026-12-29T10:00:00.000Z' : null,
        'created_at': '2026-12-29T10:00:00.000Z',
      };

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    calls.add(('${o.method} ${o.path}', o.data));
    final Object body;
    switch ('${o.method} ${o.path}') {
      case 'GET /v1/notifications/unread-count':
        body = <String, Object?>{'unread_count': unread};
      case 'GET /v1/notifications':
        body = <String, Object?>{
          'data': <Object?>[_item('n1', '/p/medicines', urgent: true), _item('n2', '/', read: true)],
          'unread_count': unread,
        };
      case 'POST /v1/notifications/read':
        unread = 0;
        body = <String, Object?>{'unread_count': 0};
      default:
        body = <String, Object?>{};
    }
    return ResponseBody.fromString(jsonEncode(body), 200, headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>['application/json'],
    });
  }

  @override
  void close({bool force = false}) {}
}

class _Push extends PushService {
  _Push(this.state);
  PushPermission state;
  int asked = 0;

  @override
  Future<PushPermission> permission({bool ask = false}) async {
    if (ask) {
      asked++;
      state = PushPermission.on;
    }
    return state;
  }

  @override
  Future<String?> token() async => 'a-device-token-of-some-length';
}

Future<ProviderContainer> _open(WidgetTester t, _Api api, _Push push, {String at = '/', String lang = 'en'}) async {
  await t.binding.setSurfaceSize(const Size(360, 780));
  addTearDown(() => t.binding.setSurfaceSize(null));
  final List<Override> overrides = <Override>[
    pushServiceProvider.overrideWithValue(push),
    apiClientProvider.overrideWithValue(ApiClient(
      baseUrl: 'http://stub',
      tokenProvider: () async => 't',
      localeProvider: () => lang,
      dio: Dio(BaseOptions(baseUrl: 'http://stub'))..httpClientAdapter = api,
    )),
  ];
  final GoRouter router = GoRouter(initialLocation: at, routes: <RouteBase>[
    GoRoute(path: '/', builder: (_, _) => Scaffold(appBar: AppBar(actions: const <Widget>[NotificationBell()]))),
    GoRoute(path: '/notifications', builder: (_, _) => const InboxScreen()),
    GoRoute(path: '/p/medicines', builder: (_, _) => const Text('medicines page')),
  ]);
  await t.pumpWidget(ProviderScope(
    overrides: overrides,
    child: MaterialApp.router(
      routerConfig: router,
      theme: AppTheme.build(ShThemeMode.dark),
      locale: Locale(lang),
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: <LocalizationsDelegate<dynamic>>[
        AppLocalizations.delegate,
        ...GlobalMaterialLocalizations.delegates,
      ],
    ),
  ));
  await t.pumpAndSettle();
  return ProviderScope.containerOf(t.element(find.byType(Navigator).first));
}

void main() {
  test('a push message can only open pages of this app', () {
    String? route(Object? r) => pushRoute(<String, dynamic>{'route_mobile': r});
    expect(route('/p/history'), '/p/history');
    expect(route('/rx/scan'), '/rx/scan');
    for (final Object? bad in <Object?>['https://evil.example', '//evil.example', '/p/../login', '/', null, 7]) {
      expect(route(bad), isNull, reason: '$bad');
    }
  });

  test('only messages that the inbox does not have are shown from the push message itself', () {
    RemoteMessage message(Map<String, String> data, {String? title = 'Flu season'}) =>
        RemoteMessage(data: data, notification: RemoteNotification(title: title, body: title == null ? null : 'Ask us'));
    expect(campaignOf(message(<String, String>{'notification_id': 'n1'})), isNull);
    expect(campaignOf(message(<String, String>{}, title: null)), isNull);
    final Campaign c = campaignOf(message(<String, String>{'show': 'card', 'route_mobile': '/p/medicines'}))!;
    expect((c.title, c.body, c.route, c.card), ('Flu season', 'Ask us', '/p/medicines', true));
    expect(campaignOf(message(<String, String>{'route_mobile': 'https://evil.example'}))!.route, isNull);
  });

  testWidgets('a campaign shows as a line or as a card, and opens its page', (WidgetTester t) async {
    await _open(t, _Api(), _Push(PushPermission.unsupported));
    final BuildContext page = t.element(find.byType(NotificationBell));
    final GoRouter router = GoRouter.of(page);
    showCampaign(page, router, const Campaign(title: 'Flu season', body: 'Ask us'));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('campaign-toast')), findsOneWidget);
    expect(find.text('Open'), findsNothing, reason: 'this one leads nowhere');

    showCampaign(page, router, const Campaign(title: 'New', body: 'Card', route: '/p/medicines', card: true));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('campaign-card')), findsOneWidget);
    await t.tap(find.text('Open'));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('campaign-card')), findsNothing);
    expect(find.text('medicines page'), findsOneWidget);
  });

  testWidgets('the bell counts, and a new message shows once and opens its page', (WidgetTester t) async {
    final _Api api = _Api();
    final ProviderContainer c = await _open(t, api, _Push(PushPermission.unsupported));
    expect(find.text('1'), findsOneWidget);
    expect(find.byKey(const Key('push-toast')), findsNothing, reason: 'old messages are not announced');

    api.unread = 2;
    c.read(pushArrivedProvider.notifier).state++;
    await t.pumpAndSettle();
    expect(find.text('2'), findsOneWidget);
    expect(find.textContaining('Body n1'), findsOneWidget);
    await t.tap(find.text('Open'));
    await t.pumpAndSettle();
    expect(find.text('medicines page'), findsOneWidget);
  });

  testWidgets('the inbox marks a message as read and opens its page', (WidgetTester t) async {
    final _Api api = _Api();
    await _open(t, api, _Push(PushPermission.unsupported), at: '/notifications', lang: 'ar');
    expect(find.text('عنوان n1'), findsOneWidget);
    expect(find.text('جديد'), findsOneWidget);
    await t.tap(find.byKey(const Key('inbox-n1')));
    await t.pumpAndSettle();
    expect(find.text('medicines page'), findsOneWidget);
    final (String, Object?) read = api.calls.firstWhere(((String, Object?) x) => x.$1 == 'POST /v1/notifications/read');
    expect('${read.$2}', contains('n1'));
  });

  testWidgets('the phone is linked only after the person turns alerts on', (WidgetTester t) async {
    final _Api api = _Api();
    final _Push push = _Push(PushPermission.off);
    await _open(t, api, push, at: '/notifications');
    bool linked() => api.calls.any(((String, Object?) x) => x.$1 == 'PUT /v1/notifications/push-tokens');
    expect(push.asked, 0);
    expect(linked(), isFalse);
    await t.tap(find.byKey(const Key('push-turn-on')));
    await t.pumpAndSettle();
    expect(push.asked, 1);
    expect(linked(), isTrue);
    expect(find.byKey(const Key('push-turn-on')), findsNothing);
  });
}
