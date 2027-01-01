import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/l10n/app_localizations.dart';
import 'package:smarthealth_mobile/core/network/api_client.dart';
import 'package:smarthealth_mobile/core/providers/app_providers.dart';
import 'package:smarthealth_mobile/core/theme/app_theme.dart';
import 'package:smarthealth_mobile/core/widgets/smart_vision_scanner.dart';
import 'package:smarthealth_mobile/features/patient/presentation/smart_vision_screen.dart';

/// Records the request and answers with canned JSON — no network.
class _StubAdapter implements HttpClientAdapter {
  _StubAdapter(this.body);
  final Map<String, Object?> body;
  final List<RequestOptions> calls = <RequestOptions>[];

  /// Refuses photos until the patient has agreed, like the API does.
  bool needsConsent = false;

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    calls.add(options);
    if (options.path.endsWith('/consents')) needsConsent = false;
    if (needsConsent) {
      return ResponseBody.fromString('{"code":"RBAC_FORBIDDEN","detail":"consent_required"}', 403, headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>['application/json'],
      });
    }
    return ResponseBody.fromString(jsonEncode(body), 200, headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>['application/json'],
    });
  }

  @override
  void close({bool force = false}) {}
}

Widget _app(_StubAdapter adapter, {Future<XFile?> Function(ImageSource)? picker}) {
  final Dio dio = Dio(BaseOptions(baseUrl: 'http://stub'))..httpClientAdapter = adapter;
  final ApiClient api = ApiClient(
    baseUrl: 'http://stub',
    tokenProvider: () async => 't',
    localeProvider: () => 'ar',
    dio: dio,
  );
  return ProviderScope(
    overrides: <Override>[apiClientProvider.overrideWithValue(api)],
    child: MaterialApp(
      theme: AppTheme.build(ShThemeMode.dark),
      locale: const Locale('ar'),
      supportedLocales: const <Locale>[Locale('ar'), Locale('en')],
      localizationsDelegates: <LocalizationsDelegate<dynamic>>[
        AppLocalizations.delegate,
        ...GlobalMaterialLocalizations.delegates,
      ],
      home: SmartVisionScreen(picker: picker),
    ),
  );
}

