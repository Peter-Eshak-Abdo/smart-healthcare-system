import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/widgets/holo_skeleton.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/page_tools.dart';
import '../../../core/widgets/problem_card.dart';
import '../../../core/widgets/sh_motion.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../l10n/app_localizations.dart';
import '../../auth/presentation/auth_layout.dart' show LatticePainter;
import '../../auth/presentation/medical_scene.dart';
import '../data/patient_repository.dart';

/// `YYYY-MM-DD`, a real calendar date, not in the future, not before 1900.
bool isValidDateOfBirth(String raw, {DateTime? now}) {
  final RegExpMatch? m = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(raw.trim());
  if (m == null) return false;
  final int y = int.parse(m.group(1)!);
  final int mo = int.parse(m.group(2)!);
  final int d = int.parse(m.group(3)!);
  final DateTime dt = DateTime(y, mo, d);
  if (dt.year != y || dt.month != mo || dt.day != d) return false; // e.g. 2023-02-31
  return y >= 1900 && !dt.isAfter(now ?? DateTime.now());
}

/// First-run profile: national ID, date of birth, sex and blood type. Nothing is pre-filled with a
/// guess — a wrong blood type in a medical record is worse than an empty one, so "unknown" is an
/// explicit choice and is simply not sent.
class PatientOnboardingScreen extends ConsumerStatefulWidget {
  const PatientOnboardingScreen({super.key});

  @override
  ConsumerState<PatientOnboardingScreen> createState() => _PatientOnboardingScreenState();
}

