import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:smarthealth_mobile/core/network/api_client.dart';
import 'package:smarthealth_mobile/core/platform/call.dart';
import 'package:smarthealth_mobile/core/providers/app_providers.dart';
import 'package:smarthealth_mobile/core/security/encrypted_storage.dart';
import 'package:smarthealth_mobile/features/emergency_card/card_keeper.dart';
import 'package:smarthealth_mobile/features/emergency_card/presentation/offline_emergency_card_screen.dart';
import 'package:smarthealth_mobile/features/patient/data/patient_repository.dart';
import 'package:smarthealth_mobile/features/patient/presentation/patient_home_screen.dart';
import 'package:smarthealth_mobile/l10n/app_localizations.dart';

class _Storage extends Fake implements EncryptedStorage {
  _Storage({this.card, this.display});
  final Map<String, String>? card;
  final Map<String, Object?>? display;

  @override
  Future<Map<String, String>?> readEmergencyCard() async => card;

  @override
  Future<Map<String, Object?>?> readEmergencyDisplay() async => display;
}

class _NoNetwork extends Fake implements ApiClient {
  @override
  dynamic noSuchMethod(Invocation i) => Future<Map<String, Object?>>.error(const SocketException('no network'));
}

final DateTime _now = DateTime.utc(2026, 12, 1, 12);

Map<String, Object?> _display({String blood = 'O-', String severity = 'anaphylaxis', Duration age = const Duration(hours: 3)}) => <String, Object?>{
      'name': 'أحمد علي',
      'mrn': 'MRN-0001',
      'blood_type': blood,
      'allergies': <Object?>[
        <String, Object?>{'name': 'بنسلين', 'severity': severity},
      ],
      'conditions': <String>['سكر النوع الثاني'],
      'medications': <String>['Metformin 500mg'],
      'contacts': <Object?>[
        <String, Object?>{'name': 'منى', 'phone': '+201001112222', 'priority': 1},
      ],
      'saved_at': _now.subtract(age).toIso8601String(),
    };

Widget _app(_Storage storage) => ProviderScope(
      overrides: <Override>[encryptedStorageProvider.overrideWithValue(storage)],
      child: MaterialApp(
        locale: const Locale('ar'),
        supportedLocales: AppLocalizations.supportedLocales,
        localizationsDelegates: <LocalizationsDelegate<dynamic>>[AppLocalizations.delegate, ...GlobalMaterialLocalizations.delegates],
        home: OfflineEmergencyCardScreen(now: () => _now),
      ),
    );

Future<void> _open(WidgetTester t, _Storage s) async {
  await t.binding.setSurfaceSize(const Size(420, 2400));
  addTearDown(() => t.binding.setSurfaceSize(null));
  await t.pumpWidget(_app(s));
  await t.pump();
  await t.pump(const Duration(milliseconds: 200));
}

Color _bg(WidgetTester t) => t.widget<Scaffold>(find.byType(Scaffold).first).backgroundColor!;

