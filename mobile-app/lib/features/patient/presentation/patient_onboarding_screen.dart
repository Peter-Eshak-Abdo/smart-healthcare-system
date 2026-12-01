import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/core/widgets/problem_card.dart';
import 'package:smarthealth_mobile/l10n/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/providers/app_providers.dart';
import '../data/patient_repository.dart';
import '../../../core/widgets/sh_surfaces.dart';

class PatientOnboardingScreen extends ConsumerStatefulWidget {
  const PatientOnboardingScreen({super.key});

  @override
  ConsumerState<PatientOnboardingScreen> createState() =>
      _PatientOnboardingScreenState();
}

class _PatientOnboardingScreenState
    extends ConsumerState<PatientOnboardingScreen> {
  final TextEditingController _nationalIdCtrl = TextEditingController();
  final TextEditingController _dobCtrl = TextEditingController(
    text: '1990-01-15',
  );
  String _sex = 'male';
  String _bloodType = 'O+';
  bool _submitting = false;

  /// Last failure, rendered as a friendly actionable card.
  Object? _error;

  @override
  void dispose() {
    _nationalIdCtrl.dispose();
    _dobCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final PatientRepository repo = PatientRepository(
        api: ref.read(apiClientProvider),
        encryptedStorage: ref.read(encryptedStorageProvider),
      );
      await repo.submitOnboarding(
        idDocumentNumber: _nationalIdCtrl.text.trim(),
        dateOfBirthIso: _dobCtrl.text.trim(),
        sex: _sex,
        bloodType: _bloodType,
      );
      if (mounted) context.go('/p/home');
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.onboardingTitle)),
      body: ShAdaptiveBody(
        child: SafeArea(
          child: ListView(
            padding: const EdgeInsetsDirectional.all(20),
            children: <Widget>[
              if (_error != null)
                ShProblemCard(
                  error: _error!,
                  onRetry: _submitting ? null : _submit,
                ),
              TextField(
                controller: _nationalIdCtrl,
                textDirection: TextDirection.ltr,
                decoration: InputDecoration(labelText: l10n.authNationalId),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _dobCtrl,
                textDirection: TextDirection.ltr,
                decoration: InputDecoration(
                  labelText: l10n.authDateOfBirth,
                  hintText: l10n.authDobFormatHint,
                ),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _sex,
                decoration: InputDecoration(labelText: l10n.authSex),
                items: <DropdownMenuItem<String>>[
                  DropdownMenuItem<String>(
                    value: 'male',
                    child: Text(l10n.authMale),
                  ),
                  DropdownMenuItem<String>(
                    value: 'female',
                    child: Text(l10n.authFemale),
                  ),
                ],
                onChanged: (String? v) => setState(() => _sex = v ?? 'male'),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _bloodType,
                decoration: InputDecoration(labelText: l10n.authBloodType),
                items:
                    const <String>[
                          'O+',
                          'O-',
                          'A+',
                          'A-',
                          'B+',
                          'B-',
                          'AB+',
                          'AB-',
                        ]
                        .map(
                          (String b) => DropdownMenuItem<String>(
                            value: b,
                            child: Text(b),
                          ),
                        )
                        .toList(),
                onChanged: (String? v) =>
                    setState(() => _bloodType = v ?? 'O+'),
              ),
              const SizedBox(height: 20),
              FilledButton(
                onPressed: _submitting ? null : _submit,
                child: Text(l10n.onboardingSubmit),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
