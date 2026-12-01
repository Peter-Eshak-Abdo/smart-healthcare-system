import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/core/network/api_exception.dart';
import 'package:smarthealth_mobile/core/theme/app_theme.dart';
import 'package:smarthealth_mobile/features/patient/presentation/assistant_fallbacks.dart';

Widget _host(Widget home) => MaterialApp(
      theme: AppTheme.build(ShThemeMode.dark),
      locale: const Locale('ar'),
      supportedLocales: const <Locale>[Locale('ar'), Locale('en')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      home: home,
    );

void main() {
  group('detectSelfHarm (local, 0 tokens)', () {
    const List<String> yes = <String>[
      'عايز اموت',
      'أنا عايزة أموت',
      'نفسي اموت وارتاح',
      'هانتحر',
      'بفكر في الانتحار',
      'مش عايز اعيش',
      'عايز اقتل نفسي',
      'تعبت من الحياة',
      'I want to die',
      'thinking about suicide',
      "I don't want to live",
      'I will hurt myself',
    ];
    const List<String> no = <String>[
      'عندي صداع من امبارح',
      'مش عايز اموت', // "I do NOT want to die"
      'جدي مات امبارح وانا حزين',
      'ما عايزش ادوية كتير',
      'my head hurts',
      'how to take paracetamol',
      '',
    ];
    for (final String s in yes) {
      test('flags: $s', () => expect(detectSelfHarm(s), isTrue));
    }
    for (final String s in no) {
      test('does not flag: "$s"', () => expect(detectSelfHarm(s), isFalse));
    }
  });

  test('isAiUnavailable only for server/offline failures, not consent/validation', () {
    ApiException e(int status, String code) => ApiException(statusCode: status, code: code, message: code);
    expect(isAiUnavailable(e(503, 'AI_SERVICE_UNAVAILABLE')), isTrue);
    expect(isAiUnavailable(e(500, 'INTERNAL')), isTrue);
    expect(isAiUnavailable(e(0, 'NETWORK_OFFLINE')), isTrue);
    expect(isAiUnavailable(e(403, 'consent_required')), isFalse);
    expect(isAiUnavailable(e(422, 'VALIDATION_FAILED')), isFalse);
    expect(isAiUnavailable(e(429, 'RATE_LIMITED')), isFalse);
    expect(isAiUnavailable(StateError('x')), isFalse);
  });

  test('pickTrustedContact returns the priority-1 contact and maps full_name -> name', () {
    final Map<String, Object?>? c = pickTrustedContact(<Object?>[
      <String, Object?>{'full_name': 'ثاني', 'phone': '+2011', 'priority': 2},
      <String, Object?>{'full_name': 'أول', 'phone': '+2012', 'priority': 1},
    ]);
    expect(c, <String, Object?>{'name': 'أول', 'phone': '+2012'});
    expect(pickTrustedContact(<Object?>[]), isNull);
    expect(pickTrustedContact(null), isNull);
    expect(pickTrustedContact(<Object?>[<String, Object?>{'full_name': 'x', 'priority': 1}]), isNull); // no phone
  });

  test('the seven manual specialties are exactly the specified Arabic labels', () {
    expect(
      kManualSpecialties.map((s) => s.ar).toList(),
      <String>['باطنة عامة', 'مخ وأعصاب', 'قلب وأوعية دموية', 'جلدية', 'أطفال', 'عظام', 'نسا وتوليد'],
    );
  });

  testWidgets('specialty sheet lists all seven and returns the tapped one', (WidgetTester t) async {
    ({String code, String ar, String en})? picked;
    await t.pumpWidget(_host(Builder(
      builder: (BuildContext ctx) => Scaffold(
        body: Center(
          child: FilledButton(
            onPressed: () async => picked = await showSpecialtyPickerSheet(ctx),
            child: const Text('open'),
          ),
        ),
      ),
    )));
    await t.tap(find.text('open'));
    await t.pumpAndSettle();

    expect(find.text('اختار التخصص بنفسك'), findsOneWidget);
    for (final s in kManualSpecialties) {
      expect(find.byKey(Key('specialty-${s.code}')), findsOneWidget);
    }
    await t.ensureVisible(find.byKey(const Key('specialty-cardiology')));
    await t.tap(find.byKey(const Key('specialty-cardiology')));
    await t.pumpAndSettle();
    expect(picked?.code, 'cardiology');
  });

  testWidgets('crisis screen: hotline, 123 and trusted-contact SMS launch the right URIs; no AI claim is false', (WidgetTester t) async {
    final List<Uri> launched = <Uri>[];
    await t.binding.setSurfaceSize(const Size(420, 1200));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(_host(CalmCrisisScreen(
      trustedContact: const <String, Object?>{'name': 'منى', 'phone': '+201001112222'},
      launcher: (Uri u) async {
        launched.add(u);
        return true;
      },
    )));
    await t.pump(const Duration(milliseconds: 300));

    expect(find.text('إحنا معاك. إنت مش لوحدك.'), findsOneWidget);
    expect(find.textContaining('ومتبعتتش لأي ذكاء اصطناعي'), findsOneWidget);

    await t.tap(find.byKey(const Key('crisis-hotline')));
    await t.tap(find.byKey(const Key('crisis-123')));
    await t.tap(find.byKey(const Key('crisis-trusted')));
    await t.pump();

    expect(launched[0].toString(), 'tel:$kMentalHealthHotline');
    expect(launched[1].toString(), 'tel:123');
    expect(launched[2].scheme, 'sms');
    expect(launched[2].path, '+201001112222');
    expect(launched[2].queryParameters['body'], isNotEmpty);
  });

  testWidgets('without a trusted contact the SMS action is disabled with a hint; "keep talking" closes the screen', (WidgetTester t) async {
    await t.binding.setSurfaceSize(const Size(420, 1200));
    addTearDown(() => t.binding.setSurfaceSize(null));
    await t.pumpWidget(_host(Builder(
      builder: (BuildContext ctx) => Scaffold(
        body: TextButton(
          onPressed: () => Navigator.of(ctx).push<void>(MaterialPageRoute<void>(builder: (_) => const CalmCrisisScreen())),
          child: const Text('go'),
        ),
      ),
    )));
    await t.tap(find.text('go'));
    await t.pump();
    await t.pump(const Duration(milliseconds: 500)); // route animation; the breathing loop never settles

    expect(t.widget<OutlinedButton>(find.byKey(const Key('crisis-trusted'))).onPressed, isNull);
    expect(find.textContaining('ضيف شخص قريب منك'), findsOneWidget);

    await t.tap(find.byKey(const Key('crisis-continue')));
    await t.pump();
    await t.pump(const Duration(milliseconds: 500));
    expect(find.byKey(const Key('calm-crisis')), findsNothing);
  });
}
