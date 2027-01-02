import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/core/network/api_client.dart';
import 'package:smarthealth_mobile/core/providers/app_providers.dart';
import 'package:smarthealth_mobile/core/theme/app_theme.dart';
import 'package:smarthealth_mobile/core/voice/dictation.dart';
import 'package:smarthealth_mobile/core/voice/voice.dart';
import 'package:smarthealth_mobile/features/care/care_data.dart';
import 'package:smarthealth_mobile/features/health/health_screen.dart';
import 'package:smarthealth_mobile/features/health/trend_chart.dart';
import 'package:smarthealth_mobile/features/patient/presentation/ai_assistant_screen.dart';
import 'package:smarthealth_mobile/features/profile/sign_ins.dart';
import 'package:smarthealth_mobile/l10n/app_localizations.dart';

Json _bp(String id, int up, int low, String level, int daysAgo) => <String, Object?>{
      'id': id, 'kind': 'bp', 'value': up, 'value2': low, 'sugar_time': null, 'level': level, 'note': null, 'at': DateTime.now().toUtc().subtract(Duration(days: daysAgo)).toIso8601String(),
    };

class _Api implements HttpClientAdapter {
  final List<RequestOptions> calls = <RequestOptions>[];
  final Map<String, Object?> answers = <String, Object?>{};

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    calls.add(o);
    Object? own = answers['${o.method} ${o.path}'];
    if (own is Object? Function()) own = own();
    final (int code, Object? json) = own is (int, Object?) ? own : (200, own ?? <String, Object?>{'data': <Json>[]});
    return ResponseBody.fromString(jsonEncode(json), code, headers: <String, List<String>>{'content-type': <String>['application/json']});
  }

  @override
  void close({bool force = false}) {}
}

class _Ear implements Dictation {
  @override
  final ValueNotifier<bool> listening = ValueNotifier<bool>(false);
  @override
  final ValueNotifier<DictationProblem?> problem = ValueNotifier<DictationProblem?>(null);
  late void Function(String) write;

  @override
  Future<void> start(void Function(String heard) onText) async {
    problem.value = null;
    listening.value = true;
    write = onText;
  }

  @override
  Future<void> stop() async => listening.value = false;
}

class _Mouth implements Voice {
  @override
  final ValueNotifier<String?> reading = ValueNotifier<String?>(null);

  @override
  Future<bool> speak(String text) async {
    reading.value = text;
    return true;
  }

  @override
  Future<void> stop() async => reading.value = null;

  @override
  dynamic noSuchMethod(Invocation i) => super.noSuchMethod(i);
}

late _Api _api;
late _Ear _ear;
late _Mouth _mouth;

Future<void> _settle(WidgetTester t) async {
  for (int i = 0; i < 8; i++) {
    await t.pump(const Duration(milliseconds: 120));
  }
}

Future<void> _show(WidgetTester t, Widget page, {String lang = 'ar'}) async {
  t.view
    ..physicalSize = const Size(390, 5200)
    ..devicePixelRatio = 1;
  addTearDown(t.view.reset);
  final Dio dio = Dio(BaseOptions(baseUrl: 'http://x'))..httpClientAdapter = _api;
  await t.pumpWidget(
    ProviderScope(
      overrides: <Override>[
        apiClientProvider.overrideWithValue(ApiClient(baseUrl: 'http://x', dio: dio, tokenProvider: () async => 't', localeProvider: () => lang)),
        dictationProvider.overrideWithValue(_ear),
        voiceProvider.overrideWithValue(_mouth),
      ],
      child: MaterialApp.router(
        routerConfig: GoRouter(routes: <RouteBase>[GoRoute(path: '/', builder: (_, _) => page)]),
        locale: Locale(lang),
        supportedLocales: AppLocalizations.supportedLocales,
        localizationsDelegates: const <LocalizationsDelegate<dynamic>>[AppLocalizations.delegate, ...GlobalMaterialLocalizations.delegates],
        theme: AppTheme.build(ShThemeMode.dark),
      ),
    ),
  );
  await _settle(t);
}

Future<void> _tap(WidgetTester t, String key) async {
  await t.ensureVisible(find.byKey(Key(key)).first);
  await t.tap(find.byKey(Key(key)).first);
  await _settle(t);
}

Finder _key(String k) => find.byKey(Key(k));
Json _sent(String call) => jsonMap(_api.calls.lastWhere((RequestOptions o) => '${o.method} ${o.path}' == call).data);

