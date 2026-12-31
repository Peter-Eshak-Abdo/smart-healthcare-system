import 'dart:async';
import 'dart:ui';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'core/config/firebase_config.dart';
import 'core/providers/app_providers.dart';
import 'core/services/push_service.dart';
import 'core/theme/app_theme.dart';
import 'core/widgets/sh_surfaces.dart';
import 'features/auth/presentation/account_status_screen.dart';
import 'features/auth/presentation/forgot_password_screen.dart';
import 'features/auth/presentation/login_screen.dart';
import 'features/auth/presentation/register_screen.dart';
import 'features/common/legal_screen.dart';
import 'features/common/status_screens.dart';
import 'features/emergency_card/presentation/offline_emergency_card_screen.dart';
import 'features/notifications/inbox_screen.dart';
import 'features/notifications/notification_center.dart';
import 'features/paramedic/presentation/er_profile_screen.dart';
import 'features/paramedic/presentation/er_scan_screen.dart';
import 'features/patient/presentation/appointments_screen.dart';
import 'features/patient/presentation/face_enrollment_screen.dart';
import 'features/patient/presentation/medicines_screen.dart';
import 'features/patient/presentation/patient_onboarding_screen.dart';
import 'features/patient/presentation/smart_vision_screen.dart';
import 'features/patient/presentation/patient_shell.dart';
import 'features/pharmacist/presentation/rx_dispense_screen.dart';
import 'features/pharmacist/presentation/rx_scan_screen.dart';
import 'l10n/app_localizations.dart';

final routerProvider = Provider<GoRouter>((Ref ref) {
  return GoRouter(
    initialLocation: '/login',
    // Signed-out users can reach login, sign-up, the offline emergency card, the legal pages and
    // the offline screen. Unknown paths are NOT sent to login any more: they get a real 404.
    redirect: (BuildContext context, GoRouterState state) {
      final String path = state.uri.path;
      if (path == '/' || path.isEmpty) return '/login';
      const Set<String> publicPaths = <String>{
        '/login',
        '/register',
        '/forgot-password',
        '/card',
        '/terms',
        '/privacy',
        '/offline',
      };
      if (publicPaths.contains(path)) return null;
      const List<String> protectedPrefixes = <String>[
        '/pending',
        '/web-only',
        '/notifications',
        '/p/',
        '/er/',
        '/rx/',
      ];
      final bool protected = protectedPrefixes.any(
        (String pre) => path == pre || path.startsWith(pre),
      );
      if (!protected) return null; // -> errorBuilder (404)
      return FirebaseConfig.isSignedIn ? null : '/login';
    },
    errorBuilder: (BuildContext context, GoRouterState state) =>
        const NotFoundScreen(),
    routes: <RouteBase>[
      GoRoute(
        path: '/login',
        builder: (BuildContext context, GoRouterState state) =>
            const LoginScreen(),
      ),
      GoRoute(
        path: '/register',
        builder: (BuildContext context, GoRouterState state) =>
            const RegisterScreen(),
      ),
      GoRoute(
        path: '/forgot-password',
        builder: (BuildContext context, GoRouterState state) =>
            ForgotPasswordScreen(initialEmail: state.extra as String? ?? ''),
      ),
      GoRoute(
        path: '/pending',
        builder: (BuildContext context, GoRouterState state) =>
            const AccountStatusScreen(kind: AccountStatusKind.pendingLicence),
      ),
      GoRoute(
        path: '/web-only',
        builder: (BuildContext context, GoRouterState state) =>
            const AccountStatusScreen(kind: AccountStatusKind.webPortalOnly),
      ),
      GoRoute(
        path: '/terms',
        builder: (BuildContext context, GoRouterState state) =>
            const LegalScreen(doc: LegalDoc.terms),
      ),
      GoRoute(
        path: '/privacy',
        builder: (BuildContext context, GoRouterState state) =>
            const LegalScreen(doc: LegalDoc.privacy),
      ),
      GoRoute(
        path: '/offline',
        builder: (BuildContext context, GoRouterState state) =>
            const OfflineScreen(),
      ),
      GoRoute(
        path: '/card',
        builder: (BuildContext context, GoRouterState state) =>
            const OfflineEmergencyCardScreen(),
      ),
      GoRoute(
        path: '/p/onboarding',
        builder: (BuildContext context, GoRouterState state) =>
            const PatientOnboardingScreen(),
      ),
      GoRoute(
        path: '/p/home',
        builder: (BuildContext context, GoRouterState state) =>
            const PatientShell(initialTab: 0),
      ),
      GoRoute(
        path: '/p/history',
        builder: (BuildContext context, GoRouterState state) =>
            const PatientShell(initialTab: 1),
      ),
      GoRoute(
        path: '/p/assistant',
        builder: (BuildContext context, GoRouterState state) =>
            const PatientShell(initialTab: 2),
      ),
      GoRoute(
        path: '/p/profile',
        builder: (BuildContext context, GoRouterState state) =>
            const PatientShell(initialTab: 3),
      ),
      GoRoute(
        path: '/notifications',
        builder: (BuildContext context, GoRouterState state) =>
            const InboxScreen(),
      ),
      GoRoute(
        path: '/p/appointments',
        builder: (BuildContext context, GoRouterState state) =>
            const AppointmentsScreen(),
      ),
      GoRoute(
        path: '/p/medicines',
        builder: (BuildContext context, GoRouterState state) =>
            const MedicinesScreen(),
      ),
      GoRoute(
        path: '/p/vision',
        builder: (BuildContext context, GoRouterState state) =>
            const SmartVisionScreen(),
      ),
      GoRoute(
        path: '/p/face-enroll',
        builder: (BuildContext context, GoRouterState state) =>
            const FaceEnrollmentScreen(),
      ),
      GoRoute(
        path: '/er/scan',
        builder: (BuildContext context, GoRouterState state) =>
            const ErScanScreen(),
      ),
      GoRoute(
        path: '/er/profile/:sessionId',
        builder: (BuildContext context, GoRouterState state) =>
            ErProfileScreen(sessionId: state.pathParameters['sessionId'] ?? ''),
      ),
      GoRoute(
        path: '/rx/scan',
        builder: (BuildContext context, GoRouterState state) =>
            const RxScanScreen(),
      ),
      GoRoute(
        path: '/rx/dispense/:id',
        builder: (BuildContext context, GoRouterState state) =>
            RxDispenseScreen(
              prescriptionId: state.pathParameters['id'] ?? '',
              verificationId: state.uri.queryParameters['vid'] ?? '',
            ),
      ),
    ],
  );
});

