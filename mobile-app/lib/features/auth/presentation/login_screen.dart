import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/core/widgets/problem_card.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/firebase_config.dart';
import '../../../core/platform/platform_services.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../l10n/app_localizations.dart';
import '../data/auth_repository.dart';
import '../../../core/widgets/sh_display_settings.dart';
import 'auth_layout.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final TextEditingController _emailCtrl = TextEditingController();
  final TextEditingController _passCtrl = TextEditingController();
  bool _loading = false;

  /// Last failure, rendered as a friendly actionable card.
  Object? _error;

  @override
  void initState() {
    super.initState();
    // Someone who is still signed in goes straight to their own home page.
    if (FirebaseConfig.isSignedIn) unawaited(_continueSession());
  }

  Future<void> _continueSession() async {
    _loading = true;
    try {
      final AuthDestination dest = await ref.read(authRepositoryProvider).resolveCurrentSession();
      if (mounted) _enter(dest);
    } catch (_) {
      // Offline, or the session has ended: the form is there to sign in again.
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _enter(AuthDestination dest) {
    ref.read(activeRoleModeProvider.notifier).state = switch (dest) {
      AuthDestination.paramedic => AppPortalMode.paramedic,
      AuthDestination.pharmacist => AppPortalMode.pharmacist,
      _ => AppPortalMode.patient,
    };
    context.go(dest.route);
  }

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passCtrl.dispose();
    super.dispose();
  }

  Future<void> _signIn() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final AuthDestination dest = await ref
          .read(authRepositoryProvider)
          .signInAndResolve(
            email: _emailCtrl.text.trim(),
            password: _passCtrl.text,
          );
      if (!mounted) return;
      _enter(dest);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final Locale locale = ref.watch(localeProvider);

    return AuthLayout(
      dock: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          // Emergency card dock: reachable without signing in, so it gets its own prominent tile.
          Material(
            color: colors.dangerSurface,
            borderRadius: BorderRadius.circular(ShRadii.md),
            child: InkWell(
              borderRadius: BorderRadius.circular(ShRadii.md),
              onTap: () => context.push('/card'),
              child: Padding(
                padding: const EdgeInsetsDirectional.symmetric(
                  horizontal: 16,
                  vertical: 14,
                ),
                child: Row(
                  children: <Widget>[
                    Icon(Icons.medical_information_outlined, color: colors.danger),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        l10n.authOfflineCardBtn,
                        style: ShFonts.bodyStyle(
                          color: colors.foreground,
                          weight: FontWeight.w700,
                        ),
                      ),
                    ),
                    Icon(Icons.chevron_left, color: colors.mutedForeground),
                  ],
                ),
              ),
            ),
          ),
          if (kIsWeb) ...<Widget>[
            const SizedBox(height: 10),
            Align(
              child: ActionChip(
                labelPadding: const EdgeInsetsDirectional.symmetric(vertical: 6, horizontal: 4),
                avatar: const Icon(Icons.android_rounded, size: 18),
                label: Text(l10n.authDownloadAndroidApk),
                onPressed: () => PlatformServices.openExternalUri(
                  FirebaseConfig.androidApkDownloadUrl,
                ),
              ),
            ),
          ],
        ],
      ),
      title: l10n.authLoginTitle,
      subtitle: l10n.appTagline,
      actions: <Widget>[
        const ShDisplaySettingsButton(),
        TextButton(
          onPressed: () {
            ref
                .read(localeProvider.notifier)
                .state = locale.languageCode == 'ar'
                ? const Locale('en')
                : const Locale('ar');
          },
          child: Text(l10n.navCommonLanguage),
        ),
      ],
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          if (_error != null) ...<Widget>[
            ShProblemCard(
              key: const Key('login-error'),
              error: _error!,
              onRetry: _loading ? null : _signIn,
            ),
            const SizedBox(height: 12),
          ],
          TextField(
            key: const Key('login-email'),
            controller: _emailCtrl,
            keyboardType: TextInputType.emailAddress,
            autofillHints: const <String>[AutofillHints.email],
            textDirection: TextDirection.ltr,
            style: ShFonts.monoStyle(color: colors.foreground, size: 15),
            decoration: InputDecoration(
              labelText: l10n.authEmail,
              prefixIcon: const Icon(Icons.alternate_email, size: 20),
            ),
          ),
          const SizedBox(height: 14),
          TextField(
            key: const Key('login-password'),
            controller: _passCtrl,
            obscureText: true,
            autofillHints: const <String>[AutofillHints.password],
            onSubmitted: (_) => _loading ? null : _signIn(),
            textDirection: TextDirection.ltr,
            style: ShFonts.monoStyle(color: colors.foreground, size: 15),
            decoration: InputDecoration(
              labelText: l10n.authPassword,
              prefixIcon: const Icon(Icons.lock_outline, size: 20),
            ),
          ),
          Align(
            alignment: AlignmentDirectional.centerEnd,
            child: TextButton(
              key: const Key('go-forgot'),
              onPressed: _loading
                  ? null
                  : () => context.push('/forgot-password', extra: _emailCtrl.text.trim()),
              child: Text(l10n.authForgotPassword),
            ),
          ),
          const SizedBox(height: 8),
          FilledButton.icon(
            onPressed: _loading ? null : _signIn,
            icon: _loading
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.login, size: 20),
            label: Text(_loading ? '…' : l10n.authSignInBtn),
          ),
          const SizedBox(height: 10),
          Wrap(
            alignment: WrapAlignment.center,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: <Widget>[
              Text(
                l10n.authNoAccount,
                style: TextStyle(color: colors.mutedForeground),
              ),
              TextButton(
                key: const Key('go-register'),
                onPressed: _loading ? null : () => context.push('/register'),
                child: Text(l10n.authCreateAccount),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
