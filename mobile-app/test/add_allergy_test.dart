import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/core/network/api_client.dart';
import 'package:smarthealth_mobile/core/providers/app_providers.dart';
import 'package:smarthealth_mobile/core/theme/app_theme.dart';
import 'package:smarthealth_mobile/features/patient/presentation/add_allergy_sheet.dart';
import 'package:smarthealth_mobile/l10n/app_localizations.dart';

class _Api implements HttpClientAdapter {
  final List<Object?> saved = <Object?>[];

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    if (o.method == 'POST') saved.add(o.data);
    final Object body = o.path == '/v1/ref/allergens' && '${o.queryParameters['query']}'.startsWith('بنس')
        ? <String, Object?>{
            'data': <Object?>[
              <String, Object?>{
                'type': 'drug_class',
                'code': 'CLS-PENICILLINS',
                'name': <String, Object?>{'ar': 'البنسلين', 'en': 'Penicillins'},
              },
            ],
          }
        : <String, Object?>{'data': <Object?>[]};
    return ResponseBody.fromString(jsonEncode(body), 200, headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>['application/json'],
    });
  }

  @override
  void close({bool force = false}) {}
}

Future<_Api> _open(WidgetTester t) async {
  final _Api api = _Api();
  await t.binding.setSurfaceSize(const Size(390, 1200));
  addTearDown(() => t.binding.setSurfaceSize(null));
  await t.pumpWidget(
    ProviderScope(
      overrides: <Override>[
        apiClientProvider.overrideWithValue(
          ApiClient(
            baseUrl: 'http://stub',
            tokenProvider: () async => 't',
            localeProvider: () => 'ar',
            dio: Dio(BaseOptions(baseUrl: 'http://stub'))..httpClientAdapter = api,
          ),
        ),
      ],
      child: MaterialApp(
        theme: AppTheme.build(ShThemeMode.dark),
        locale: const Locale('ar'),
        supportedLocales: AppLocalizations.supportedLocales,
        localizationsDelegates: <LocalizationsDelegate<dynamic>>[
          AppLocalizations.delegate,
          ...GlobalMaterialLocalizations.delegates,
        ],
        home: const Scaffold(body: AddAllergySheet()),
      ),
    ),
  );
  await t.pumpAndSettle();
  return api;
}

void main() {
  testWidgets('a name from the list is saved as a code', (WidgetTester t) async {
    final _Api api = await _open(t);
    await t.enterText(find.byKey(const Key('allergy-name')), 'بنس');
    await t.pump(const Duration(milliseconds: 350));
    await t.pumpAndSettle();
    await t.tap(find.text('البنسلين'));
    await t.pumpAndSettle();
    await t.tap(find.text('شديدة'));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('allergy-save')));
    await t.pumpAndSettle();
    expect(api.saved.single, <String, Object?>{
      'allergen_type': 'drug_class',
      'allergen_code': 'CLS-PENICILLINS',
      'free_text': null,
      'severity': 'severe',
      'reaction': null,
    });
  });

  testWidgets('anything else is kept as written, and a severity is required', (WidgetTester t) async {
    final _Api api = await _open(t);
    await t.enterText(find.byKey(const Key('allergy-name')), 'لاتكس');
    await t.pump(const Duration(milliseconds: 350));
    await t.pumpAndSettle();
    expect(t.widget<FilledButton>(find.byKey(const Key('allergy-save'))).onPressed, isNull);
    await t.tap(find.text('بسيطة'));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('allergy-save')));
    await t.pumpAndSettle();
    final Map<Object?, Object?> sent = api.saved.single! as Map<Object?, Object?>;
    expect(<Object?>[sent['allergen_type'], sent['allergen_code'], sent['free_text']], <Object?>['other', null, 'لاتكس']);
  });
}
