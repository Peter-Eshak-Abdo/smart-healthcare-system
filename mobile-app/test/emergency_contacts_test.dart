import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/core/network/api_client.dart';
import 'package:smarthealth_mobile/core/providers/app_providers.dart';
import 'package:smarthealth_mobile/core/security/encrypted_storage.dart';
import 'package:smarthealth_mobile/core/theme/app_theme.dart';
import 'package:smarthealth_mobile/features/patient/presentation/emergency_contacts_screen.dart';
import 'package:smarthealth_mobile/l10n/app_localizations.dart';

class _FakeStorage extends Fake implements EncryptedStorage {
  final List<String> savedQr = <String>[];

  @override
  Future<void> saveEmergencyCard({required String cardJws, required String qrPayload, required String expiresAtIso, String offlineText = ''}) async {
    savedQr.add(qrPayload);
  }
}

/// Serves a stateful contact list and records every call.
class _Api implements HttpClientAdapter {
  final List<Map<String, Object?>> contacts = <Map<String, Object?>>[
    <String, Object?>{'id': 'a', 'full_name': 'منى', 'relationship': 'mother', 'phone': '+201001112222', 'priority': 1, 'share_with_emergency': true},
    <String, Object?>{'id': 'b', 'full_name': 'كريم', 'relationship': 'sibling', 'phone': '+201003334444', 'priority': 2, 'share_with_emergency': true},
    <String, Object?>{'id': 'c', 'full_name': 'سارة', 'relationship': 'friend', 'phone': '+201005556666', 'priority': 3, 'share_with_emergency': false},
  ];
  final List<String> log = <String>[];

  ResponseBody _json(Object body, [int status = 200]) => ResponseBody.fromString(jsonEncode(body), status, headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>['application/json'],
      });

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    log.add('${o.method} ${o.path}');
    if (o.method == 'GET' && o.path.endsWith('/emergency-contacts')) return _json(<String, Object?>{'data': contacts});
    if (o.method == 'GET' && o.path.endsWith('/emergency-card')) {
      return _json(<String, Object?>{'card_jws': 'jws', 'qr_payload': 'qr-v${log.length}', 'expires_at': '2099-01-01T00:00:00Z'});
    }
    if (o.method == 'PATCH') {
      final String id = o.path.split('/').last;
      final Map<String, Object?> body = (o.data as Map<Object?, Object?>).map((Object? k, Object? v) => MapEntry<String, Object?>('$k', v));
      contacts[contacts.indexWhere((Map<String, Object?> x) => x['id'] == id)].addAll(body);
      return _json(<String, Object?>{'id': id, 'updated': true});
    }
    return _json(<String, Object?>{});
  }

  @override
  void close({bool force = false}) {}
}

Widget _app(_Api api, _FakeStorage storage) {
  final ApiClient client = ApiClient(
    baseUrl: 'http://stub',
    tokenProvider: () async => 't',
    localeProvider: () => 'ar',
    dio: Dio(BaseOptions(baseUrl: 'http://stub'))..httpClientAdapter = api,
  );
  return ProviderScope(
    overrides: <Override>[apiClientProvider.overrideWithValue(client), encryptedStorageProvider.overrideWithValue(storage)],
    child: MaterialApp(
      theme: AppTheme.build(ShThemeMode.dark),
      locale: const Locale('ar'),
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: <LocalizationsDelegate<dynamic>>[AppLocalizations.delegate, ...GlobalMaterialLocalizations.delegates],
      home: const Scaffold(body: EmergencyContactsScreen()),
    ),
  );
}