class SmartHealthApp extends ConsumerStatefulWidget {
  const SmartHealthApp({super.key});

  @override
  ConsumerState<SmartHealthApp> createState() => _SmartHealthAppState();
}

class _SmartHealthAppState extends ConsumerState<SmartHealthApp>
    with WidgetsBindingObserver {
  bool _privacyBlur = false;
  late final Future<void> Function() _stopPush;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _stopPush = ref.read(pushServiceProvider).listen(
          onMessage: () => ref.read(pushArrivedProvider.notifier).state++,
          // The router sends a signed-out person to the sign-in page.
          onOpen: (String route) => ref.read(routerProvider).go(route),
        );
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    unawaited(_stopPush());
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final bool blurred =
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.paused;
    if (blurred != _privacyBlur) {
      setState(() => _privacyBlur = blurred);
    }
  }

  @override
  Widget build(BuildContext context) {
    final Locale locale = ref.watch(localeProvider);
    final ShThemeMode themeMode = ref.watch(themeModeProvider);
    final bool largeFont = ref.watch(largeFontProvider);
    final double fontScale = ref.watch(fontScaleProvider);
    final GoRouter router = ref.watch(routerProvider);

    return MaterialApp.router(
      title: 'SmartHealth',
      locale: locale,
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: <LocalizationsDelegate<dynamic>>[
        AppLocalizations.delegate,
        // material_ui ships its own MaterialLocalizations type (flutter_localizations' delegates
        // no longer satisfy it), covering Material, Cupertino and widgets strings.
        ...GlobalMaterialLocalizations.delegates,
      ],
      theme: AppTheme.build(themeMode, largeFont: largeFont),
      routerConfig: router,
      builder: (BuildContext ctx, Widget? child) {
        // Canvas glow sits under the Navigator; screens size themselves (ShAdaptiveBody / split layouts).
        final bool reduceMotion =
            ref.watch(reducedMotionProvider) ||
            themeMode == ShThemeMode.emergency;
        final MediaQueryData media = MediaQuery.of(ctx);
        final Widget content = MediaQuery(
          data: media.copyWith(
            textScaler: TextScaler.linear(fontScale),
            disableAnimations: reduceMotion || media.disableAnimations,
          ),
          child: ShCanvas(
            mode: themeMode,
            child: child ?? const SizedBox.shrink(),
          ),
        );
        final Widget withBanner = OfflineBanner(router: router, child: content);
        if (!_privacyBlur) {
          return withBanner;
        }
        return Stack(
          children: <Widget>[
            withBanner,
            Positioned.fill(
              child: BackdropFilter(
                filter: ImageFilter.blur(sigmaX: 18, sigmaY: 18),
                child: ColoredBox(color: Colors.black.withValues(alpha: 0.45)),
              ),
            ),
          ],
        );
      },
    );
  }
}
