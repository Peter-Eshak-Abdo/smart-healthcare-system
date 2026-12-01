import 'package:flutter/gestures.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/errors/describe_problem.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/problem_card.dart';
import '../../../l10n/app_localizations.dart';
import '../data/auth_repository.dart';
import '../../../core/widgets/sh_surfaces.dart';

/// Self-service sign-up (patient or clinical staff) wired to `POST /v1/auth/register`.
class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final GlobalKey<FormState> _step1Key = GlobalKey<FormState>();
  final GlobalKey<FormState> _step2Key = GlobalKey<FormState>();

  int _step = 0;
  String _role = 'patient';
  String _sex = 'male';
  String _bloodType = 'unknown';
  String? _specialty;
  DateTime? _dob;
  bool _acceptTerms = false;
  bool _obscure = true;
  bool _submitting = false;
  String? _error;

  /// Server/Firebase failure shown as a rich, actionable card.
  Object? _problem;

  // Pushed on top of this screen, so the half-filled form is still here when the user comes back.
  late final TapGestureRecognizer _termsTap = TapGestureRecognizer()
    ..onTap = () => context.push('/terms');
  late final TapGestureRecognizer _privacyTap = TapGestureRecognizer()
    ..onTap = () => context.push('/privacy');

  final TextEditingController _name = TextEditingController();
  final TextEditingController _email = TextEditingController();
  final TextEditingController _phone = TextEditingController();
  final TextEditingController _password = TextEditingController();
  final TextEditingController _confirm = TextEditingController();
  final TextEditingController _nationalId = TextEditingController();
  final TextEditingController _license = TextEditingController();

  static const List<String> _bloodTypes = <String>[
    'A+',
    'A-',
    'B+',
    'B-',
    'AB+',
    'AB-',
    'O+',
    'O-',
  ];
  static const Map<String, (String, String)> _specialties =
      <String, (String, String)>{
        'general_practice': ('طب عام', 'General Practice'),
        'internal_medicine': ('باطنة', 'Internal Medicine'),
        'cardiology': ('قلب وأوعية دموية', 'Cardiology'),
        'emergency_medicine': ('طب الطوارئ', 'Emergency Medicine'),
      };

  bool get _isStaff => _role != 'patient';

  @override
  void dispose() {
    _termsTap.dispose();
    _privacyTap.dispose();
    for (final TextEditingController c in <TextEditingController>[
      _name,
      _email,
      _phone,
      _password,
      _confirm,
      _nationalId,
      _license,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  String _isoDate(DateTime d) =>
      '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  Future<void> _pickDob() async {
    final DateTime now = DateTime.now();
    final DateTime? picked = await showDatePicker(
      context: context,
      initialDate: _dob ?? DateTime(now.year - 25),
      firstDate: DateTime(1900),
      lastDate: now,
    );
    if (picked != null) setState(() => _dob = picked);
  }

  void _next() {
    if (_step1Key.currentState?.validate() ?? false) {
      setState(() {
        _step = 1;
        _error = null;
        _problem = null;
      });
    }
  }

  Future<void> _submit() async {
    final AppLocalizations l10n = AppLocalizations.of(context);
    if (!(_step2Key.currentState?.validate() ?? false)) return;
    if (_dob == null) {
      setState(
        () => _error = '${l10n.authDateOfBirth}: ${l10n.authErrRequired}',
      );
      return;
    }
    if (!_acceptTerms) {
      setState(() => _error = l10n.authErrTerms);
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
      _problem = null;
    });

    final String email = _email.text.trim().toLowerCase();
    final String nid = _nationalId.text.trim();
    final Map<String, Object?> payload = <String, Object?>{
      'role': _role,
      'email': email,
      'phone': _phone.text.trim(),
      'password': _password.text,
      'confirm_password': _confirm.text,
      'full_name': _name.text.trim(),
      'date_of_birth': _isoDate(_dob!),
      'sex': _sex,
      'preferred_locale': ref.read(localeProvider).languageCode == 'en'
          ? 'en'
          : 'ar',
      'accept_terms': true,
      if (nid.isNotEmpty) 'national_id': nid,
      if (!_isStaff) 'blood_type': _bloodType,
      if (_isStaff) 'license_number': _license.text.trim(),
      if (_isStaff && _specialty != null) 'specialty_code': _specialty,
    };

    final AuthRepository repo = ref.read(authRepositoryProvider);
    try {
      await repo.register(payload);
      final AuthDestination dest = await repo.signInAndResolve(
        email: email,
        password: _password.text,
      );
      if (mounted) context.go(dest.route);
    } catch (e) {
      if (!mounted) return;
      // Errors about step-1 fields (email, phone, password, name) take the user back there.
      const Set<String> step1Fields = <String>{
        'email',
        'phone',
        'password',
        'confirm_password',
        'full_name',
      };
      final String key = problemKey(e);
      final bool step1 =
          DescribedProblem.fieldPathsOf(e).any(step1Fields.contains) ||
          <String>{
            'email_already_registered',
            'phone_already_registered',
            'invalid_phone',
            'weak_password',
          }.contains(key);
      setState(() {
        _problem = e;
        if (step1) _step = 0;
      });
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  String? _required(String? v, AppLocalizations l10n) =>
      (v == null || v.trim().isEmpty) ? l10n.authErrRequired : null;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final bool ar = ref.watch(localeProvider).languageCode == 'ar';

    final List<(String, String, IconData)> roles = <(String, String, IconData)>[
      ('patient', l10n.modePatient, Icons.person_outline),
      ('doctor', l10n.authRoleDoctor, Icons.medical_services_outlined),
      ('pharmacist', l10n.modePharmacist, Icons.local_pharmacy_outlined),
      ('paramedic', l10n.modeParamedic, Icons.emergency_outlined),
    ];

    return Scaffold(
      appBar: AppBar(title: Text(l10n.authRegisterTitle)),
      body: ShAdaptiveBody(
        maxWidth: 800,
        child: SafeArea(
          child: ListView(
            padding: const EdgeInsetsDirectional.all(20),
            children: <Widget>[
              Text(
                _step == 0
                    ? '1/2 · ${l10n.authStepCredentials}'
                    : '2/2 · ${l10n.authStepPersonal}',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 12),
              if (_problem != null)
                ShProblemCard(
                  key: const Key('register-error'),
                  error: _problem!,
                  onRetry: _submitting || _step != 1 ? null : _submit,
                )
              else if (_error != null)
                Container(
                  key: const Key('register-error'),
                  margin: const EdgeInsetsDirectional.only(bottom: 14),
                  padding: const EdgeInsetsDirectional.all(12),
                  decoration: BoxDecoration(
                    color: colors.danger.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(_error!, style: TextStyle(color: colors.danger)),
                ),
              if (_step == 0)
                Form(
                  key: _step1Key,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      Text(l10n.authAccountType),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: <Widget>[
                          for (final (String value, String label, IconData icon)
                              in roles)
                            ChoiceChip(
                              key: Key('role-$value'),
                              avatar: Icon(icon, size: 18),
                              label: Text(label),
                              selected: _role == value,
                              onSelected: (_) => setState(() => _role = value),
                            ),
                        ],
                      ),
                      const SizedBox(height: 16),
                      TextFormField(
                        key: const Key('reg-name'),
                        controller: _name,
                        decoration: InputDecoration(
                          labelText: l10n.authFullName,
                        ),
                        validator: (String? v) =>
                            (v == null || v.trim().length < 2)
                            ? l10n.authErrRequired
                            : null,
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        key: const Key('reg-email'),
                        controller: _email,
                        keyboardType: TextInputType.emailAddress,
                        textDirection: TextDirection.ltr,
                        decoration: InputDecoration(labelText: l10n.authEmail),
                        validator: (String? v) =>
                            RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')
                                .hasMatch(v?.trim() ?? '')
                            ? null
                            : l10n.authErrEmail,
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        key: const Key('reg-phone'),
                        controller: _phone,
                        keyboardType: TextInputType.phone,
                        textDirection: TextDirection.ltr,
                        decoration: InputDecoration(
                          labelText: l10n.authPhone,
                          hintText: '01001234567',
                        ),
                        validator: (String? v) =>
                            RegExp(r'^(\+?20|0)?1[0125]\d{8}$').hasMatch(
                              (v ?? '').replaceAll(RegExp(r'[\s-]'), ''),
                            )
                            ? null
                            : l10n.authErrPhone,
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        key: const Key('reg-password'),
                        controller: _password,
                        obscureText: _obscure,
                        textDirection: TextDirection.ltr,
                        decoration: InputDecoration(
                          labelText: l10n.authPassword,
                          suffixIcon: IconButton(
                            icon: Icon(
                              _obscure
                                  ? Icons.visibility_off
                                  : Icons.visibility,
                            ),
                            onPressed: () =>
                                setState(() => _obscure = !_obscure),
                          ),
                        ),
                        validator: (String? v) => (v == null || v.length < 8)
                            ? l10n.authErrPasswordShort
                            : null,
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        key: const Key('reg-confirm'),
                        controller: _confirm,
                        obscureText: _obscure,
                        textDirection: TextDirection.ltr,
                        decoration: InputDecoration(
                          labelText: l10n.authConfirmPassword,
                        ),
                        validator: (String? v) => v != _password.text
                            ? l10n.authErrPasswordMismatch
                            : null,
                      ),
                      const SizedBox(height: 20),
                      FilledButton(
                        key: const Key('reg-next'),
                        onPressed: _next,
                        child: Padding(
                          padding: const EdgeInsetsDirectional.symmetric(
                            vertical: 14,
                          ),
                          child: Text(l10n.authNext),
                        ),
                      ),
                    ],
                  ),
                )
              else
                Form(
                  key: _step2Key,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      TextFormField(
                        key: const Key('reg-nid'),
                        controller: _nationalId,
                        keyboardType: TextInputType.number,
                        textDirection: TextDirection.ltr,
                        maxLength: 14,
                        decoration: InputDecoration(
                          labelText: _isStaff
                              ? l10n.authNationalIdOptional
                              : l10n.authNationalId,
                        ),
                        validator: (String? v) {
                          final String t = v?.trim() ?? '';
                          if (_isStaff && t.isEmpty) return null;
                          return RegExp(r'^\d{14}$').hasMatch(t)
                              ? null
                              : l10n.authErrNationalId;
                        },
                      ),
                      const SizedBox(height: 4),
                      OutlinedButton.icon(
                        key: const Key('reg-dob'),
                        onPressed: _pickDob,
                        icon: const Icon(Icons.calendar_today_outlined),
                        label: Text(
                          _dob == null
                              ? l10n.authDateOfBirth
                              : '${l10n.authDateOfBirth}: ${_isoDate(_dob!)}',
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
                        onChanged: (String? v) =>
                            setState(() => _sex = v ?? 'male'),
                      ),
                      const SizedBox(height: 12),
                      if (!_isStaff)
                        DropdownButtonFormField<String>(
                          initialValue: _bloodType,
                          decoration: InputDecoration(
                            labelText: l10n.authBloodType,
                          ),
                          items: <DropdownMenuItem<String>>[
                            DropdownMenuItem<String>(
                              value: 'unknown',
                              child: Text(l10n.authBloodUnknown),
                            ),
                            for (final String b in _bloodTypes)
                              DropdownMenuItem<String>(
                                value: b,
                                child: Text(b),
                              ),
                          ],
                          onChanged: (String? v) =>
                              setState(() => _bloodType = v ?? 'unknown'),
                        )
                      else ...<Widget>[
                        TextFormField(
                          key: const Key('reg-license'),
                          controller: _license,
                          textDirection: TextDirection.ltr,
                          decoration: InputDecoration(
                            labelText: l10n.authLicenseNumber,
                          ),
                          validator: (String? v) =>
                              (v == null || v.trim().length < 3)
                              ? l10n.authErrLicense
                              : _required(v, l10n),
                        ),
                        const SizedBox(height: 12),
                        DropdownButtonFormField<String?>(
                          initialValue: _specialty,
                          decoration: InputDecoration(
                            labelText: l10n.authSpecialty,
                          ),
                          items: <DropdownMenuItem<String?>>[
                            const DropdownMenuItem<String?>(
                              value: null,
                              child: Text('—'),
                            ),
                            for (final MapEntry<String, (String, String)> e
                                in _specialties.entries)
                              DropdownMenuItem<String?>(
                                value: e.key,
                                child: Text(ar ? e.value.$1 : e.value.$2),
                              ),
                          ],
                          onChanged: (String? v) =>
                              setState(() => _specialty = v),
                        ),
                      ],
                      const SizedBox(height: 8),
                      CheckboxListTile(
                        key: const Key('reg-terms'),
                        contentPadding: EdgeInsetsDirectional.zero,
                        controlAffinity: ListTileControlAffinity.leading,
                        value: _acceptTerms,
                        onChanged: (bool? v) =>
                            setState(() => _acceptTerms = v ?? false),
                        title: Text.rich(
                          key: const Key('reg-terms-links'),
                          TextSpan(
                            children: <InlineSpan>[
                              TextSpan(text: '${l10n.legalAcceptPrefix} '),
                              TextSpan(
                                text: l10n.legalReadTerms,
                                style: TextStyle(
                                  color: colors.primary,
                                  fontWeight: FontWeight.w700,
                                ),
                                recognizer: _termsTap,
                              ),
                              TextSpan(text: ' ${l10n.legalAnd} '),
                              TextSpan(
                                text: l10n.legalReadPrivacy,
                                style: TextStyle(
                                  color: colors.primary,
                                  fontWeight: FontWeight.w700,
                                ),
                                recognizer: _privacyTap,
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      Row(
                        children: <Widget>[
                          OutlinedButton(
                            onPressed: _submitting
                                ? null
                                : () => setState(() => _step = 0),
                            child: Text(l10n.authBack),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: FilledButton(
                              key: const Key('reg-submit'),
                              onPressed: _submitting ? null : _submit,
                              child: Padding(
                                padding: const EdgeInsetsDirectional.symmetric(
                                  vertical: 14,
                                ),
                                child: _submitting
                                    ? const SizedBox.square(
                                        dimension: 18,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                        ),
                                      )
                                    : Text(l10n.authSubmitRegister),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              const SizedBox(height: 12),
              TextButton(
                onPressed: _submitting ? null : () => context.go('/login'),
                child: Text(l10n.authHaveAccount),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
