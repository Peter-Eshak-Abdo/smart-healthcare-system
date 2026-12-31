import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/core/providers/app_providers.dart';
import 'package:smarthealth_mobile/core/security/encrypted_storage.dart';
import 'package:smarthealth_mobile/features/emergency_card/presentation/offline_emergency_card_screen.dart';
import 'package:smarthealth_mobile/features/patient/data/patient_repository.dart';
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

  test('buildEmergencyDisplay keeps only paramedic-visible contacts, ordered by priority', () {
    final Map<String, Object?> d = buildEmergencyDisplay(
      critical: <String, Object?>{
        'blood_type': <String, Object?>{'value': 'A+'},
        'allergies': <Object?>[
          <String, Object?>{'allergen': <String, Object?>{'code': 'X', 'name': <String, Object?>{'ar': 'بنسلين', 'en': 'Penicillin'}}, 'free_text': null, 'severity': 'severe'},
          <String, Object?>{'allergen': null, 'free_text': 'فول سوداني', 'severity': 'mild'},
        ],
        'chronic_conditions': <Object?>[
          <String, Object?>{'name': <String, Object?>{'ar': 'ضغط', 'en': 'Hypertension'}},
        ],
        'current_medications': <Object?>[
          <String, Object?>{'drug': <String, Object?>{'id': 'd', 'display': 'Concor'}, 'dose_text': '5mg · twice_daily'},
        ],
      },
      contacts: <String, Object?>{
        'data': <Object?>[
          <String, Object?>{'full_name': 'ب', 'phone': '+2011', 'priority': 2, 'share_with_emergency': true},
          <String, Object?>{'full_name': 'مخفي', 'phone': '+2012', 'priority': 1, 'share_with_emergency': false},
          <String, Object?>{'full_name': 'أ', 'phone': '+2013', 'priority': 1, 'share_with_emergency': true},
        ],
      },
      me: <String, Object?>{'full_name': 'س', 'patient': <String, Object?>{'mrn': 'MRN-9'}},
    );
    expect(d['blood_type'], 'A+');
    expect(d['mrn'], 'MRN-9');
    expect((d['contacts']! as List<Object?>).map((Object? c) => (c! as Map<String, Object?>)['name']), <String>['أ', 'ب']); // hidden one dropped
    expect(((d['allergies']! as List<Object?>)[1]! as Map<String, Object?>)['name'], 'فول سوداني');
    expect(d['conditions'], <String>['ضغط']);
    expect(d['medications'], <String>['Concor 5mg · مرتين في اليوم']);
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

  testWidgets('no stored card -> clear instruction, no fake data', (WidgetTester t) async {
    await _open(t, _Storage());
    expect(find.textContaining('مفيش كارت محفوظ'), findsOneWidget);
    expect(find.byKey(const Key('offline-qr')), findsNothing);
    expect(find.byKey(const Key('blood-type-giant')), findsNothing);
  });
}
