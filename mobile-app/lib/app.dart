import 'dart:async';
import 'dart:math' as math;
import 'dart:ui';

import 'package:shared_preferences/shared_preferences.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'core/brand/role_icon.dart';
import 'core/config/firebase_config.dart';
import 'core/prefs/preferences.dart';
import 'core/providers/app_providers.dart';
import 'core/reminders/plan.dart';
import 'core/reminders/reminder_service.dart';
import 'core/services/push_service.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/motion_tokens.dart';
import 'core/time/cairo_time.dart';
import 'core/widgets/sh_surfaces.dart';
import 'features/health/health_screen.dart';
import 'features/auth/presentation/role_selector.dart';
import 'features/auth/presentation/account_status_screen.dart';
import 'features/auth/presentation/forgot_password_screen.dart';
import 'features/auth/presentation/login_screen.dart';
import 'features/auth/presentation/register_screen.dart';
import 'features/common/legal_screen.dart';
import 'features/common/online_guard.dart';
import 'features/common/status_screens.dart';
import 'features/emergency_card/card_keeper.dart';
import 'features/emergency_card/presentation/offline_emergency_card_screen.dart';
import 'features/notifications/campaign_view.dart';
import 'features/notifications/inbox_screen.dart';
import 'features/notifications/notification_center.dart';
import 'features/offline/offline_hub_screen.dart';
import 'features/paramedic/presentation/er_profile_screen.dart';
import 'features/paramedic/presentation/er_scan_screen.dart';
import 'features/patient/data/dose_book.dart';
import 'features/patient/presentation/appointments_screen.dart';
import 'features/patient/presentation/dose_alert.dart';
import 'features/patient/presentation/face_enrollment_screen.dart';
import 'features/patient/presentation/medicines_screen.dart';
import 'features/patient/presentation/patient_onboarding_screen.dart';
import 'features/patient/presentation/smart_vision_screen.dart';
import 'features/patient/data/patient_repository.dart';
import 'features/patient/presentation/patient_shell.dart';
import 'features/payments/payment_screen.dart';
import 'features/payments/payments_screen.dart';
import 'features/payments/receipt_screen.dart';
import 'features/pharmacist/presentation/rx_dispense_screen.dart';
import 'features/pharmacist/presentation/rx_scan_screen.dart';
import 'features/profile/details_screen.dart';
import 'features/settings/settings_screen.dart';
import 'features/shop/checkout_screen.dart';
import 'features/shop/orders_screen.dart';
import 'features/shop/pharmacies_screen.dart';
import 'l10n/app_localizations.dart';

/// Whose page this is; null for pages that do not belong to one role.
String? roleOfPath(String path) => switch (path) {
      _ when path.startsWith('/p/') => 'patient',
      _ when path.startsWith('/er/') => 'paramedic',
      _ when path.startsWith('/rx/') => 'pharmacist',
      _ => null,
    };

/// The sign-in page, prepared for [role], which continues to the page that was asked for.
String signInRoute(String? role, Uri wanted) => Uri(
      path: '/login',
      queryParameters: <String, String>{'role': ?role, 'next': '$wanted'},
    ).toString();

/// Addresses of the web portal (`/ar/doctor`, `/en/login?role=…`, `/patient`) work on this site too.
String? portalAddress(Uri uri) {
  final Match? m = RegExp(r'^(?:/(?:ar|en))?(/[a-z-]+)?/?$').firstMatch(uri.path);
  if (m == null) return null;
  final String page = m.group(1) ?? '/login';
  const Map<String, String> homes = <String, String>{
    '/patient': '/p/home',
    '/pharmacist': '/rx/scan',
    '/er': '/er/scan',
    '/doctor': '/web-only',
    '/admin': '/web-only',
    '/pharmacy': '/web-only',
    '/desk': '/web-only',
    '/emergency-card': '/card',
  };
  final String? home = homes[page];
  if (home == null) return uri.path == page ? null : Uri(path: page, query: uri.hasQuery ? uri.query : null).toString();
  // Doctors and administrators work in the web portal, which the page after sign-in opens.
  if (home == '/web-only') return '/login?role=${const <String, String>{'/pharmacy': 'pharmacy_manager', '/desk': 'secretary'}[page] ?? page.substring(1)}';
  return home;
}