void main() {
  test('age labels and the 7-day stale rule', () {
    expect(offlineAgeLabel(_now.subtract(const Duration(seconds: 20)), _now, arabic: true), 'اتحدّث دلوقتي');
    expect(offlineAgeLabel(_now.subtract(const Duration(hours: 3)), _now, arabic: true), 'اتحدّث من 3 ساعة');
    expect(offlineAgeLabel(_now.subtract(const Duration(days: 9)), _now, arabic: false), 'Updated 9 d ago');
    expect(offlineCardIsStale(_now.subtract(const Duration(days: 6)), _now), isFalse);
    expect(offlineCardIsStale(_now.subtract(const Duration(days: 7)), _now), isTrue);
  });

  test('the server\'s card is stored whole, with names in both languages', () {
    final Map<String, Object?> d = buildEmergencyDisplay(<String, Object?>{
      'full_name': 'س', 'national_id': '29005200112345', 'mrn': 'MRN-9', 'blood_type': 'A+',
      'allergies': <Object?>[<String, Object?>{'name': <String, Object?>{'ar': 'بنسلين', 'en': 'Penicillin'}, 'severity': 'severe'}],
      'conditions': <Object?>[], 'medications': <Object?>['Concor 5 mg'],
      'contacts': <Object?>[<String, Object?>{'name': 'أ', 'phone': '+2013'}],
    });
    expect(d['national_id'], '29005200112345');
    expect(d['blood_type'], 'A+');
    expect(((d['allergies']! as List<Object?>).single! as Map<String, Object?>)['name'], <String, Object?>{'ar': 'بنسلين', 'en': 'Penicillin'});
    expect(d['medications'], <String>['Concor 5 mg']);
  });

  test('a phone keeps the card after signing out, unless its owner switches that off', () async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    final SharedPreferences p = await SharedPreferences.getInstance();
    expect(keepsCard(p), isTrue);
    await setKeepsCard(false, p);
    expect(keepsCard(p), isFalse);
    expect(isSomebodyElsesCard('a', p), isFalse);
    await p.setString(cardOwnerSlot, 'b');
    expect(isSomebodyElsesCard('a', p), isTrue);
  });

  testWidgets('123 opens the dialler; a phone that cannot call shows the number to copy', (WidgetTester t) async {
    final List<Uri> dialled = <Uri>[];
    bool works = true;
    dialler = (Uri u) async {
      dialled.add(u);
      return works;
    };
    addTearDown(() => dialler = null);
    await _open(t, _Storage());
    await t.tap(find.byKey(const Key('card-call')));
    await t.pump();
    expect(dialled.single.toString(), 'tel:123');
    expect(find.byKey(const Key('call-fallback')), findsNothing);
    works = false;
    await t.tap(find.byKey(const Key('card-call')));
    await t.pump();
    await t.pump(const Duration(milliseconds: 400));
    expect(find.textContaining('123'), findsWidgets);
    expect(find.byType(SnackBarAction), findsOneWidget);
  });

  testWidgets('shows REAL stored data (not a hard-coded blood type) in Tier E black/red/yellow/white', (WidgetTester t) async {
    await _open(t, _Storage(card: <String, String>{'qr_payload': 'SHEC1.abc'}, display: _display()));

    expect(find.text('O-'), findsOneWidget); // the stored blood type
    expect(find.text('O+'), findsNothing);
    expect(t.widget<Text>(find.byKey(const Key('blood-type-giant'))).style!.fontSize, greaterThanOrEqualTo(100));
    expect(find.text('أحمد علي'), findsOneWidget);
    expect(find.textContaining('حساسية شديدة'), findsOneWidget);
    expect(find.textContaining('بنسلين'), findsOneWidget);
    expect(find.textContaining('سكر النوع الثاني'), findsOneWidget);
    expect(find.textContaining('Metformin'), findsOneWidget);
    expect(find.textContaining('منى'), findsOneWidget);
    expect(find.byKey(const Key('offline-qr')), findsOneWidget);
    expect(find.textContaining('اتحدّث من 3 ساعة'), findsOneWidget);

    expect(_bg(t), const Color(0xFF000000)); // Emergency Dark
    final Container alert = t.widget<Container>(find.descendant(of: find.byKey(const Key('allergy-block')), matching: find.byType(Container)).first);
    expect((alert.decoration! as BoxDecoration).color, const Color(0xFFFFD60A)); // safety-yellow anaphylaxis block
  });

  testWidgets('Sunlight toggle switches to white with 4px red borders', (WidgetTester t) async {
    await _open(t, _Storage(card: <String, String>{'qr_payload': 'SHEC1.abc'}, display: _display()));
    expect(find.byKey(const Key('offline-card-emergency')), findsOneWidget);

    await t.tap(find.byKey(const Key('sunlight-toggle')));
    await t.pump();
    await t.pump(const Duration(milliseconds: 300));

    expect(find.byKey(const Key('offline-card-sunlight')), findsOneWidget);
    expect(_bg(t), const Color(0xFFFFFFFF));
    final Container panel = t.widget<Container>(find.descendant(of: find.byKey(const Key('allergy-block')), matching: find.byType(Container)).first);
    final Border border = (panel.decoration! as BoxDecoration).border! as Border;
    expect(border.top.width, 4);
    expect(border.top.color, const Color(0xFFB00020));
  });

  testWidgets('a week-old snapshot asks to refresh; unknown blood type is explicit, never invented', (WidgetTester t) async {
    await _open(t, _Storage(card: <String, String>{'qr_payload': 'SHEC1.abc'}, display: _display(blood: 'unknown', age: const Duration(days: 9))));
    expect(find.textContaining('حدّث لما النت يرجع'), findsOneWidget);
    expect(find.text('?'), findsOneWidget);
    expect(find.textContaining('غير مسجّلة'), findsOneWidget);
  });

  testWidgets('a card without readable details never says that there are no allergies', (WidgetTester t) async {
    await _open(t, _Storage(card: <String, String>{'qr_payload': 'SHEC1.abc'}));
    expect(find.byKey(const Key('card-no-details')), findsOneWidget);
    expect(find.textContaining('مفيش حساسية مسجّلة'), findsNothing);
    expect(find.byKey(const Key('blood-type-giant')), findsNothing);
    expect(find.byKey(const Key('card-call')), findsOneWidget);
  });

  testWidgets('home page without internet and without a saved record still leads to the card', (WidgetTester t) async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    await t.pumpWidget(
      ProviderScope(
        overrides: <Override>[
          encryptedStorageProvider.overrideWithValue(_Storage()),
          apiClientProvider.overrideWithValue(_NoNetwork()),
        ],
        child: MaterialApp(
          locale: const Locale('ar'),
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: <LocalizationsDelegate<dynamic>>[AppLocalizations.delegate, ...GlobalMaterialLocalizations.delegates],
          home: const Scaffold(body: PatientHomeScreen()),
        ),
      ),
    );
    await t.pump(const Duration(seconds: 1));
    await t.pump(const Duration(seconds: 1));
    expect(find.byKey(const Key('problem-card')), findsOneWidget);
    expect(find.byKey(const Key('home-card')), findsOneWidget);
  });

  testWidgets('no stored card -> clear instruction, no fake data', (WidgetTester t) async {
    await _open(t, _Storage());
    expect(find.textContaining('مفيش كارت محفوظ'), findsOneWidget);
    expect(find.byKey(const Key('card-sign-in')), findsOneWidget);
    expect(find.byKey(const Key('offline-qr')), findsNothing);
    expect(find.byKey(const Key('blood-type-giant')), findsNothing);
  });
}