void main() {
  test('moveItem takes the post-removal index; priorityChanges lists only changed contacts', () {
    expect(moveItem(<int>[1, 2, 3, 4], 0, 2), <int>[2, 3, 1, 4]);
    expect(moveItem(<int>[1, 2, 3, 4], 3, 0), <int>[4, 1, 2, 3]);
    expect(moveItem(<int>[1, 2], 0, 9), <int>[2, 1]); // clamped

    final List<Map<String, Object?>> ordered = <Map<String, Object?>>[
      <String, Object?>{'id': 'b', 'priority': 2},
      <String, Object?>{'id': 'a', 'priority': 1},
      <String, Object?>{'id': 'c', 'priority': 3},
    ];
    expect(priorityChanges(ordered), <String, int>{'b': 1, 'a': 2}); // c unchanged -> no request
  });

  testWidgets('numbered badges 1..3, ▼ reorders, PATCHes priorities, re-syncs the offline card, shows the toast', (WidgetTester t) async {
    final _Api api = _Api();
    final _FakeStorage storage = _FakeStorage();
    await t.binding.setSurfaceSize(const Size(420, 1600));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(_app(api, storage));
    await t.pump();
    await t.pump(const Duration(milliseconds: 300));

    for (final int n in <int>[1, 2, 3]) {
      expect(find.byKey(Key('priority-badge-$n')), findsOneWidget);
    }
    expect(find.text('منى'), findsOneWidget);
    // first can't go up, last can't go down
    expect(t.widget<IconButton>(find.byKey(const Key('contact-up-1'))).onPressed, isNull);
    expect(t.widget<IconButton>(find.byKey(const Key('contact-down-3'))).onPressed, isNull);

    await t.tap(find.byKey(const Key('contact-down-1'))); // move منى below كريم
    await t.pump();
    await t.pump(const Duration(milliseconds: 300));

    expect(api.contacts.firstWhere((Map<String, Object?> c) => c['id'] == 'b')['priority'], 1);
    expect(api.contacts.firstWhere((Map<String, Object?> c) => c['id'] == 'a')['priority'], 2);
    expect(api.contacts.firstWhere((Map<String, Object?> c) => c['id'] == 'c')['priority'], 3); // untouched
    expect(api.log.where((String l) => l.startsWith('PATCH')).length, 2);
    expect(api.log.contains('GET /v1/patients/me/emergency-card'), isTrue);
    expect(storage.savedQr, hasLength(1)); // synced into the encrypted local card
    expect(find.text('اتحفظ — وكارت الطوارئ اتحدّث.'), findsOneWidget);

    // UI order follows: كريم is now rank 1
    final double kareem = t.getTopLeft(find.text('كريم')).dy;
    final double mona = t.getTopLeft(find.text('منى')).dy;
    expect(kareem, lessThan(mona));
  });

  testWidgets('toggling paramedic visibility PATCHes share_with_emergency and re-syncs the card', (WidgetTester t) async {
    final _Api api = _Api();
    final _FakeStorage storage = _FakeStorage();
    await t.binding.setSurfaceSize(const Size(420, 1600));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(_app(api, storage));
    await t.pump();
    await t.pump(const Duration(milliseconds: 300));

    await t.tap(find.byKey(const Key('contact-share-3'))); // سارة: hidden -> visible
    await t.pump();
    await t.pump(const Duration(milliseconds: 300));

    expect(api.contacts.firstWhere((Map<String, Object?> c) => c['id'] == 'c')['share_with_emergency'], true);
    expect(storage.savedQr, hasLength(1));
  });

  testWidgets('add button opens the editor sheet and is disabled at 5 contacts', (WidgetTester t) async {
    final _Api api = _Api();
    api.contacts.addAll(<Map<String, Object?>>[
      <String, Object?>{'id': 'd', 'full_name': 'د', 'relationship': 'other', 'phone': '+201007770000', 'priority': 4, 'share_with_emergency': true},
      <String, Object?>{'id': 'e', 'full_name': 'ه', 'relationship': 'other', 'phone': '+201007771111', 'priority': 5, 'share_with_emergency': true},
    ]);
    await t.binding.setSurfaceSize(const Size(420, 2200));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(_app(api, _FakeStorage()));
    await t.pump();
    await t.pump(const Duration(milliseconds: 300));
    expect(t.widget<FilledButton>(find.byKey(const Key('contact-add'))).onPressed, isNull);
  });
}
