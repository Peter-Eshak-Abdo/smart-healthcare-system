import 'package:firebase_auth/firebase_auth.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/data/auth_repository.dart';
import '../../l10n/app_localizations.dart';
import '../providers/app_providers.dart';
import '../widgets/problem_card.dart';

/// Password re-confirmation dialog. Re-authenticates with Firebase; returns false if cancelled.
Future<bool> confirmPasswordDialog(BuildContext context) async {
  final bool? ok = await showDialog<bool>(
    context: context,
    barrierDismissible: false,
    builder: (BuildContext ctx) => const _ConfirmPasswordDialog(),
  );
  return ok ?? false;
}

class _ConfirmPasswordDialog extends StatefulWidget {
  const _ConfirmPasswordDialog();

  @override
  State<_ConfirmPasswordDialog> createState() => _ConfirmPasswordDialogState();
}

class _ConfirmPasswordDialogState extends State<_ConfirmPasswordDialog> {
  final TextEditingController _password = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final User? user = FirebaseAuth.instance.currentUser;
    if (user == null || user.email == null || _password.text.isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await user.reauthenticateWithCredential(
        EmailAuthProvider.credential(email: user.email!, password: _password.text),
      );
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = describeAuthError(e, l10n));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return AlertDialog(
      key: const Key('confirm-identity-dialog'),
      icon: const Icon(Icons.verified_user_outlined),
      title: Text(l10n.stepUpTitle),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(l10n.stepUpBody),
          const SizedBox(height: 12),
          TextField(
            key: const Key('confirm-identity-password'),
            controller: _password,
            obscureText: true,
            autofocus: true,
            textDirection: TextDirection.ltr,
            decoration: InputDecoration(labelText: l10n.authPassword, errorText: _error, errorMaxLines: 3),
            onSubmitted: (_) => _submit(),
          ),
        ],
      ),
      actions: <Widget>[
        TextButton(
          onPressed: _busy ? null : () => Navigator.of(context).pop(false),
          child: Text(l10n.commonCancel),
        ),
        FilledButton(
          key: const Key('confirm-identity-submit'),
          onPressed: _busy ? null : _submit,
          child: _busy
              ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
              : Text(l10n.stepUpConfirm),
        ),
      ],
    );
  }
}

/// Obtains a step-up token (biometrics or password) for a sensitive patient action.
Future<String> obtainStepUp(BuildContext context, WidgetRef ref, {String purpose = 'pickup_token'}) {
  final AppLocalizations l10n = AppLocalizations.of(context);
  return ref.read(stepUpServiceProvider).obtain(
        purpose: purpose,
        biometricReason: l10n.stepUpReason,
        confirmPassword: () => confirmPasswordDialog(context),
      );
}

/// Shows any failure as the friendly, actionable problem card in a bottom sheet.
Future<void> showProblemSheet(BuildContext context, Object error, {VoidCallback? onRetry}) {
  return showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    builder: (BuildContext ctx) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
        child: ShProblemCard(
          error: error,
          onRetry: onRetry == null
              ? null
              : () {
                  Navigator.of(ctx).pop();
                  onRetry();
                },
        ),
      ),
    ),
  );
}
