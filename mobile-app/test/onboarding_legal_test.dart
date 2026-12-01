import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/core/network/api_client.dart';
import 'package:smarthealth_mobile/core/providers/app_providers.dart';
import 'package:smarthealth_mobile/core/theme/app_theme.dart';
import 'package:smarthealth_mobile/features/common/legal_screen.dart';
import 'package:smarthealth_mobile/features/patient/presentation/patient_onboarding_screen.dart';
import 'package:smarthealth_mobile/l10n/app_localizations.dart';

class _Api implements HttpClientAdapter {
  final List<RequestOptions> calls = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    calls.add(o);
    return ResponseBody.fromString(jsonEncode(<String, Object?>{'ok': true}), 200, headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>['application/json'],
    });
  }

  @override
  void close({bool force = false}) {}
}

Widget _host(Widget home, {_Api? api}) {
  final ApiClient client = ApiClient(
    baseUrl: 'http://stub',
    tokenProvider: () async => 't',
    localeProvider: () => 'ar',
    dio: Dio(BaseOptions(baseUrl: 'http://stub'))..httpClientAdapter = (api ?? _Api()),
  );
  final GoRouter router = GoRouter(
    routes: <RouteBase>[
      GoRoute(path: '/', builder: (_, __) => home),
      GoRoute(path: '/p/home', builder: (_, __) => const Scaffold(body: Text('HOME'))),
      GoRoute(path: '/register', builder: (_, __) => const Scaffold(body: Text('REGISTER'))),
      GoRoute(path: '/privacy', builder: (_, __) => const LegalScreen(doc: LegalDoc.privacy)),
    ],
  );
  return ProviderScope(
    overrides: <Override>[apiClientProvider.overrideWithValue(client)],
    child: MaterialApp.router(
      routerConfig: router,
      theme: AppTheme.build(ShThemeMode.dark),
      locale: const Locale('ar'),
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: <LocalizationsDelegate<dynamic>>[AppLocalizations.delegate, ...GlobalMaterialLocalizations.delegates],
    ),
  );
}

void main() {
  test('isValidDateOfBirth accepts real past dates only', () {
    final DateTime now = DateTime(2026, 12, 1);
    expect(isValidDateOfBirth('1990-01-15', now: now), isTrue);
    expect(isValidDateOfBirth('2026-12-01', now: now), isTrue);
    expect(isValidDateOfBirth('2026-12-02', now: now), isFalse); // future
    expect(isValidDateOfBirth('2023-02-31', now: now), isFalse); // not a date
    expect(isValidDateOfBirth('1899-12-31', now: now), isFalse);
    expect(isValidDateOfBirth('15/01/1990', now: now), isFalse);
    expect(isValidDateOfBirth('', now: now), isFalse);
  });

  testWidgets('nothing is pre-filled: empty DOB, blood type "not sure" selected', (WidgetTester t) async {
    await t.binding.setSurfaceSize(const Size(420, 1500));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(_host(const PatientOnboardingScreen()));
    await t.pump(const Duration(milliseconds: 600));

    expect(t.widget<TextField>(find.byKey(const Key('onboarding-dob'))).controller!.text, isEmpty);
    expect(t.widget<ChoiceChip>(find.byKey(const Key('onboarding-blood-unknown'))).selected, isTrue);
    expect(t.widget<ChoiceChip>(find.byKey(const Key('onboarding-blood-O+'))).selected, isFalse);
  });

  testWidgets('submit is blocked until ID and DOB are valid, then sends the profile (unknown blood type is omitted)', (WidgetTester t) async {
    final _Api api = _Api();
    await t.binding.setSurfaceSize(const Size(420, 1500));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(_host(const PatientOnboardingScreen(), api: api));
    await t.pump(const Duration(milliseconds: 600));

    await t.ensureVisible(find.byKey(const Key('onboarding-submit')));
    await t.tap(find.byKey(const Key('onboarding-submit')));
    await t.pump();
    expect(api.calls, isEmpty); // invalid -> nothing sent
    expect(find.text('الرقم القومي لازم يكون 14 رقم'), findsOneWidget);

    await t.enterText(find.byKey(const Key('onboarding-national-id')), '29001011234567');
    await t.enterText(find.byKey(const Key('onboarding-dob')), '1990-01-15');
    await t.tap(find.byKey(const Key('onboarding-sex-female')));
    await t.pump();
    await t.ensureVisible(find.byKey(const Key('onboarding-submit')));
    await t.tap(find.byKey(const Key('onboarding-submit')));
    await t.pump();
    await t.pump(const Duration(milliseconds: 400));

    expect(api.calls, hasLength(1));
    final Map<Object?, Object?> body = api.calls.single.data as Map<Object?, Object?>;
    expect(body['sex'], 'female');
    expect(body['date_of_birth'] ?? body['dob'], '1990-01-15');
    expect(body.containsKey('blood_type'), isFalse);
  });

  testWidgets('a chosen blood type is sent', (WidgetTester t) async {
    final _Api api = _Api();
    await t.binding.setSurfaceSize(const Size(420, 1500));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(_host(const PatientOnboardingScreen(), api: api));
    await t.pump(const Duration(milliseconds: 600));
    await t.enterText(find.byKey(const Key('onboarding-national-id')), '29001011234567');
    await t.enterText(find.byKey(const Key('onboarding-dob')), '1990-01-15');
    await t.tap(find.byKey(const Key('onboarding-blood-AB-')));
    await t.pump();
    await t.ensureVisible(find.byKey(const Key('onboarding-submit')));
    await t.tap(find.byKey(const Key('onboarding-submit')));
    await t.pump();
    await t.pump(const Duration(milliseconds: 400));
    expect((api.calls.single.data as Map<Object?, Object?>)['blood_type'], 'AB-');
  });

  testWidgets('legal screens render every numbered section and navigate', (WidgetTester t) async {
    await t.binding.setSurfaceSize(const Size(420, 3200));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(_host(const LegalScreen(doc: LegalDoc.terms)));
    await t.pump(const Duration(milliseconds: 900));

    expect(find.byKey(const Key('terms-screen')), findsOneWidget);
    for (int i = 1; i <= 8; i++) {
      expect(find.byKey(Key('legal-section-$i')), findsOneWidget, reason: 'section $i');
    }
    await t.ensureVisible(find.byKey(const Key('legal-switch')));
    await t.tap(find.byKey(const Key('legal-switch')));
    await t.pump();
    await t.pump(const Duration(milliseconds: 600));
    expect(find.byKey(const Key('privacy-screen')), findsOneWidget);
  });
}
