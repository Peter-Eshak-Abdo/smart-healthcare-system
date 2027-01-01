import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:smarthealth_mobile/app.dart';
import 'package:smarthealth_mobile/core/errors/describe_problem.dart';
import 'package:smarthealth_mobile/core/network/api_exception.dart';
import 'package:smarthealth_mobile/core/network/connectivity.dart';
import 'package:smarthealth_mobile/core/widgets/problem_card.dart';
import 'package:smarthealth_mobile/l10n/app_localizations.dart';
import 'package:smarthealth_mobile/l10n/app_localizations_ar.dart';

Widget _host(Widget child) => ProviderScope(
  overrides: [
    onlineProvider.overrideWith((Ref ref) => Stream<bool>.value(true)),
  ],
  child: MaterialApp.router(
    locale: const Locale('ar'),
    supportedLocales: AppLocalizations.supportedLocales,
    localizationsDelegates: <LocalizationsDelegate<dynamic>>[
        AppLocalizations.delegate,
        // material_ui ships its own MaterialLocalizations type (flutter_localizations' delegates
        // no longer satisfy it), covering Material, Cupertino and widgets strings.
        ...GlobalMaterialLocalizations.delegates,
      ],
    routerConfig: GoRouter(
      routes: <RouteBase>[
        GoRoute(
          path: '/',
          builder: (BuildContext c, GoRouterState s) =>
              Scaffold(body: ListView(children: <Widget>[child])),
        ),
        GoRoute(
          path: '/login',
          builder: (BuildContext c, GoRouterState s) =>
              const Scaffold(body: Text('LOGIN')),
        ),
        GoRoute(
          path: '/register',
          builder: (BuildContext c, GoRouterState s) =>
              const Scaffold(body: Text('REGISTER')),
        ),
      ],
    ),
  ),
);

void main() {
  final AppLocalizationsAr ar = AppLocalizationsAr();

  group('describeProblem', () {
    test(
      '422 dob mismatch -> specific title, help and the date-of-birth field',
      () {
        const ApiException e = ApiException(
          statusCode: 422,
          code: 'VALIDATION_FAILED',
          message: 'dob_mismatch_with_national_id',
          requestId: 'req-1',
          fieldErrors: <ApiFieldError>[
            ApiFieldError(
              path: 'date_of_birth',
              code: 'custom',
              message: 'dob_mismatch_with_national_id',
            ),
          ],
        );
        final DescribedProblem p = describeProblem(e, ar);
        expect(p.title, ar.errDobMismatch);
        expect(p.help, ar.helpDobMismatch);
        expect(p.category, ProblemCategory.validation);
        expect(p.fields.single.label, ar.authDateOfBirth);
        expect(p.requestId, 'req-1');
      },
    );

    test('503 encryption_not_configured -> maintenance, retry, explains nothing was saved', () {
      const ApiException e = ApiException(
        statusCode: 503,
        code: 'INTERNAL_ERROR',
        message: 'encryption_not_configured',
      );
      final DescribedProblem p = describeProblem(e, ar);
      expect(p.title, ar.errEncryptionNotConfigured);
      expect(p.help, ar.helpEncryption);
      expect(p.category, ProblemCategory.maintenance);
      expect(p.actions, <ProblemAction>[ProblemAction.retry]);
    });

    test('409 in_progress -> the first request is still running: wait and press again', () {
      const ApiException e = ApiException(statusCode: 409, code: 'IDEMPOTENCY_KEY_CONFLICT', message: 'in_progress');
      expect(describeProblem(e, ar).title, ar.errStillWorking);
    });

    test('503 database_quota_exceeded -> says the daily limit is used up and when it returns', () {
      const ApiException e = ApiException(
        statusCode: 503,
        code: 'INTERNAL_ERROR',
        message: 'database_quota_exceeded',
      );
      final DescribedProblem p = describeProblem(e, ar);
      expect(p.title, ar.errDatabaseQuota);
      expect(p.help, ar.helpDatabaseQuota);
      expect(p.help, contains('10'));
      expect(p.category, ProblemCategory.maintenance);
      expect(p.actions, <ProblemAction>[ProblemAction.retry]);
    });

    test('email already registered -> conflict with a sign-in action', () {
      const ApiException e = ApiException(
        statusCode: 409,
        code: 'CONFLICT_VERSION',
        message: 'email_already_registered',
      );
      final DescribedProblem p = describeProblem(e, ar);
      expect(p.actions, <ProblemAction>[ProblemAction.login]);
      expect(p.help, ar.helpEmailTaken);
    });

    test('offline -> network category with retry', () {
      const ApiException e = ApiException(
        statusCode: 0,
        code: 'NETWORK_OFFLINE',
        message: 'No internet connection.',
      );
      final DescribedProblem p = describeProblem(e, ar);
      expect(p.category, ProblemCategory.network);
      expect(p.title, ar.errOfflineTitle);
    });
  });

  testWidgets('ShProblemCard shows what to do and navigates with its action', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      _host(
        const ShProblemCard(
          error: ApiException(
            statusCode: 409,
            code: 'CONFLICT_VERSION',
            message: 'email_already_registered',
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining(ar.errWhatNow), findsOneWidget);
    await tester.tap(find.byKey(const Key('problem-action-login')));
    await tester.pumpAndSettle();
    expect(find.text('LOGIN'), findsOneWidget);
  });

  testWidgets(
    'unknown route shows the 404 screen instead of bouncing to login',
    (WidgetTester tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            onlineProvider.overrideWith((Ref ref) => Stream<bool>.value(true)),
          ],
          child: const SmartHealthApp(),
        ),
      );
      await tester.pumpAndSettle();
      final BuildContext ctx = tester.element(find.byType(Scaffold).first);
      GoRouter.of(ctx).go('/no/such/page');
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('not-found-screen')), findsOneWidget);
      expect(find.text(ar.notFoundTitle), findsOneWidget);
    },
  );

  testWidgets('terms and privacy are reachable from the app (public routes)', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          onlineProvider.overrideWith((Ref ref) => Stream<bool>.value(true)),
        ],
        child: const SmartHealthApp(),
      ),
    );
    await tester.pumpAndSettle();
    final BuildContext ctx = tester.element(find.byType(Scaffold).first);
    GoRouter.of(ctx).go('/terms');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('terms-screen')), findsOneWidget);
    // The sections are in a lazy list below the hero card: scroll to it like a reader would.
    await tester.scrollUntilVisible(find.text(ar.legalTermsS2H), 300, scrollable: find.byType(Scrollable).first);
    expect(find.text(ar.legalTermsS2H), findsOneWidget);
    GoRouter.of(tester.element(find.byType(Scaffold).first)).go('/privacy');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('privacy-screen')), findsOneWidget);
  });

  testWidgets('offline banner appears while offline', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          onlineProvider.overrideWith((Ref ref) => Stream<bool>.value(false)),
        ],
        child: const SmartHealthApp(),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('offline-banner')), findsOneWidget);
  });
}