Future<XFile?> _fakePhoto(ImageSource _) async =>
    XFile.fromData(Uint8List.fromList(<int>[0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), name: 'p.jpg');

void main() {
  testWidgets('capture is enabled and a medicine-box photo shows the allergy alert + usage', (WidgetTester t) async {
    final _StubAdapter adapter = _StubAdapter(<String, Object?>{
      'detected_brand': 'Augmentin 1g',
      'detected_generic': 'Amoxicillin / Clavulanic Acid',
      'matched_drug_id': 'drug-amox-clav-1000',
      'usage_summary': 'مضاد حيوي',
      'timing': 'في بداية الأكل',
      'allergy_warnings': <String>['تحذير حساسية: هذا الدواء يحتوي على (CLS-PENICILLINS)'],
      'medication_warnings': <String>[],
      'provider': 'gemini',
      'image_hash': 'a' * 64,
    });
    await t.binding.setSurfaceSize(const Size(420, 1400));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(_app(adapter, picker: _fakePhoto));
    await t.pump(const Duration(milliseconds: 300));

    final FilledButton capture = t.widget<FilledButton>(find.byKey(const Key('vision-capture')));
    expect(capture.onPressed, isNotNull); // no longer "coming soon"

    await t.tap(find.text('علبة دواء').first); // medicine-box mode
    await t.pump(const Duration(milliseconds: 300));
    await t.tap(find.byKey(const Key('vision-capture')));
    await t.pump();
    await t.pump(const Duration(milliseconds: 300));

    expect(adapter.calls.single.path, '/v1/ai/vision/medicine-box');
    expect(find.byKey(const Key('vision-result')), findsOneWidget);
    expect(find.textContaining('تحذير حساسية'), findsOneWidget);
    expect(find.text('Augmentin 1g'), findsOneWidget);
  });

  testWidgets('lab report mode renders abnormal values with a status pill', (WidgetTester t) async {
    final _StubAdapter adapter = _StubAdapter(<String, Object?>{
      'summary': 'السكر عالي شوية',
      'abnormal_values': <Object?>[
        <String, Object?>{'test_name': 'HbA1c', 'value': '8.1%', 'status': 'high', 'meaning': 'أعلى من الطبيعي'},
      ],
      'recommended_specialty_code': 'internal_medicine',
      'next_steps': <String>['زور دكتور باطنة'],
      'provider': 'cache',
      'image_hash': 'b' * 64,
    });
    await t.binding.setSurfaceSize(const Size(420, 1600));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(_app(adapter, picker: _fakePhoto));
    await t.pump(const Duration(milliseconds: 300));
    await t.tap(find.byKey(const Key('vision-gallery')));
    await t.pump();
    await t.pump(const Duration(milliseconds: 300));

    expect(adapter.calls.single.path, '/v1/ai/vision/lab-report');
    expect(find.text('HbA1c'), findsOneWidget);
    expect(find.text('مرتفع'), findsOneWidget);
    expect(find.textContaining('زور دكتور باطنة'), findsOneWidget);
  });

  testWidgets('asks for consent once, and sends nothing more after a refusal', (WidgetTester t) async {
    final _StubAdapter adapter = _StubAdapter(<String, Object?>{'summary': 'ok'})..needsConsent = true;
    await t.binding.setSurfaceSize(const Size(420, 1600));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(_app(adapter, picker: _fakePhoto));
    await t.pump(const Duration(milliseconds: 300));

    Future<void> capture() async {
      await t.tap(find.byKey(const Key('vision-capture')));
      await t.pump();
      await t.pump(const Duration(milliseconds: 400));
    }

    await capture();
    await t.tap(find.text('لأ'));
    await t.pump(const Duration(milliseconds: 400));
    expect(adapter.calls, hasLength(1));

    await capture();
    await t.tap(find.byKey(const Key('vision-consent-accept')));
    await t.pump();
    await t.pump(const Duration(milliseconds: 400));
    expect(adapter.calls.map((RequestOptions o) => o.path).skip(1), <String>[
      '/v1/ai/vision/lab-report',
      '/v1/patients/me/consents',
      '/v1/ai/vision/lab-report',
    ]);
    expect(find.byKey(const Key('vision-result')), findsOneWidget);
  });

  testWidgets('a cancelled picker sends nothing', (WidgetTester t) async {
    final _StubAdapter adapter = _StubAdapter(<String, Object?>{});
    await t.pumpWidget(_app(adapter, picker: (ImageSource _) async => null));
    await t.pump(const Duration(milliseconds: 300));
    await t.tap(find.byKey(const Key('vision-capture')));
    await t.pump(const Duration(milliseconds: 300));
    expect(adapter.calls, isEmpty);
    expect(find.byKey(const Key('vision-result')), findsNothing);
  });

  testWidgets('offline fallback result is labelled, never presented as a real analysis', (WidgetTester t) async {
    await t.binding.setSurfaceSize(const Size(420, 1400));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(MaterialApp(
      theme: AppTheme.build(ShThemeMode.dark),
      locale: const Locale('ar'),
      supportedLocales: const <Locale>[Locale('ar'), Locale('en')],
      localizationsDelegates: <LocalizationsDelegate<dynamic>>[
        AppLocalizations.delegate,
        ...GlobalMaterialLocalizations.delegates,
      ],
      home: const Scaffold(
        body: VisionResultView(
          mode: VisionMode.paperRx,
          arabic: true,
          data: <String, Object?>{
            'medications': <Object?>[],
            'notes': 'تعذر قراءة الروشتة تلقائياً',
            'provider': 'deterministic_fallback',
          },
        ),
      ),
    ));
    expect(find.text('التحليل الذكي مش متاح دلوقتي'), findsOneWidget);
    expect(find.text('تعذر قراءة الروشتة تلقائياً'), findsOneWidget);
  });
}
