import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/firebase_config.dart';
import '../../../core/platform/platform_services.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../l10n/app_localizations.dart';
import '../data/auth_repository.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final TextEditingController _emailCtrl = TextEditingController();
  final TextEditingController _passCtrl = TextEditingController();
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passCtrl.dispose();
    super.dispose();
  }

  Future<void> _signIn() async {
    final AppLocalizations l10n = AppLocalizations.of(context);
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final AuthDestination dest = await ref
          .read(authRepositoryProvider)
          .signInAndResolve(email: _emailCtrl.text.trim(), password: _passCtrl.text);
      if (!mounted) return;
      ref.read(activeRoleModeProvider.notifier).state = switch (dest) {
        AuthDestination.paramedic => AppPortalMode.paramedic,
        AuthDestination.pharmacist => AppPortalMode.pharmacist,
        _ => AppPortalMode.patient,
      };
      context.go(dest.route);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = describeAuthError(e, l10n));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final Locale locale = ref.watch(localeProvider);

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.appName),
        actions: <Widget>[
          TextButton(
            onPressed: () {
              ref.read(localeProvider.notifier).state =
                  locale.languageCode == 'ar'
                      ? const Locale('en')
                      : const Locale('ar');
            },
            child: Text(l10n.navCommonLanguage),
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsetsDirectional.all(20),
          children: <Widget>[
            Text(
              l10n.authLoginTitle,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 6),
            Text(
              l10n.appTagline,
              style: TextStyle(color: colors.mutedForeground),
            ),
            const SizedBox(height: 20),
            const SizedBox(height: 20),
            if (_error != null)
              Container(
                margin: const EdgeInsetsDirectional.only(bottom: 14),
                padding: const EdgeInsetsDirectional.all(12),
                decoration: BoxDecoration(
                  color: colors.danger.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  _error!,
                  style: TextStyle(color: colors.danger, fontSize: 13),
                ),
              ),
            TextField(
              key: const Key('login-email'),
              controller: _emailCtrl,
              keyboardType: TextInputType.emailAddress,
              autofillHints: const <String>[AutofillHints.email],
              textDirection: TextDirection.ltr,
              decoration: InputDecoration(labelText: l10n.authEmail),
            ),
            const SizedBox(height: 12),
            TextField(
              key: const Key('login-password'),
              controller: _passCtrl,
              obscureText: true,
              autofillHints: const <String>[AutofillHints.password],
              onSubmitted: (_) => _loading ? null : _signIn(),
              textDirection: TextDirection.ltr,
              decoration: InputDecoration(labelText: l10n.authPassword),
            ),
            const SizedBox(height: 18),
            FilledButton(
              onPressed: _loading ? null : _signIn,
              child: Padding(
                padding: const EdgeInsetsDirectional.symmetric(vertical: 14),
                child: Text(_loading ? '…' : l10n.authSignInBtn),
              ),
            ),
            const SizedBox(height: 8),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: <Widget>[
                Text(l10n.authNoAccount),
                TextButton(
                  key: const Key('go-register'),
                  onPressed: _loading ? null : () => context.push('/register'),
                  child: Text(l10n.authCreateAccount),
                ),
              ],
            ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: () => context.push('/card'),
              icon: const Icon(Icons.medical_information_outlined),
              label: Text(l10n.authOfflineCardBtn),
            ),
            if (kIsWeb) ...<Widget>[
              const SizedBox(height: 10),
              TextButton.icon(
                onPressed: () => PlatformServices.openExternalUri(
                  FirebaseConfig.androidApkDownloadUrl,
                ),
                icon: const Icon(Icons.android_rounded),
                label: Text(l10n.authDownloadAndroidApk),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