class _PatientOnboardingScreenState extends ConsumerState<PatientOnboardingScreen> {
  static const List<String> _bloodTypes = <String>['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'unknown'];

  final TextEditingController _nationalIdCtrl = TextEditingController();
  final TextEditingController _dobCtrl = TextEditingController();
  String _sex = 'male';
  String _bloodType = 'unknown';
  bool _submitting = false;
  bool _touched = false;

  /// Last failure, rendered as a friendly actionable card.
  Object? _error;

  @override
  void dispose() {
    _nationalIdCtrl.dispose();
    _dobCtrl.dispose();
    super.dispose();
  }

  bool get _idOk => RegExp(r'^\d{14}$').hasMatch(_nationalIdCtrl.text.trim());
  bool get _dobOk => isValidDateOfBirth(_dobCtrl.text);

  Future<void> _submit() async {
    setState(() => _touched = true);
    if (!_idOk || !_dobOk) return;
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
        bloodType: _bloodType == 'unknown' ? null : _bloodType,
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
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final ShColors c = context.shColors;
    final TextTheme t = Theme.of(context).textTheme;

    return Scaffold(
      key: const Key('onboarding-screen'),
      appBar: AppBar(title: Text(l10n.onboardingTitle), actions: const <Widget>[PageTools(guide: 'onboarding')]),
      body: Stack(
        children: <Widget>[
          Positioned.fill(
            child: IgnorePointer(child: CustomPaint(painter: LatticePainter(c.primary))),
          ),
          ShAdaptiveBody(
            child: SafeArea(
              child: ListView(
                padding: const EdgeInsetsDirectional.all(20),
                children: <Widget>[
                  const ShStaggerIn(index: 0, child: MedicalScene(role: 'patient', height: 150)),
                  const SizedBox(height: 14),
                  ShStaggerIn(
                    index: 1,
                    child: Text(
                      ar ? 'أهلاً بيك! خلّينا نجهّز ملفك الطبي' : 'Welcome! Let us set up your medical profile',
                      style: t.headlineSmall?.copyWith(fontWeight: FontWeight.w800),
                    ),
                  ),
                  const SizedBox(height: 6),
                  ShStaggerIn(
                    index: 2,
                    child: Text(
                      ar
                          ? 'دقيقة واحدة بس. البيانات دي بتساعد الدكتور والإسعاف يتصرفوا صح لو احتجتهم.'
                          : 'One minute. This helps your doctor and paramedics act correctly if you ever need them.',
                      style: t.bodyLarge?.copyWith(color: c.mutedForeground, height: 1.6),
                    ),
                  ),
                  const SizedBox(height: 18),
                  if (_error != null)
                    Padding(
                      padding: const EdgeInsetsDirectional.only(bottom: 12),
                      child: ShProblemCard(error: _error!, onRetry: _submitting ? null : _submit),
                    ),
                  ShStaggerIn(
                    index: 3,
                    child: ShGlassCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: <Widget>[
                          _StepTitle(icon: Icons.badge_outlined, label: ar ? 'هويتك' : 'Your identity'),
                          const SizedBox(height: 12),
                          TextField(
                            key: const Key('onboarding-national-id'),
                            controller: _nationalIdCtrl,
                            keyboardType: TextInputType.number,
                            maxLength: 14,
                            textDirection: TextDirection.ltr,
                            onChanged: (_) => setState(() {}),
                            decoration: InputDecoration(
                              labelText: l10n.authNationalId,
                              counterText: '',
                              errorText: _touched && !_idOk ? l10n.authErrNationalId : null,
                            ),
                          ),
                          const SizedBox(height: 12),
                          TextField(
                            key: const Key('onboarding-dob'),
                            controller: _dobCtrl,
                            keyboardType: TextInputType.datetime,
                            textDirection: TextDirection.ltr,
                            onChanged: (_) => setState(() {}),
                            decoration: InputDecoration(
                              labelText: l10n.authDateOfBirth,
                              hintText: l10n.authDobFormatHint,
                              errorText: _touched && !_dobOk ? l10n.authDobFormatHint : null,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  ShStaggerIn(
                    index: 4,
                    child: ShGlassCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          _StepTitle(icon: Icons.favorite_border, label: ar ? 'بياناتك الصحية' : 'Your health basics'),
                          const SizedBox(height: 12),
                          Text(l10n.authSex, style: t.labelLarge),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: <Widget>[
                              for (final (String v, String label) in <(String, String)>[('male', l10n.authMale), ('female', l10n.authFemale)])
                                ChoiceChip(
                                  key: Key('onboarding-sex-$v'),
                                  label: Text(label),
                                  selected: _sex == v,
                                  materialTapTargetSize: MaterialTapTargetSize.padded,
                                  onSelected: (_) => setState(() => _sex = v),
                                ),
                            ],
                          ),
                          const SizedBox(height: 16),
                          Text(l10n.authBloodType, style: t.labelLarge),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: <Widget>[
                              for (final String b in _bloodTypes)
                                ChoiceChip(
                                  key: Key('onboarding-blood-$b'),
                                  label: Text(b == 'unknown' ? (ar ? 'مش عارف' : 'Not sure') : b, textDirection: TextDirection.ltr),
                                  selected: _bloodType == b,
                                  materialTapTargetSize: MaterialTapTargetSize.padded,
                                  onSelected: (_) => setState(() => _bloodType = b),
                                ),
                            ],
                          ),
                          if (_bloodType == 'unknown')
                            Padding(
                              padding: const EdgeInsetsDirectional.only(top: 8),
                              child: Text(
                                ar
                                    ? 'مفيش مشكلة — الدكتور هيأكّدها بتحليل بعدين.'
                                    : 'No problem — your doctor can confirm it with a lab test later.',
                                style: t.bodySmall?.copyWith(color: c.mutedForeground),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  ShStaggerIn(
                    index: 5,
                    child: Row(
                      children: <Widget>[
                        Icon(Icons.lock_outline, size: 18, color: c.success),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            ar ? 'بياناتك مشفّرة ومحدش يشوفها غير بإذنك.' : 'Your data is encrypted and only visible with your permission.',
                            style: t.bodySmall?.copyWith(color: c.mutedForeground),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  FilledButton(
                    key: const Key('onboarding-submit'),
                    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56)),
                    onPressed: _submitting ? null : _submit,
                    child: _submitting
                        ? const Beat()
                        : Text(l10n.onboardingSubmit),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _StepTitle extends StatelessWidget {
  const _StepTitle({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    return Row(
      children: <Widget>[
        Container(
          width: 36,
          height: 36,
          decoration: BoxDecoration(color: c.primary.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(12)),
          child: Icon(icon, size: 20, color: c.primary),
        ),
        const SizedBox(width: 10),
        Expanded(child: Text(label, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700))),
      ],
    );
  }
}
