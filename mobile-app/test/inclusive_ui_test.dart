import 'dart:convert';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:smarthealth_mobile/app.dart';
import 'package:smarthealth_mobile/core/guide/guides.dart';
import 'package:smarthealth_mobile/core/network/connectivity.dart';
import 'package:smarthealth_mobile/core/prefs/preferences.dart';
import 'package:smarthealth_mobile/core/providers/app_providers.dart';
import 'package:smarthealth_mobile/features/auth/data/auth_repository.dart';
import 'package:smarthealth_mobile/features/auth/presentation/login_screen.dart';
import 'package:smarthealth_mobile/features/auth/presentation/role_selector.dart';
import 'package:smarthealth_mobile/features/common/recovery.dart';

Future<ProviderContainer> _app(WidgetTester t, String at, {SharedPreferences? store, Size size = const Size(400, 900)}) async {
  await t.binding.setSurfaceSize(size);
  addTearDown(() => t.binding.setSurfaceSize(null));
  final ProviderContainer box = ProviderContainer(overrides: <Override>[
    onlineProvider.overrideWith((Ref ref) => Stream<bool>.value(true)),
    sharedPreferencesProvider.overrideWithValue(store),
  ]);
  addTearDown(box.dispose);
  await t.pumpWidget(UncontrolledProviderScope(container: box, child: const SmartHealthApp()));
  await t.pumpAndSettle();
  box.read(routerProvider).go(at);
  await t.pumpAndSettle();
  return box;
}

String _where(ProviderContainer box) => box.read(routerProvider).routerDelegate.currentConfiguration.uri.toString();