void main() {
  setUp(() {
    _api = _Api();
    _ear = _Ear();
    _mouth = _Mouth();
  });

  test('the lines of the chart stand on round numbers around the readings', () {
    expect(ticksFor(82, 142), <num>[80, 100, 120, 140, 160]);
    expect(ticksFor(97, 97), <num>[97, 98]);
    for (final (num low, num high) in <(num, num)>[(60, 186), (70.5, 71.2), (94, 99), (20, 600)]) {
      final List<num> ticks = ticksFor(low, high);
      expect(ticks.first, lessThanOrEqualTo(low));
      expect(ticks.last, greaterThanOrEqualTo(high));
      expect(ticks.length, inInclusiveRange(2, 7));
    }
  });

  test('the limit of sugar follows the time of the meal', () {
    Json r(String time) => <String, Object?>{'level': 'ok', 'sugar_time': time};
    expect(limitFor('sugar', <Json>[r('fasting')]), 126);
    expect(limitFor('sugar', <Json>[r('random'), r('after_meal')]), 200);
    expect(limitFor('sugar', <Json>[r('fasting'), r('random')]), isNull);
    expect(limitFor('bp', <Json>[<String, Object?>{'level': null}]), isNull, reason: 'a child');
  });

  testWidgets('a dangerous pressure is saved and offers the ambulance at once', (WidgetTester t) async {
    _api.answers['POST /v1/patients/me/vitals'] = (201, _bp('v9', 186, 124, 'urgent', 0));
    _api.answers['GET /v1/patients/me/vitals'] = <String, Object?>{'data': <Json>[_bp('v2', 142, 91, 'high', 3), _bp('v1', 128, 82, 'ok', 20)]};
    await _show(t, const HealthScreen());
    expect(t.takeException(), isNull);
    expect(_key('chart-bp'), findsOneWidget);
    expect(find.textContaining('142/91'), findsOneWidget);

    await _tap(t, 'save-vital');
    expect(_api.calls.where((RequestOptions o) => o.method == 'POST'), isEmpty, reason: 'nothing is sent without numbers');
    await t.enterText(_key('vital-value'), '١٨٦');
    await t.enterText(_key('vital-value2'), '124');
    await _tap(t, 'save-vital');
    expect(_sent('POST /v1/patients/me/vitals'), <String, Object?>{'kind': 'bp', 'value': 186, 'value2': 124, 'sugar_time': null});
    expect(_key('vital-urgent'), findsOneWidget);
    expect(find.byIcon(Icons.call), findsOneWidget);

    // A touch on the line reads the nearest point.
    await t.tapAt(t.getTopLeft(_key('chart-bp')) + const Offset(40, 60));
    await _settle(t);
    expect(t.widget<Text>(_key('chart-reading')).data, contains('128/82'));
  });

  testWidgets('a lab report is explained only after consent, and says when no service answered', (WidgetTester t) async {
    bool agreed = false;
    _api.answers['GET /v1/patients/me/lab-reports'] = <String, Object?>{
      'data': <Json>[<String, Object?>{'id': 'r1', 'title': 'صورة دم', 'date': '2026-12-30', 'type': 'image/jpeg', 'size': 90000, 'created_at': '2026-12-30T10:00:00.000Z', 'explanation': null}],
    };
    _api.answers['POST /v1/patients/me/consents'] = () {
      agreed = true;
      return <String, Object?>{};
    };
    _api.answers['POST /v1/patients/me/lab-reports/r1/explain'] = () => agreed
        ? <String, Object?>{'id': 'r1', 'explanation': <String, Object?>{'summary': 'ورّي التحليل لدكتور باطنة.', 'abnormal_values': <Json>[], 'next_steps': <String>['احجز معاد'], 'by_ai': false}}
        : (403, <String, Object?>{'status': 403, 'code': 'RBAC_FORBIDDEN', 'detail': 'consent_required'});
    await _show(t, const HealthScreen());
    await _tap(t, 'explain-r1');
    expect(_key('lab-explanation'), findsNothing);
    await _tap(t, 'sure');
    expect(_sent('POST /v1/patients/me/consents')['type'], 'ai_vision');
    expect(_key('lab-explanation'), findsOneWidget);
    expect(find.textContaining('ورّي التحليل لدكتور باطنة'), findsOneWidget);
    expect(find.textContaining('خدمة القراية مش متاحة'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets('a lab report needs a name before the camera opens', (WidgetTester t) async {
    await _show(t, const HealthScreen(), lang: 'en');
    await _tap(t, 'lab-camera');
    expect(_key('lab-note'), findsOneWidget);
  });

  testWidgets('another device is signed out after one question', (WidgetTester t) async {
    Json row(String id, bool here) => <String, Object?>{'id': id, 'client': here ? 'app' : 'web', 'device': here ? 'Android' : 'Chrome · Windows', 'current': here, 'signed_in_at': '2027-01-01T10:00:00.000Z', 'last_seen_at': '2027-01-02T10:00:00.000Z'};
    _api.answers['GET /v1/auth/sessions'] = <String, Object?>{'data': <Json>[row('a', true), row('b', false)]};
    await _show(t, const Scaffold(body: SingleChildScrollView(child: SignIns())));
    expect(find.text('Chrome · Windows'), findsOneWidget);
    await t.tap(find.descendant(of: _key('sign-in-b'), matching: find.byIcon(Icons.logout)));
    await _settle(t);
    expect(_api.calls.where((RequestOptions o) => o.method == 'DELETE'), isEmpty);
    await _tap(t, 'sure');
    expect(_api.calls.where((RequestOptions o) => o.method == 'DELETE').single.path, '/v1/auth/sessions/b');
    await _tap(t, 'end-others');
    await _tap(t, 'sure');
    expect(_api.calls.where((RequestOptions o) => o.path == '/v1/auth/sessions/end-others').length, 1);
  });

  testWidgets('assistant: what is spoken is written after what was typed, and nothing is sent by itself', (WidgetTester t) async {
    await _show(t, const Scaffold(body: AiAssistantScreen()));
    final Finder field = find.byType(TextField).first;
    await t.enterText(field, 'من امبارح');
    await _tap(t, 'assistant-mic');
    expect(_key('assistant-voice'), findsOneWidget);
    _ear.write('عندي صداع');
    await _settle(t);
    expect(t.widget<TextField>(field).controller!.text, 'من امبارح عندي صداع');
    expect(_api.calls.where((RequestOptions o) => o.method == 'POST'), isEmpty);
    await _tap(t, 'assistant-mic');
    expect(_ear.listening.value, isFalse);
    _ear.problem.value = DictationProblem.blocked;
    await _settle(t);
    expect(find.textContaining('اسمح للتطبيق بالميكروفون'), findsOneWidget);
  });
}
