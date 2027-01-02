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
import '../../../core/widgets/holo_skeleton.dart';
import '../../../core/widgets/page_tools.dart';
import '../../../core/widgets/password_field.dart';
import 'auth_layout.dart';
import 'medical_scene.dart';
import 'role_selector.dart';

/// The page somebody wanted before signing in, if it belongs to the account that signed in. Nothing else is followed,
/// so a link cannot send people to another site or another role's pages.
String landingRoute(AuthDestination dest, String? wanted) {
  final Uri? to = Uri.tryParse(wanted ?? '');
  final String? own = switch (dest) {
    AuthDestination.patientHome => '/p/',
    AuthDestination.paramedic => '/er/',
    AuthDestination.pharmacist => '/rx/',
    _ => null,
  };
  if (to == null || own == null || to.hasScheme || to.hasAuthority) return dest.route;
  return to.path.startsWith(own) || to.path == '/notifications' || (own == '/p/' && to.path == '/card') ? '$to' : dest.route;
}

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key, this.role, this.next});

  /// Chosen on the home page or by the page that needs a sign-in. It only prepares this screen.
  final String? role;
  final String? next;

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final TextEditingController _emailCtrl = TextEditingController();
  final TextEditingController _passCtrl = TextEditingController();
  final GlobalKey<FormState> _form = GlobalKey<FormState>();
  late String _role = roleIcons.containsKey(widget.role) ? widget.role! : 'patient';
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
    context.go(landingRoute(dest, widget.next));
  }

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passCtrl.dispose();
    super.dispose();
  }

  Future<void> _signIn() async {
    if (!(_form.currentState?.validate() ?? false)) return;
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
      role: _role,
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
        const PageTools(guide: 'login'),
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
      child: Form(
        key: _form,
        child: AutofillGroup(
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
          RoleSelector(role: _role, onPick: (String r) => setState(() => _role = r)),
          const SizedBox(height: 16),
          TextFormField(
            key: const Key('login-email'),
            controller: _emailCtrl,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.next,
            autofillHints: const <String>[AutofillHints.email],
            autovalidateMode: AutovalidateMode.onUnfocus,
            textDirection: TextDirection.ltr,
            style: ShFonts.monoStyle(color: colors.foreground, size: 15),
            validator: (String? v) =>
                RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(v?.trim() ?? '') ? null : l10n.authEmailInvalid,
            decoration: InputDecoration(
              labelText: l10n.authEmail,
              errorMaxLines: 3,
              prefixIcon: const Icon(Icons.alternate_email, size: 20),
            ),
          ),
          const SizedBox(height: 14),
          PasswordField(
            key: const Key('login-password'),
            controller: _passCtrl,
            label: l10n.authPassword,
            validator: (String? v) => (v ?? '').isEmpty ? l10n.authErrRequired : null,
            onSubmitted: (_) => _loading ? null : _signIn(),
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
            key: const Key('login-submit'),
            onPressed: _loading ? null : _signIn,
            icon: _loading
                ? const Beat()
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
          DemoAccounts(
            onUse: (String role, String email, String password) => setState(() {
              _role = role;
              _emailCtrl.text = email;
              _passCtrl.text = password;
              _error = null;
            }),
          ),
        ],
          ),
        ),
      ),
    );
  }
}
