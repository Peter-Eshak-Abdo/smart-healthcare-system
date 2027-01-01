import 'package:firebase_auth/firebase_auth.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:smarthealth_mobile/app.dart';
import 'package:smarthealth_mobile/core/config/firebase_config.dart';
import 'package:smarthealth_mobile/core/network/api_exception.dart';
import 'package:smarthealth_mobile/features/auth/data/auth_repository.dart';
import 'package:smarthealth_mobile/l10n/app_localizations_ar.dart';

void main() {
  group('FirebaseConfig.clean (pasted Firebase console debris)', () {
    test('strips trailing comma / semicolon / quotes / whitespace', () {
      expect(FirebaseConfig.clean('AIzaSyExample,'), 'AIzaSyExample');
      expect(FirebaseConfig.clean('"AIzaSyExample",'), 'AIzaSyExample');
      expect(FirebaseConfig.clean(" 'proj.firebaseapp.com' ;"), 'proj.firebaseapp.com');
      expect(FirebaseConfig.clean('plain'), 'plain');
      expect(FirebaseConfig.clean(''), '');
    });
  });

  group('destinationForMe (role routing comes from /v1/me, not a UI toggle)', () {
    test('patient -> patient home', () {
      expect(destinationForMe(<String, Object?>{'role': 'patient'}), AuthDestination.patientHome);
    });
    test('verified paramedic / pharmacist -> their scanners', () {
      Map<String, Object?> staff(String role) => <String, Object?>{
            'role': role,
            'practitioner': <String, Object?>{'license_status': 'verified'},
          };
      expect(destinationForMe(staff('paramedic')).route, '/er/scan');
      expect(destinationForMe(staff('pharmacist')).route, '/rx/scan');
    });
    test('staff with pending licence -> pending screen (no redirect loop)', () {
      final Map<String, Object?> me = <String, Object?>{
        'role': 'pharmacist',
        'practitioner': <String, Object?>{'license_status': 'pending'},
      };
      expect(destinationForMe(me), AuthDestination.pendingLicence);
    });
    test('doctor / admin -> web portal notice', () {
      expect(
        destinationForMe(<String, Object?>{
          'role': 'doctor',
          'practitioner': <String, Object?>{'license_status': 'verified'},
        }),
        AuthDestination.webPortalOnly,
      );
      expect(destinationForMe(<String, Object?>{'role': 'admin'}), AuthDestination.webPortalOnly);
    });
  });

  group('describeAuthError', () {
    final AppLocalizationsAr l10n = AppLocalizationsAr();
    test('wrong password -> Egyptian Arabic copy', () {
      expect(
        describeAuthError(FirebaseAuthException(code: 'invalid-credential'), l10n),
        l10n.errInvalidCredentials,
      );
    });
    test('backend duplicate email detail -> specific message', () {
      const ApiException err = ApiException(
        statusCode: 409,
        code: 'CONFLICT_VERSION',
        message: 'email_already_registered',
      );
      expect(describeAuthError(err, l10n), l10n.errEmailTaken);
    });
    test('offline -> offline message', () {
      const ApiException err = ApiException(
        statusCode: 0,
        code: 'NETWORK_OFFLINE',
        message: 'No internet connection.',
      );
      expect(describeAuthError(err, l10n), l10n.errOffline);
    });
  });

  testWidgets('login links to the sign-up screen', (WidgetTester tester) async {
    await tester.pumpWidget(const ProviderScope(child: SmartHealthApp()));
    await tester.pumpAndSettle();

    expect(find.text('معندكش حساب؟'), findsOneWidget);
    await tester.ensureVisible(find.byKey(const Key('go-register')));
    await tester.tap(find.byKey(const Key('go-register')));
    await tester.pumpAndSettle();

    expect(find.text('إنشاء حساب جديد'), findsWidgets);
    expect(find.byKey(const Key('role-patient')), findsOneWidget);
    expect(find.byKey(const Key('role-paramedic')), findsOneWidget);
  });

  testWidgets('sign-up validates before calling the backend', (WidgetTester tester) async {
    await tester.pumpWidget(const ProviderScope(child: SmartHealthApp()));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const Key('go-register')));
    await tester.tap(find.byKey(const Key('go-register')));
    await tester.pumpAndSettle();

    await tester.enterText(find.byKey(const Key('reg-password')), 'short');
    await tester.ensureVisible(find.byKey(const Key('reg-next')));
    await tester.tap(find.byKey(const Key('reg-next')));
    await tester.pumpAndSettle();

    expect(find.text('كلمة السر لازم تكون 8 حروف على الأقل'), findsOneWidget);
    expect(find.text('اكتب رقم موبايل صحيح، مثلاً 01001234567'), findsOneWidget);
  });

  testWidgets('password reset opens with the typed email and checks it', (WidgetTester tester) async {
    await tester.pumpWidget(const ProviderScope(child: SmartHealthApp()));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('login-email')), 'not-an-email');
    await tester.ensureVisible(find.byKey(const Key('go-forgot')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('go-forgot')));
    await tester.pumpAndSettle();

    expect(find.text('استرجاع كلمة السر'), findsOneWidget);
    expect(find.text('not-an-email'), findsWidgets);
    await tester.ensureVisible(find.byKey(const Key('reset-send')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('reset-send')));
    await tester.pumpAndSettle();
    expect(find.text('اكتب بريد إلكتروني صحيح'), findsOneWidget);
    expect(find.byKey(const Key('reset-sent')), findsNothing);
  });

  testWidgets('signed-out user cannot open the patient portal', (WidgetTester tester) async {
    await tester.pumpWidget(const ProviderScope(child: SmartHealthApp()));
    await tester.pumpAndSettle();

    final BuildContext ctx = tester.element(find.byType(Scaffold).first);
    GoRouter.of(ctx).go('/p/home');
    await tester.pumpAndSettle();

    expect(find.text('أهلاً بيك في سمارت هيلث'), findsOneWidget);
  });
}