final routerProvider = Provider<GoRouter>((Ref ref) {
  return GoRouter(
    initialLocation: '/login',
    // Signed-out users can reach login, sign-up, the offline pages, the settings and the legal pages.
    // Unknown paths are NOT sent to login any more: they get a real 404.
    redirect: (BuildContext context, GoRouterState state) async {
      final String path = state.uri.path;
      if (path == '/' || path.isEmpty) return '/login';
      final String? known = portalAddress(state.uri);
      if (known != null) {
        final String? lang = RegExp('^/(ar|en)(/|\$)').firstMatch(path)?.group(1);
        if (lang != null) scheduleMicrotask(() => ref.read(localeProvider.notifier).state = Locale(lang));
        return known;
      }
      const Set<String> publicPaths = <String>{
        '/login',
        '/register',
        '/forgot-password',
        '/card',
        '/terms',
        '/privacy',
        '/offline',
        '/settings',
      };
      if (publicPaths.contains(path)) return null;
      final String? role = roleOfPath(path);
      const Set<String> anyRole = <String>{'/pending', '/web-only', '/notifications', '/not-authorized', '/me'};
      if (role == null && !anyRole.contains(path)) return null; // -> errorBuilder (404)
      if (!FirebaseConfig.isSignedIn) return signInRoute(role, state.uri);
      final String? own = role == null ? null : await FirebaseConfig.currentRole();
      // The API refuses other roles anyway; this only explains it on a page of its own.
      return own == null || own == role ? null : '/not-authorized';
    },
    errorBuilder: (BuildContext context, GoRouterState state) =>
        const NotFoundScreen(),
    routes: <RouteBase>[
      GoRoute(
        path: '/login',
        builder: (BuildContext context, GoRouterState state) => LoginScreen(
          key: ValueKey<String>('login ${state.uri.query}'),
          role: state.uri.queryParameters['role'],
          next: state.uri.queryParameters['next'],
        ),
      ),
      GoRoute(
        path: '/register',
        builder: (BuildContext context, GoRouterState state) =>
            RegisterScreen(role: state.uri.queryParameters['role']),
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
            const OfflineHubScreen(),
      ),
      GoRoute(
        path: '/settings',
        builder: (BuildContext context, GoRouterState state) =>
            const SettingsScreen(),
      ),
      GoRoute(
        path: '/not-authorized',
        builder: (BuildContext context, GoRouterState state) =>
            const NotAuthorizedScreen(),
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
      GoRoute(path: '/p/health', builder: (_, _) => const HealthScreen()),
      GoRoute(path: '/me', builder: (_, _) => const DetailsScreen()),
      GoRoute(path: '/p/pharmacies', builder: (_, _) => const PharmaciesScreen()),
      GoRoute(path: '/p/pharmacies/:id', builder: (_, GoRouterState s) => CheckoutScreen(pharmacyId: s.pathParameters['id']!)),
      GoRoute(path: '/p/orders', builder: (_, _) => const OrdersScreen()),
      GoRoute(path: '/p/orders/:id', builder: (_, GoRouterState s) => OrderScreen(id: s.pathParameters['id']!)),
      GoRoute(path: '/p/payments', builder: (_, _) => const PaymentsScreen()),
      GoRoute(path: '/p/payments/:id', builder: (_, GoRouterState s) => PaymentScreen(id: s.pathParameters['id']!)),
      GoRoute(path: '/p/receipt/:id', builder: (_, GoRouterState s) => ReceiptScreen(id: s.pathParameters['id']!)),
      GoRoute(
        path: '/p/pay',
        builder: (_, GoRouterState s) => StartPaymentScreen(type: s.uri.queryParameters['type'] ?? 'appointment', id: s.uri.queryParameters['id'] ?? ''),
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
  late final StreamSubscription<bool> _session;
  late final StreamSubscription<RingAnswer> _rings;
  Timer? _clock;
  DateTime _looked = DateTime.now();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    restoreRole(ref.read(sharedPreferencesProvider));
    activeRole.addListener(_newTitle);
    _stopPush = ref.read(pushServiceProvider).listen(
          onMessage: (Campaign? campaign) {
            if (campaign == null) {
              ref.read(pushArrivedProvider.notifier).state++;
              return;
            }
            final GoRouter router = ref.read(routerProvider);
            final BuildContext? page = router.routerDelegate.navigatorKey.currentContext;
            if (page != null) showCampaign(page, router, campaign);
          },
          // The router sends a signed-out person to the sign-in page.
          onOpen: (String route) => ref.read(routerProvider).go(route),
        );
    ref.read(onlineGuardProvider).ask = () {
      final BuildContext? page = ref.read(routerProvider).routerDelegate.navigatorKey.currentContext;
      return page == null ? Future<bool>.value(false) : OnlineGuardDialog.ask(page);
    };
    final ReminderService alarms = ref.read(reminderServiceProvider);
    _rings = alarms.answers.listen(_answerRing);
    _session = FirebaseConfig.signedInChanges.listen((bool signedIn) {
      if (signedIn) {
        unawaited(_begin());
      } else {
        ref.read(preferencesProvider.notifier).leave();
        unawaited(showRole(null, ref.read(sharedPreferencesProvider)));
        unawaited(alarms.cancelAll());
      }
    });
    if (!alarms.supported) _clock = Timer.periodic(const Duration(seconds: 20), (_) => _ringOnPage());
  }

  /// After a sign-in, and when the app opens with somebody signed in.
  Future<void> _begin() async {
    unawaited(ref.read(preferencesProvider.notifier).follow(ref.read(apiClientProvider)));
    final String? role = await FirebaseConfig.currentRole();
    if (!mounted) return;
    if (role != null) unawaited(showRole(role, ref.read(sharedPreferencesProvider)));
    if (role != 'patient') return;
    // Before anything else: from now on the card opens without a connection.
    unawaited(_saveCard());
    // Plans the alarms of the coming days with the newest times.
    await ref.read(doseBookProvider.notifier).load();
    final RingAnswer? first = await ref.read(reminderServiceProvider).firstAnswer();
    if (first != null && mounted) _answerRing(first);
  }

  /// Somebody else's card must never be taken for the card of the person who just signed in.
  Future<void> _saveCard() async {
    final SharedPreferences? prefs = ref.read(sharedPreferencesProvider);
    final String? me = FirebaseConfig.uid;
    if (me == null) return;
    if (isSomebodyElsesCard(me, prefs)) await ref.read(encryptedStorageProvider).wipeCard();
    if (await keepCardFresh(ref.read(patientRepositoryProvider))) await prefs?.setString(cardOwnerSlot, me);
  }

  void _answerRing(RingAnswer a) {
    final DoseBook book = ref.read(doseBookProvider.notifier);
    final Future<void> done = switch (a.action) {
      'taken' => book.answer(a.scheduleId, a.dueAt, 'taken'),
      'later' => book.snooze(a.scheduleId, a.dueAt),
      _ => Future<void>.value(),
    };
    unawaited(done.catchError((Object _) {}));
    ref.read(routerProvider).go('/p/medicines');
  }

  /// Browsers cannot ring by themselves, so the open page looks at the clock.
  void _ringOnPage() {
    final DateTime from = _looked;
    final DateTime now = _looked = DateTime.now();
    final DoseDay? day = ref.read(doseBookProvider).value;
    final Preferences prefs = ref.read(preferencesProvider);
    if (day == null || !prefs.medicines || !FirebaseConfig.isSignedIn) return;
    final Map<String, DateTime> later = ref.read(doseBookProvider.notifier).later;
    final Ring? ring = upcomingRings(day.schedules, day.doses, from, later: later, days: 2)
        .where((Ring r) => !r.at.isAfter(now))
        .firstOrNull;
    final BuildContext? page = ref.read(routerProvider).routerDelegate.navigatorKey.currentContext;
    if (ring == null || page == null) return;
    final String clock = toCairo(now).toIso8601String().substring(11, 16);
    unawaited(showDoseAlert(page, ref, ring.dose, quiet: prefs.isQuiet(clock)));
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _clock?.cancel();
    unawaited(_session.cancel());
    unawaited(_rings.cancel());
    activeRole.removeListener(_newTitle);
    unawaited(_stopPush());
    super.dispose();
  }

  @override
  void didChangePlatformBrightness() {
    ref.read(deviceBrightnessProvider.notifier).state = PlatformDispatcher.instance.platformBrightness;
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final bool blurred =
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.paused;
    if (blurred != _privacyBlur) {
      setState(() => _privacyBlur = blurred);
    }
    // Alarms reach two weeks ahead; opening the app moves that on.
    if (state == AppLifecycleState.resumed) unawaited(ref.read(doseBookProvider.notifier).replan());
  }

  void _newTitle() {
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final Locale locale = ref.watch(localeProvider);
    final ShThemeMode themeMode = ref.watch(themeModeProvider);
    final Preferences prefs = ref.watch(preferencesProvider);
    ref.listen(localeProvider, (_, Locale next) {
      unawaited(ref.read(sharedPreferencesProvider)?.setString(localeSlot, next.languageCode));
    });
    final GoRouter router = ref.watch(routerProvider);

    return MaterialApp.router(
      // The browser tab, and the list of open apps on a phone.
      onGenerateTitle: (BuildContext ctx) => appTitle(AppLocalizations.of(ctx), activeRole.value),
      locale: locale,
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: <LocalizationsDelegate<dynamic>>[
        AppLocalizations.delegate,
        // material_ui ships its own MaterialLocalizations type (flutter_localizations' delegates
        // no longer satisfy it), covering Material, Cupertino and widgets strings.
        ...GlobalMaterialLocalizations.delegates,
      ],
      theme: AppTheme.build(themeMode, vision: prefs.vision, simple: prefs.simple),
      routerConfig: router,
      builder: (BuildContext ctx, Widget? child) {
        // Canvas glow sits under the Navigator; screens size themselves (ShAdaptiveBody / split layouts).
        final bool reduceMotion =
            prefs.reduced ||
            themeMode == ShThemeMode.emergency;
        final MediaQueryData media = MediaQuery.of(ctx);
        final Widget content = MediaQuery(
          data: media.copyWith(
            // The larger of the two: the phone's own text size, or the one chosen here.
            textScaler: TextScaler.linear(math.max(prefs.scale, media.textScaler.scale(16) / 16).clamp(0.9, 1.45)),
            disableAnimations: reduceMotion || media.disableAnimations,
          ),
          child: MotionLevel(
            full: prefs.motion == 'full',
            child: ShCanvas(
              mode: themeMode,
              child: child ?? const SizedBox.shrink(),
            ),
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