void main() {
  setUp(() => SharedPreferences.setMockInitialValues(<String, Object>{}));

  group('a guest who opens a portal', () {
    for (final (String page, String role, String? next) in <(String, String, String?)>[
      ('/ar/patient', 'patient', '/p/home'),
      ('/en/pharmacist', 'pharmacist', '/rx/scan'),
      ('/er', 'paramedic', '/er/scan'),
      ('/ar/doctor', 'doctor', null),
      ('/en/admin', 'admin', null),
      ('/p/medicines', 'patient', '/p/medicines'),
    ]) {
      testWidgets('$page goes to sign-in as $role', (WidgetTester t) async {
        final ProviderContainer box = await _app(t, page);
        final Uri at = Uri.parse(_where(box));
        expect(at.path, '/login');
        expect(at.queryParameters['role'], role);
        expect(at.queryParameters['next'], next);
        expect(t.widget<RoleSelector>(find.byType(RoleSelector)).role, role);
        if (page.startsWith('/en')) expect(box.read(localeProvider).languageCode, 'en');
      });
    }

    testWidgets('the sign-in address of the web portal works, unknown ones are still 404', (WidgetTester t) async {
      final ProviderContainer box = await _app(t, '/ar/login?role=doctor');
      expect(_where(box), '/login?role=doctor');
      box.read(routerProvider).go('/ar/something');
      await t.pumpAndSettle();
      expect(find.byKey(const Key('not-found-screen')), findsOneWidget);
    });
  });

  test('after sign-in the wanted page opens only when it belongs to the role', () {
    expect(landingRoute(AuthDestination.patientHome, '/p/medicines'), '/p/medicines');
    for (final String? bad in <String?>[null, '/er/scan', 'https://evil.example/p/', '//evil.example/p/', '/login']) {
      expect(landingRoute(AuthDestination.patientHome, bad), AuthDestination.patientHome.route, reason: '$bad');
    }
    expect(roleOfPath('/rx/scan'), 'pharmacist');
    expect(roleOfPath('/settings'), isNull);
  });

  testWidgets('the password can be shown and hidden', (WidgetTester t) async {
    await _app(t, '/login');
    bool hidden() => t
        .widget<EditableText>(
            find.descendant(of: find.byKey(const Key('login-password')), matching: find.byType(EditableText)))
        .obscureText;
    expect(hidden(), isTrue);
    await t.ensureVisible(find.byKey(const Key('password-eye')));
    await t.tap(find.byKey(const Key('password-eye')));
    await t.pumpAndSettle();
    expect(hidden(), isFalse);
    expect(find.bySemanticsLabel(RegExp('كلمة')), findsWidgets);
    await t.tap(find.byKey(const Key('password-eye')));
    await t.pumpAndSettle();
    expect(hidden(), isTrue);
  });

  testWidgets('Senior Comfort changes the whole app in one tap and is remembered', (WidgetTester t) async {
    final SharedPreferences store = await SharedPreferences.getInstance();
    final ProviderContainer box = await _app(t, '/settings', store: store);
    await t.ensureVisible(find.byKey(const Key('preset-senior')));
    await t.tap(find.byKey(const Key('preset-senior')));
    await t.pumpAndSettle();
    final BuildContext page = t.element(find.byKey(const Key('settings-screen')));
    expect(MediaQuery.textScalerOf(page).scale(10), closeTo(13, 0.01));
    expect(MediaQuery.disableAnimationsOf(page), isTrue);
    expect(box.read(preferencesProvider).autoRead, isTrue);

    final PreferencesController next = PreferencesController(store);
    addTearDown(next.dispose);
    expect(next.state.preset, 'senior');
  });

  test('preferences keep what is understood and know quiet hours', () {
    final Preferences p = Preferences.read(<String, Object?>{
      'font': 'huge',
      'theme': 'light',
      'notify': <String, Object?>{
        'quiet': <String, Object?>{'on': true, 'from': '22:00', 'to': '07:00'},
      },
    });
    expect(p.font, 'normal');
    expect(p.theme, 'light');
    expect(p.isQuiet('23:30') && p.isQuiet('06:59'), isTrue);
    expect(p.isQuiet('07:00') || p.isQuiet('12:00'), isFalse);
  });

  testWidgets('a part that fails to draw leaves the rest of the page standing', (WidgetTester t) async {
    final ErrorWidgetBuilder before = ErrorWidget.builder;
    ErrorWidget.builder = (_) => const RecoveryCard();
    bool broken = true;
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: Column(children: <Widget>[
          const Text('rest'),
          Expanded(child: Builder(builder: (_) => broken ? throw StateError('x') : const Text('mended'))),
        ]),
      ),
    ));
    final Object? error = t.takeException();
    ErrorWidget.builder = before;
    expect(error, isStateError);
    expect(find.text('rest'), findsOneWidget);
    expect(find.byKey(const Key('recovery-card')), findsOneWidget);
    broken = false;
    await t.tap(find.byType(TextButton).first);
    await t.pump();
    expect(find.text('mended'), findsOneWidget);
  });

  group('page guides', () {
    final Map<String, Guide> guides = readGuides(File('assets/guides/pages.json').readAsStringSync());

    test('every screen with a guide button has a guide in both languages', () {
      final Set<String> used = <String>{};
      for (final File f in Directory('lib').listSync(recursive: true).whereType<File>().where((File f) => f.path.endsWith('.dart'))) {
        for (final Match m in RegExp(r"PageTools\([^)]*guide: '([a-z-]+)'").allMatches(f.readAsStringSync())) {
          used.add(m.group(1)!);
        }
      }
      used.addAll(<String>['home', 'history', 'assistant', 'profile']);
      expect(used.difference(guides.keys.toSet()), isEmpty);
      for (final Map<String, Object?> g
          in (jsonDecode(File('assets/guides/pages.json').readAsStringSync()) as List<Object?>).cast<Map<String, Object?>>()) {
        for (final Object? s in <Object?>[g['title'], g['intro'], ...g['steps']! as List<Object?>]) {
          expect('${(s! as Map<Object?, Object?>)['ar']}', matches(RegExp('[\u0600-\u06ff]')));
          expect('${(s as Map<Object?, Object?>)['en']}'.trim(), isNotEmpty);
        }
      }
    });

    test('every guide has its numbered picture and its film in both languages', () {
      for (final String id in guides.keys) {
        for (final String lang in <String>['ar', 'en']) {
          expect(File('assets/guides/images/$id.$lang.webp').lengthSync(), greaterThan(2000), reason: '$id $lang');
          expect(File('web/guides/videos/$id.$lang.webm').lengthSync(), greaterThan(2000), reason: '$id $lang');
        }
      }
    });

    testWidgets('the guide opens, and the tour walks over the page', (WidgetTester t) async {
      await _app(t, '/login');
      await t.tap(find.byKey(const Key('open-guide')).first);
      await t.pumpAndSettle();
      expect(find.byKey(const Key('guide-sheet')), findsOneWidget);
      await t.ensureVisible(find.byKey(const Key('guide-tour')));
      await t.tap(find.byKey(const Key('guide-tour')));
      await t.pumpAndSettle();
      expect(find.byKey(const Key('guide-tour-layer')), findsOneWidget);
      await t.tap(find.byKey(const Key('tour-next')));
      await t.pumpAndSettle();
      await t.tap(find.byKey(const Key('tour-close')));
      await t.pumpAndSettle();
      expect(find.byKey(const Key('guide-tour-layer')), findsNothing);
    });
  });
}
