import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/problem_card.dart';
import '../../../core/widgets/sh_display_settings.dart';
import '../../../l10n/app_localizations.dart';
import '../data/auth_repository.dart';
import 'auth_layout.dart';

/// Sends the password-reset link. The answer is the same whether or not the address has an account.
class ForgotPasswordScreen extends ConsumerStatefulWidget {
  const ForgotPasswordScreen({super.key, this.initialEmail = ''});

  final String initialEmail;

  @override
  ConsumerState<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends ConsumerState<ForgotPasswordScreen> {
  final GlobalKey<FormState> _form = GlobalKey<FormState>();
  late final TextEditingController _email = TextEditingController(text: widget.initialEmail);
  bool _sending = false;
  bool _sent = false;
  Object? _problem;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (!(_form.currentState?.validate() ?? false)) return;
    setState(() {
      _sending = true;
      _problem = null;
    });
    try {
      await ref.read(authRepositoryProvider).sendPasswordReset(_email.text);
      if (mounted) setState(() => _sent = true);
    } catch (e) {
      if (mounted) setState(() => _problem = e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    return AuthLayout(
      title: l10n.authResetTitle,
      subtitle: l10n.authResetBody,
      actions: const <Widget>[ShDisplaySettingsButton()],
      child: Form(
        key: _form,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            if (_problem != null) ...<Widget>[
              ShProblemCard(key: const Key('reset-error'), error: _problem!),
              const SizedBox(height: 12),
            ],
            if (_sent) ...<Widget>[
              Semantics(
                liveRegion: true,
                child: Text(
                  l10n.authResetSent,
                  key: const Key('reset-sent'),
                  style: TextStyle(color: colors.success, fontWeight: FontWeight.w600),
                ),
              ),
              const SizedBox(height: 12),
            ],
            TextFormField(
              key: const Key('reset-email'),
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              textDirection: TextDirection.ltr,
              decoration: InputDecoration(labelText: l10n.authEmail),
              validator: (String? v) =>
                  RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(v?.trim() ?? '')
                  ? null
                  : l10n.authErrEmail,
              onFieldSubmitted: (_) => _sending ? null : _send(),
            ),
            const SizedBox(height: 16),
            FilledButton(
              key: const Key('reset-send'),
              onPressed: _sending ? null : _send,
              child: Text(_sending ? '…' : (_sent ? l10n.authResetAgain : l10n.authResetSend)),
            ),
            const SizedBox(height: 8),
            TextButton(
              onPressed: () => context.go('/login'),
              child: Text(l10n.authBackToLogin),
            ),
          ],
        ),
      ),
    );
  }
}
