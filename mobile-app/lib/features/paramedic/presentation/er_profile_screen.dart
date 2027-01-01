import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/widgets/holo_skeleton.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/page_tools.dart';
import '../../../core/widgets/medical_id_card_3d.dart';
import '../../../core/widgets/sh_bdi.dart';
import '../../../l10n/app_localizations.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../core/theme/app_theme.dart';

class ErProfileScreen extends ConsumerStatefulWidget {
  const ErProfileScreen({super.key, required this.sessionId});

  final String sessionId;

  @override
  ConsumerState<ErProfileScreen> createState() => _ErProfileScreenState();
}

class _ErProfileScreenState extends ConsumerState<ErProfileScreen> {
  Map<String, Object?>? _profile;
  List<Map<String, Object?>> _contacts = const <Map<String, Object?>>[];
  bool _loading = true;
  bool _extendedOnce = false;
  String? _actionError;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final Map<String, Object?> p = await ref
          .read(apiClientProvider)
          .getJson('/v1/emergency/sessions/${widget.sessionId}/profile');
      List<Map<String, Object?>> contacts = const <Map<String, Object?>>[];
      if (p['has_shared_contacts'] == true) {
        final Map<String, Object?> c = await ref
            .read(apiClientProvider)
            .getJson('/v1/emergency/sessions/${widget.sessionId}/contacts');
        final Object? raw = c['data'];
        if (raw is List) {
          contacts = raw
              .whereType<Map<Object?, Object?>>()
              .map(
                (Map<Object?, Object?> m) => m.map(
                  (Object? k, Object? v) =>
                      MapEntry<String, Object?>(k.toString(), v),
                ),
              )
              .toList();
        }
      }
      if (mounted) {
        setState(() {
          _profile = p;
          _contacts = contacts;
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _extend() async {
    if (_extendedOnce) return;
    try {
      await ref
          .read(apiClientProvider)
          .postJson(
            '/v1/emergency/sessions/${widget.sessionId}/extend',
            body: const <String, Object?>{'reason': 'Ongoing ER care'},
          );
      if (mounted) {
        setState(() {
          _extendedOnce = true;
          _actionError = null;
        });
      }
      await _load();
    } catch (_) {
      if (mounted) {
        final bool ar = Localizations.localeOf(context).languageCode == 'ar';
        setState(() {
          _extendedOnce = true;
          _actionError = ar
              ? 'مسموح بتمديد الجلسة مرة واحدة بس (+30 دقيقة).'
              : 'Emergency session can only be extended once (+30 minutes).';
        });
      }
    }
  }

  Future<void> _close() async {
    try {
      await ref
          .read(apiClientProvider)
          .postJson('/v1/emergency/sessions/${widget.sessionId}/close');
      if (mounted) context.pop();
    } catch (_) {
      if (mounted) {
        final bool ar = Localizations.localeOf(context).languageCode == 'ar';
        setState(() {
          _actionError = ar
              ? 'مقدرناش نقفل الجلسة دلوقتي — حاول تاني.'
              : 'Could not close session right now. Please try again.';
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final Object? patientRaw = _profile?['patient'];
    final String name = patientRaw is Map<Object?, Object?>
        ? (patientRaw['full_name']?.toString() ?? 'Patient')
        : 'Patient';
    final String mrnLast4 = patientRaw is Map<Object?, Object?>
        ? (patientRaw['mrn_last4']?.toString() ?? '----')
        : '----';
    final Object? btRaw = _profile?['blood_type'];
    final String bt = btRaw is Map<Object?, Object?>
        ? (btRaw['value']?.toString() ?? 'unknown')
        : 'unknown';
    final bool btVerified = btRaw is Map<Object?, Object?> && btRaw['verified'] == true;
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';

    String severity(Object? code) => switch (code) {
      'mild' => l10n.severityMild,
      'moderate' => l10n.severityModerate,
      'severe' => l10n.severitySevere,
      'anaphylaxis' => l10n.severityAnaphylaxis,
      _ => '$code',
    };
    final Object? allergiesRaw = _profile?['allergies'];
    final List<String> allergies = allergiesRaw is List
        ? allergiesRaw
              .whereType<Map<Object?, Object?>>()
              .map(
                (Map<Object?, Object?> a) =>
                    '${a['name'] ?? ''} (${severity(a['severity'])})',
              )
              .toList()
        : const <String>[];

    return Scaffold(
      appBar: AppBar(title: Text(l10n.modeParamedic), actions: const <Widget>[PageTools(guide: 'er-profile')]),
      body: ShAdaptiveBody(
        child: SafeArea(
          child: _loading
              ? const Padding(padding: EdgeInsets.all(16), child: HoloLoader(shape: HoloShape.card))
              : ListView(
                  padding: const EdgeInsetsDirectional.all(16),
                  children: <Widget>[
                    ErBanner(key: const Key('er-banner'), bloodType: bt, bloodTypeVerified: btVerified, allergies: allergies),
                    const SizedBox(height: 14),
                    if (_actionError != null) ...<Widget>[
                      Container(
                        padding: const EdgeInsetsDirectional.all(12),
                        decoration: BoxDecoration(
                          color: colors.warningSurface,
                          borderRadius: BorderRadius.circular(ShRadii.md),
                          border: Border.all(color: colors.warning),
                        ),
                        child: Text(
                          _actionError!,
                          style: ShFonts.bodyStyle(color: colors.foreground, size: 14, weight: FontWeight.w600),
                        ),
                      ),
                      const SizedBox(height: 12),
                    ],
                    MedicalIdCard3D(
                      key: const Key('er-id-card'),
                      fullName: name,
                      mrn: 'SH-••••$mrnLast4',
                      bloodType: bt,
                      allergies: allergies,
                      emergencyMode: true,
                    ),
                    const SizedBox(height: 16),
                    // One-tap call-family buttons, 64 px tall for gloved hands (or explicit empty state, EC-16).
                    if (_contacts.isEmpty)
                      Container(
                        padding: const EdgeInsetsDirectional.all(14),
                        decoration: BoxDecoration(
                          color: colors.card,
                          borderRadius: BorderRadius.circular(ShRadii.md),
                          border: Border.all(color: colors.border),
                        ),
                        child: Text(
                          ar
                              ? 'المريض مسجلش جهات طوارئ مسموح بالتواصل معاها.'
                              : 'No shared emergency contacts available for this patient.',
                          style: ShFonts.bodyStyle(color: colors.mutedForeground, size: 14),
                        ),
                      )
                    else
                      for (final Map<String, Object?> c in _contacts)
                        Padding(
                          padding: const EdgeInsetsDirectional.only(bottom: 10),
                          child: FilledButton.icon(
                            key: Key('er-call-${c['phone']}'),
                            style: FilledButton.styleFrom(
                              minimumSize: const Size.fromHeight(64),
                              backgroundColor: colors.success,
                              foregroundColor: colors.primaryForeground,
                              textStyle: ShFonts.displayStyle(size: 18, weight: FontWeight.w800),
                            ),
                            onPressed: () => launchUrl(
                              Uri(scheme: 'tel', path: c['phone']?.toString() ?? ''),
                            ),
                            icon: const Icon(Icons.call, size: 26),
                            label: Text(c['full_name']?.toString() ?? ''),
                          ),
                        ),
                    const SizedBox(height: 16),
                    Row(
                      children: <Widget>[
                        Expanded(
                          child: OutlinedButton(
                            key: const Key('er-extend'),
                            style: OutlinedButton.styleFrom(
                              minimumSize: const Size.fromHeight(64),
                            ),
                            onPressed: _extendedOnce ? null : _extend,
                            child: Text(l10n.erExtendSession),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: FilledButton(
                            key: const Key('er-close'),
                            style: FilledButton.styleFrom(
                              minimumSize: const Size.fromHeight(64),
                              backgroundColor: colors.danger,
                              foregroundColor: colors.primaryForeground,
                            ),
                            onPressed: _close,
                            child: Text(l10n.erCloseSession),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}


/// Top-of-screen tactical banner: blood type in giant type and, when the patient has recorded
/// allergies, an unmistakable anaphylaxis warning. Colour is never the only signal (icon + text).
class ErBanner extends StatelessWidget {
  const ErBanner({
    super.key,
    required this.bloodType,
    required this.bloodTypeVerified,
    required this.allergies,
  });

  final String bloodType;
  final bool bloodTypeVerified;
  final List<String> allergies;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final bool hasAllergies = allergies.isNotEmpty;
    final bool known = bloodType != 'unknown';
    return Container(
      padding: const EdgeInsetsDirectional.all(16),
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(ShRadii.lg),
        border: Border.all(color: hasAllergies ? c.danger : c.border, width: 3),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Row(
            children: <Widget>[
              Container(
                padding: const EdgeInsetsDirectional.symmetric(horizontal: 18, vertical: 8),
                decoration: BoxDecoration(
                  color: c.foreground,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: ShBdi(
                  known ? bloodType : '?',
                  style: ShFonts.numberStyle(
                    color: c.background,
                    size: 56,
                    weight: FontWeight.w800,
                  ),
                ),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      !known
                          ? (ar ? 'فصيلة الدم مش مسجلة' : 'Blood type not recorded')
                          : bloodTypeVerified
                          ? (ar ? 'فصيلة الدم (مؤكدة طبياً)' : 'Blood type (clinician verified)')
                          : (ar
                              ? 'فصيلة الدم — من كلام المريض'
                              : 'Blood type — patient-reported'),
                      style: ShFonts.bodyStyle(
                        color: c.foreground,
                        size: 17,
                        weight: FontWeight.w700,
                      ),
                    ),
                    if (!bloodTypeVerified) ...<Widget>[
                      const SizedBox(height: 6),
                      Container(
                        padding: const EdgeInsetsDirectional.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: c.warningSurface,
                          borderRadius: BorderRadius.circular(ShRadii.sm),
                          border: Border.all(color: c.warning),
                        ),
                        child: Text(
                          ar
                              ? 'اتأكد من الفصيلة قبل نقل الدم'
                              : 'Verify blood type before transfusion',
                          style: ShFonts.bodyStyle(
                            color: c.foreground,
                            size: 13,
                            weight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
          if (hasAllergies) ...<Widget>[
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsetsDirectional.all(12),
              decoration: BoxDecoration(
                color: c.danger,
                borderRadius: BorderRadius.circular(ShRadii.md),
              ),
              child: Row(
                children: <Widget>[
                  Icon(Icons.warning_amber_rounded, color: c.primaryForeground, size: 30),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      '${ar ? 'حساسية — خطر صدمة تحسسية' : 'ALLERGY — anaphylaxis risk'}: ${allergies.join('، ')}',
                      style: ShFonts.bodyStyle(
                        color: c.primaryForeground,
                        size: 17,
                        weight: FontWeight.w800,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}
