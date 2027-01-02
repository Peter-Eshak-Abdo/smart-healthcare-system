import 'dart:ui' show ImageFilter;
import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/widgets/holo_skeleton.dart';
import '../../../core/security/confirm_identity.dart';
import '../../../core/security/step_up_service.dart';
import '../../../core/services/haptic_service.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/medical_id_card_3d.dart';
import '../../../core/widgets/problem_card.dart';
import '../../../core/widgets/sh_bdi.dart';
import '../../../l10n/app_localizations.dart';
import '../data/patient_repository.dart';
import 'add_allergy_sheet.dart';
import '../../../core/pwa/install.dart';
import 'home_bento.dart';
import 'home_next.dart';
import '../../../core/widgets/sh_motion.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../core/widgets/countdown_ring.dart';
import '../../../core/theme/app_theme.dart';

typedef Json = Map<String, Object?>;

List<Json> _list(Object? raw) => raw is List
    ? raw
        .whereType<Map<Object?, Object?>>()
        .map((Map<Object?, Object?> m) => m.map((Object? k, Object? v) => MapEntry<String, Object?>(k.toString(), v)))
        .toList()
    : const <Json>[];

Json _map(Object? raw) => raw is Map<Object?, Object?>
    ? raw.map((Object? k, Object? v) => MapEntry<String, Object?>(k.toString(), v))
    : const <String, Object?>{};

String _date(Object? iso, String locale) {
  final DateTime? d = DateTime.tryParse(iso?.toString() ?? '')?.toLocal();
  if (d == null) return '';
  return '${d.day}/${d.month}/${d.year}';
}

String _time(Object? iso) {
  final DateTime? d = DateTime.tryParse(iso?.toString() ?? '')?.toLocal();
  if (d == null) return '';
  return '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';
}

/// Patient dashboard: medical ID, key medical info, share-with-doctor, prescriptions (details,
/// pickup code, AI guide), doctors with access and "who opened my record" — all from the API.
class PatientHomeScreen extends ConsumerStatefulWidget {
  const PatientHomeScreen({super.key});

  @override
  ConsumerState<PatientHomeScreen> createState() => _PatientHomeScreenState();
}

class _PatientHomeScreenState extends ConsumerState<PatientHomeScreen> {
  Json? _me;
  Json? _critical;
  Json? _card;
  List<Json> _grants = const <Json>[];
  List<Json> _prescriptions = const <Json>[];
  List<Json> _accessLog = const <Json>[];
  bool _loading = true;
  Object? _loadError;

  String? _shareCode;
  DateTime? _shareExpires;
  bool _sharing = false;
  Timer? _ticker;

  PatientRepository get _repo => PatientRepository(
        api: ref.read(apiClientProvider),
        encryptedStorage: ref.read(encryptedStorageProvider),
      );

  bool get _ar => ref.read(localeProvider).languageCode != 'en';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _ticker?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _loadError = null;
    });
    try {
      final List<Json> r = await Future.wait(<Future<Json>>[
        _repo.getMe(),
        _repo.getCriticalInfo(),
        _repo.listGrants(),
        _repo.listPrescriptions(),
        _repo.listAccessLog(),
      ]);
      Json card = const <String, Object?>{};
      try {
        card = await _repo.syncEmergencyCard();
      } catch (_) {
        // The card is cached offline; a failed refresh must not hide the dashboard.
      }
      if (!mounted) return;
      setState(() {
        _me = r[0];
        _critical = r[1];
        _grants = _list(r[2]['data']);
        _prescriptions = _list(r[3]['data']);
        _accessLog = _list(r[4]['data']);
        _card = card;
        _loading = false;
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _loading = false;
          _loadError = e;
        });
      }
    }
  }

  Future<void> _guard(Future<void> Function() action) async {
    try {
      await action();
    } on StepUpCancelled {
      // user closed the confirmation dialog — nothing to report
    } catch (e) {
      if (mounted) await showProblemSheet(context, e, onRetry: () => _guard(action));
    }
  }

  Future<void> _addAllergy() async {
    final bool? saved = await showShSheet<bool>(context, builder: (BuildContext _) => const AddAllergySheet());
    if (saved ?? false) await _load();
  }

  /// Withdrawing has to be as easy as agreeing, so one button takes back both AI consents.
  Future<void> _stopAi(AppLocalizations l10n) => _guard(() async {
        for (final String type in const <String>['ai_assistant', 'ai_vision']) {
          await _repo.grantConsent(type, granted: false);
        }
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l10n.aiDataStopped)));
      });

  Future<void> _generateShareCode() => _guard(() async {
        setState(() => _sharing = true);
        try {
          await HapticService.medium();
          if (!mounted) return;
          final String stepUp = await obtainStepUp(context, ref);
          final Json res = await _repo.generateShareCode(stepUpToken: stepUp);
          if (!mounted) return;
          _ticker?.cancel();
          _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
            if (!mounted) return;
            if (_shareExpires != null && DateTime.now().isAfter(_shareExpires!)) {
              _ticker?.cancel();
              setState(() => _shareCode = null);
            } else {
              setState(() {});
            }
          });
          setState(() {
            _shareCode = res['code']?.toString();
            _shareExpires = DateTime.tryParse(res['expires_at']?.toString() ?? '')?.toLocal();
          });
        } finally {
          if (mounted) setState(() => _sharing = false);
        }
      });

  Future<void> _showPickupQr(Json rx) => _guard(() async {
        await HapticService.light();
        if (!mounted) return;
        final String stepUp = await obtainStepUp(context, ref);
        final Json token = await _repo.generatePickupToken(rx['id']?.toString() ?? '', stepUpToken: stepUp);
        if (!mounted) return;
        final AppLocalizations l10n = AppLocalizations.of(context);
        await showShSheet<void>(
          context,
          scrollControlled: false,
          builder: (BuildContext ctx) => SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
              child: Column(
                key: const Key('pickup-qr-sheet'),
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text(l10n.rxPickupTitle, style: Theme.of(ctx).textTheme.titleLarge),
                  const SizedBox(height: 4),
                  ShBdi(rx['rx_number']?.toString() ?? '', style: Theme.of(ctx).textTheme.titleMedium),
                  const SizedBox(height: 16),
                  _PickupQr(
                    payload: token['qr_payload']?.toString() ?? '',
                    expiresAt: DateTime.tryParse(token['expires_at']?.toString() ?? ''),
                  ),
                  const SizedBox(height: 12),
                  Text(l10n.rxPickupHint, textAlign: TextAlign.center),
                ],
              ),
            ),
          ),
        );
      });

  Future<void> _explainRx(Json rx) => _guard(() async {
        await HapticService.light();
        final Json explained = await _repo.explainPrescription(rx['id']?.toString() ?? '', locale: _ar ? 'ar' : 'en');
        if (!mounted) return;
        final List<Json> items = _list(explained['items']);
        await showModalBottomSheet<void>(
          context: context,
          isScrollControlled: true,
          showDragHandle: true,
          builder: (BuildContext ctx) => SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    ShBdi(rx['rx_number']?.toString() ?? '', style: Theme.of(ctx).textTheme.titleLarge),
                    const SizedBox(height: 8),
                    Text(explained['overall_summary']?.toString() ?? ''),
                    const SizedBox(height: 12),
                    for (final Json it in items)
                      Card(
                        margin: const EdgeInsets.only(bottom: 8),
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(it['drug_name']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w700)),
                              const SizedBox(height: 4),
                              Text(it['purpose']?.toString() ?? ''),
                              const SizedBox(height: 4),
                              Text(it['timing_and_food']?.toString() ?? ''),
                              const SizedBox(height: 4),
                              Text(it['simple_schedule']?.toString() ?? '', style: TextStyle(color: ctx.shColors.primary)),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        );
      });

  Future<void> _showRxDetails(Json summary) => _guard(() async {
        final Json rx = await _repo.getPrescription(summary['id']?.toString() ?? '');
        if (!mounted) return;
        final AppLocalizations l10n = AppLocalizations.of(context);
        final ShColors colors = context.shColors;
        final List<Json> items = _list(rx['items']);
        final List<Json> dispensations = _list(rx['dispensations']);
        final Json prescriber = _map(rx['prescriber']);
        await showModalBottomSheet<void>(
          context: context,
          isScrollControlled: true,
          showDragHandle: true,
          builder: (BuildContext ctx) => DraggableScrollableSheet(
            expand: false,
            initialChildSize: 0.75,
            maxChildSize: 0.95,
            builder: (BuildContext ctx, ScrollController scroll) => ListView(
              key: const Key('rx-details-sheet'),
              controller: scroll,
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
              children: <Widget>[
                Row(
                  children: <Widget>[
                    Expanded(child: ShBdi(rx['rx_number']?.toString() ?? '', style: Theme.of(ctx).textTheme.titleLarge)),
                    _RxStatusChip(status: rx['status']?.toString() ?? ''),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  '${l10n.rxBy} ${prescriber['name'] ?? ''} · ${prescriber['facility'] ?? ''} · ${_date(rx['issued_at'], 'ar')}',
                  style: TextStyle(color: colors.mutedForeground),
                ),
                const SizedBox(height: 14),
                for (final Json it in items) _RxItemTile(item: it, ar: _ar),
                if (dispensations.isNotEmpty) ...<Widget>[
                  const SizedBox(height: 10),
                  for (final Json d in dispensations)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(Icons.local_pharmacy_outlined, color: colors.success),
                      title: Text('${l10n.rxDispensedAt} ${_map(d['pharmacy'])['name'] ?? ''}'),
                      subtitle: Text('${_date(d['dispensed_at'], 'ar')} · ${_time(d['dispensed_at'])}'),
                    ),
                ],
              ],
            ),
          ),
        );
      });

  Future<void> _revoke(Json grant) => _guard(() async {
        final AppLocalizations l10n = AppLocalizations.of(context);
        final bool? ok = await showDialog<bool>(
          context: context,
          builder: (BuildContext ctx) => AlertDialog(
            title: Text(l10n.revokeConfirmTitle),
            content: Text(l10n.revokeConfirmBody),
            actions: <Widget>[
              TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(l10n.commonCancel)),
              FilledButton(
                style: FilledButton.styleFrom(backgroundColor: context.shColors.danger),
                onPressed: () => Navigator.of(ctx).pop(true),
                child: Text(l10n.revokeConfirmYes),
              ),
            ],
          ),
        );
        if (ok != true) return;
        await _repo.revokeGrant(grant['id']?.toString() ?? '');
        await _load();
      });

  String _severity(String s, AppLocalizations l10n) => switch (s) {
        'mild' => l10n.severityMild,
        'moderate' => l10n.severityModerate,
        'severe' => l10n.severitySevere,
        'anaphylaxis' => l10n.severityAnaphylaxis,
        _ => s,
      };

  String _allergyName(Json a) {
    final Json allergen = _map(a['allergen']);
    final Json name = _map(allergen['name']);
    return (_ar ? name['ar'] : name['en'])?.toString() ?? a['free_text']?.toString() ?? '';
  }

  String _logLabel(String action, AppLocalizations l10n) => switch (action) {
        'PATIENT_RECORD_READ' => l10n.logRecordRead,
        'SHARE_CODE_REDEEMED' => l10n.logShareRedeemed,
        'SHARE_CODE_CREATED' => l10n.logShareCreated,
        'EMERGENCY_SESSION_OPENED' => l10n.logEmergencyOpened,
        'EMERGENCY_PROFILE_READ' => l10n.logEmergencyRead,
        'EMERGENCY_CONTACTS_READ' => l10n.logEmergencyContacts,
        'EMERGENCY_SESSION_EXTENDED' => l10n.logEmergencyLonger,
        'EMERGENCY_SESSION_CLOSED' => l10n.logEmergencyClosed,
        'RX_ISSUED' => l10n.logRxIssued,
        'RX_DISPENSED' => l10n.logRxDispensed,
        'RX_VERIFIED' => l10n.logRxVerified,
        'RX_CANCELLED' => l10n.logRxCancelled,
        'CONSENT_UPDATED' => l10n.logConsent,
        'VITALS_VIEWED' => l10n.logVitals,
        'LAB_REPORT_VIEWED' => l10n.logLabOpened,
        _ => l10n.logOther,
      };

  /// Where this person works, when it was, and why an emergency crew opened the file.
  String _logDetails(Json e, AppLocalizations l10n) => <String>[
        if (e['facility'] != null) '${e['facility']}',
        '${_date(e['occurred_at'], 'ar')} · ${_time(e['occurred_at'])}',
        if (e['reason'] != null)
          '${l10n.logWhy}: ${switch (e['reason']) {
            'unconscious' => l10n.whyUnconscious,
            'unable_to_communicate' => l10n.whyCannotSpeak,
            'altered_mental_status' => l10n.whyConfused,
            'language_barrier' => l10n.whyLanguage,
            _ => l10n.whyOther,
          }}',
      ].join('\n');

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final TextTheme text = Theme.of(context).textTheme;

    final String fullName = _me?['full_name']?.toString() ?? '';
    final String mrn = _map(_me?['patient'])['mrn']?.toString() ?? '';
    final String bloodType = _map(_critical?['blood_type'])['value']?.toString() ?? 'unknown';
    final List<Json> allergies = _list(_critical?['allergies']);
    final List<Json> chronic = _list(_critical?['chronic_conditions']);
    final List<Json> meds = _list(_critical?['current_medications']);

    return RefreshIndicator(
      onRefresh: () {
        ref.read(apiClientProvider).forgetAnswers();
        return _load();
      },
      child: ListView(
        key: const Key('patient-home'),
        padding: const EdgeInsets.all(16),
        children: <Widget>[
          const InstallCard(later: true),
          if (_loadError != null) ShProblemCard(error: _loadError!, onRetry: _load),
          // The tiles below need the record; the emergency card is saved on the phone and must always be one tap away.
          if (_loadError != null && _me == null)
            FilledButton.icon(
              key: const Key('home-card'),
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56), backgroundColor: context.shColors.danger, foregroundColor: const Color(0xFFFFFFFF)),
              onPressed: () => context.push('/card'),
              icon: const Icon(Icons.medical_information_outlined),
              label: Text(l10n.authOfflineCardBtn),
            ),
          if (_loading && _me == null)
            ...const <Widget>[HoloLoader(shape: HoloShape.card), SizedBox(height: 16), HoloLoader(shape: HoloShape.rx, rows: 2)],
          if (_me != null) ...<Widget>[
            MedicalIdCard3D(
              fullName: fullName,
              mrn: mrn,
              bloodType: bloodType,
              allergies: allergies.map(_allergyName).where((String s) => s.isNotEmpty).toList(),
              qrPayload: _card?['qr_payload']?.toString(),
            ),
            const SizedBox(height: 16),
            const ShStaggerIn(index: 1, child: HomeNext()),
            HomeBento(
              firstName: fullName.trim().split(' ').first,
              medCount: meds.length,
              rxCount: _prescriptions.length,
              viewerCount: _accessLog.length,
              onDoses: () => context.push('/p/medicines'),
              onAppointments: () => context.push('/p/appointments'),
              onRx: () => showShSheet<void>(
                context,
                builder: (BuildContext ctx) => _ListSheet(
                  title: l10n.patientRxTitle,
                  empty: l10n.patientNoRx,
                  lines: _prescriptions
                      .map((Json rx) => '${rx['rx_number'] ?? ''}')
                      .toList(),
                ),
              ),
              onAssistant: () => context.go('/p/assistant'),
              onVision: () => context.push('/p/vision'),
              onViewers: () => showShSheet<void>(
                context,
                builder: (BuildContext ctx) => _ListSheet(
                  title: l10n.patientAccessLogTitle,
                  empty: l10n.patientNoAccessLog,
                  lines: _accessLog
                      .take(12)
                      .map(
                        (Json e) =>
                            '${e['actor_name'] ?? ''} · ${_logLabel(e['action']?.toString() ?? '', l10n)}\n${_logDetails(e, l10n)}',
                      )
                      .toList(),
                ),
              ),
            ),

            // ---- key medical info
            _Section(
              key: const Key('critical-info'),
              icon: Icons.health_and_safety_outlined,
              title: l10n.patientCriticalTitle,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  _Label(l10n.patientAllergies),
                  if (allergies.isEmpty) _Muted(l10n.patientNoAllergies),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: <Widget>[
                      for (final Json a in allergies)
                        Chip(
                          avatar: Icon(Icons.warning_amber_rounded, size: 16, color: colors.danger),
                          label: Text('${_allergyName(a)} · ${_severity(a['severity']?.toString() ?? '', l10n)}'),
                          backgroundColor: colors.danger.withValues(alpha: 0.08),
                          side: BorderSide(color: colors.danger.withValues(alpha: 0.25)),
                          visualDensity: VisualDensity.compact,
                        ),
                    ],
                  ),
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: TextButton.icon(
                      key: const Key('allergy-add'),
                      onPressed: _addAllergy,
                      icon: const Icon(Icons.add),
                      label: Text(l10n.allergyAdd),
                    ),
                  ),
                  const SizedBox(height: 12),
                  _Label(l10n.patientChronic),
                  if (chronic.isEmpty) _Muted(l10n.patientNoChronic),
                  for (final Json c in chronic)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: Row(
                        children: <Widget>[
                          Icon(Icons.monitor_heart_outlined, size: 18, color: colors.primary),
                          const SizedBox(width: 8),
                          Expanded(child: Text((_ar ? _map(c['name'])['ar'] : _map(c['name'])['en'])?.toString() ?? '')),
                          ShBdi(c['icd10_code']?.toString() ?? '', style: TextStyle(color: colors.mutedForeground, fontSize: 12)),
                        ],
                      ),
                    ),
                  const SizedBox(height: 12),
                  _Label(l10n.patientMeds),
                  if (meds.isEmpty) _Muted(l10n.patientNoMeds),
                  for (final Json m in meds)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Icon(Icons.medication_outlined, size: 18, color: colors.success),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                ShBdi(_map(m['drug'])['display']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w600)),
                                Text(
                                  '${doseLabel(m['dose_text'], _ar)}'
                                  '${m['until'] != null ? ' · ${l10n.patientUntil} ${_date(m['until'], 'ar')}' : ''}',
                                  style: TextStyle(color: colors.mutedForeground, fontSize: 12.5),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),

            // ---- share with a doctor
            _Section(
              key: const Key('share-card'),
              icon: Icons.qr_code_2_rounded,
              title: l10n.patientShareTitle,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  Text(l10n.patientShareBody, style: TextStyle(color: colors.mutedForeground)),
                  const SizedBox(height: 12),
                  if (_shareCode == null)
                    FilledButton.icon(
                      key: const Key('generate-share-code'),
                      onPressed: _sharing ? null : _generateShareCode,
                      icon: _sharing
                          ? const Beat()
                          : const Icon(Icons.qr_code_2),
                      label: Text(l10n.patientGenerateCode),
                    )
                  else
                    Container(
                      key: const Key('share-code-box'),
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: colors.primary.withValues(alpha: 0.08),
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Column(
                        children: <Widget>[
                          Text(l10n.patientShareCodeLabel, style: TextStyle(color: colors.mutedForeground)),
                          const SizedBox(height: 6),
                          SelectableText(
                            _shareCode!,
                            key: const Key('share-code'),
                            textDirection: TextDirection.ltr,
                            style: TextStyle(fontSize: 34, fontWeight: FontWeight.w900, letterSpacing: 8, color: colors.primary),
                          ),
                          if (_shareExpires != null)
                            Text(
                              '${l10n.patientShareValidUntil} ${_time(_shareExpires!.toIso8601String())} '
                              '(${_shareExpires!.difference(DateTime.now()).inMinutes}:${(_shareExpires!.difference(DateTime.now()).inSeconds % 60).toString().padLeft(2, '0')})',
                              style: TextStyle(color: colors.mutedForeground, fontSize: 12.5),
                            ),
                          TextButton.icon(
                            onPressed: () => Clipboard.setData(ClipboardData(text: _shareCode!)),
                            icon: const Icon(Icons.copy_rounded, size: 18),
                            label: Text(l10n.errCopy),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),

            // ---- prescriptions
            _Section(
              key: const Key('rx-section'),
              icon: Icons.receipt_long_outlined,
              title: l10n.patientRxTitle,
              child: Column(
                children: <Widget>[
                  if (_prescriptions.isEmpty)
                    ShEmptyState(
                      icon: Icons.receipt_long_outlined,
                      title: _ar ? 'مفيش روشتات حالياً' : 'No prescriptions yet',
                      subtitle: l10n.patientNoRx,
                      compact: true,
                    ),
                  for (final Json rx in _prescriptions)
                    _RxCard(
                      rx: rx,
                      onDetails: () => _showRxDetails(rx),
                      onPickup: () => _showPickupQr(rx),
                      onExplain: () => _explainRx(rx),
                    ),
                ],
              ),
            ),

            // ---- doctors with access
            _Section(
              key: const Key('doctors-section'),
              icon: Icons.medical_services_outlined,
              title: l10n.patientDoctorsTitle,
              child: Column(
                children: <Widget>[
                  if (_grants.isEmpty)
                    ShEmptyState(
                      icon: Icons.medical_services_outlined,
                      title: _ar ? 'مفيش دكاترة بصلاحية حالياً' : 'No active doctor grants',
                      subtitle: l10n.patientNoDoctors,
                      compact: true,
                    ),
                  for (final Json g in _grants)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: CircleAvatar(
                        backgroundColor: colors.primary.withValues(alpha: 0.12),
                        child: Icon(Icons.person_outline, color: colors.primary),
                      ),
                      title: Text(_map(g['practitioner'])['name']?.toString() ?? ''),
                      subtitle: Text(
                        '${g['scope'] == 'read_only' ? l10n.grantScopeRead : l10n.grantScopeReadWrite} · '
                        '${l10n.grantUntil} ${_date(g['expires_at'], 'ar')}',
                      ),
                      trailing: TextButton(
                        onPressed: () => _revoke(g),
                        child: Text(l10n.patientRevokeGrant, style: TextStyle(color: colors.danger)),
                      ),
                    ),
                ],
              ),
            ),

            // ---- who opened my record
            _Section(
              key: const Key('access-log-section'),
              icon: Icons.history_rounded,
              title: l10n.patientAccessLogTitle,
              child: Column(
                children: <Widget>[
                  if (_accessLog.isEmpty)
                    ShEmptyState(
                      icon: Icons.verified_user_outlined,
                      title: _ar ? 'ملفك في أمان' : 'Your record is untouched',
                      subtitle: l10n.patientNoAccessLog,
                      compact: true,
                    ),
                  for (final Json e in _accessLog.take(8))
                    ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(
                        (e['action']?.toString() ?? '').startsWith('EMERGENCY')
                            ? Icons.emergency_outlined
                            : Icons.visibility_outlined,
                        color: (e['action']?.toString() ?? '').startsWith('EMERGENCY') ? colors.danger : colors.mutedForeground,
                      ),
                      title: Text('${e['actor_name'] ?? ''} — ${_logLabel(e['action']?.toString() ?? '', l10n)}'),
                      subtitle: Text(_logDetails(e, l10n)),
                    ),
                ],
              ),
            ),

            Card(
              child: ListTile(
                leading: Icon(Icons.face_retouching_natural, color: colors.primary),
                title: Text(l10n.patientFaceBanner),
                trailing: TextButton(
                  onPressed: () => context.push('/p/face-enroll'),
                  child: Text(l10n.patientFaceEnrolCta),
                ),
              ),
            ),
            Card(
              child: Padding(
                padding: const EdgeInsetsDirectional.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(l10n.aiDataTitle, style: text.titleMedium),
                    const SizedBox(height: 6),
                    Text(l10n.aiDataHint, style: text.bodyMedium),
                    const SizedBox(height: 10),
                    OutlinedButton(
                      key: const Key('ai-data-stop'),
                      onPressed: () => _stopAi(l10n),
                      child: Text(l10n.aiDataStop),
                    ),
                  ],
                ),
              ),
            ),
            SizedBox(height: text.bodySmall?.fontSize ?? 12),
          ],
        ],
      ),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({super.key, required this.icon, required this.title, required this.child});

  final IconData icon;
  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: colors.card,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: colors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Icon(icon, color: colors.primary),
              const SizedBox(width: 8),
              Expanded(
                child: Text(title, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
              ),
            ],
          ),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Text(text, style: const TextStyle(fontWeight: FontWeight.w700)),
      );
}

class _Muted extends StatelessWidget {
  const _Muted(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Text(text, style: TextStyle(color: context.shColors.mutedForeground)),
      );
}

class _RxStatusChip extends StatelessWidget {
  const _RxStatusChip({required this.status});
  final String status;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final (String label, Color color) = switch (status) {
      'pending' => (l10n.rxStatusPending, colors.primary),
      'partially_dispensed' => (l10n.rxStatusPartial, colors.warning),
      'dispensed' => (l10n.rxStatusDispensed, colors.success),
      'cancelled' => (l10n.rxStatusCancelled, colors.danger),
      'expired' => (l10n.rxStatusExpired, colors.mutedForeground),
      _ => (status, colors.mutedForeground),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(999)),
      child: Text(label, style: TextStyle(color: color, fontWeight: FontWeight.w700, fontSize: 12)),
    );
  }
}

class _RxCard extends StatelessWidget {
  const _RxCard({required this.rx, required this.onDetails, required this.onPickup, required this.onExplain});

  final Json rx;
  final VoidCallback onDetails;
  final VoidCallback onPickup;
  final VoidCallback onExplain;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final String status = rx['status']?.toString() ?? '';
    final bool collectable = status == 'pending' || status == 'partially_dispensed';
    final int left = (rx['remaining_item_count'] as num?)?.toInt() ?? 0;
    return Container(
      key: Key('rx-${rx['rx_number']}'),
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: colors.background,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(child: ShBdi(rx['rx_number']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w800))),
              _RxStatusChip(status: status),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            '${l10n.rxBy} ${_map(rx['doctor'])['name'] ?? ''} · ${_date(rx['issued_at'], 'ar')}'
            '${collectable && left > 0 ? ' · $left ${l10n.rxItemsLeft}' : ''}',
            style: TextStyle(color: colors.mutedForeground, fontSize: 12.5),
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            children: <Widget>[
              TextButton.icon(onPressed: onDetails, icon: const Icon(Icons.list_alt_rounded, size: 18), label: Text(l10n.rxDetails)),
              if (collectable)
                TextButton.icon(
                  key: Key('pickup-${rx['rx_number']}'),
                  onPressed: onPickup,
                  icon: const Icon(Icons.qr_code_rounded, size: 18),
                  label: Text(l10n.patientShowQr),
                ),
              if (collectable)
                TextButton.icon(
                  key: Key('order-${rx['rx_number']}'),
                  onPressed: () => context.push('/p/pharmacies'),
                  icon: const Icon(Icons.delivery_dining_outlined, size: 18),
                  label: Text(l10n.mineOrder),
                ),
              if (status != 'cancelled')
                TextButton.icon(onPressed: onExplain, icon: const Icon(Icons.auto_awesome_outlined, size: 18), label: Text(l10n.rxExplain)),
            ],
          ),
        ],
      ),
    );
  }
}

class _RxItemTile extends StatelessWidget {
  const _RxItemTile({required this.item, required this.ar});
  final Json item;
  final bool ar;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final Json drug = _map(item['drug']);
    final num prescribed = (item['quantity_prescribed'] as num?) ?? 0;
    final num dispensed = (item['quantity_dispensed'] as num?) ?? 0;
    final num remaining = (item['quantity_remaining'] as num?) ?? 0;
    final String status = item['status']?.toString() ?? '';
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: colors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Icon(Icons.medication_rounded, color: colors.primary, size: 20),
              const SizedBox(width: 6),
              Expanded(
                child: ShBdi(
                  '${drug['brand_name'] ?? ''} — ${drug['generic_name'] ?? ''}',
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
              ),
              _RxStatusChip(status: status == 'active' ? 'pending' : status),
            ],
          ),
          const SizedBox(height: 4),
          Text('${item['dose'] ?? ''} · ${frequencyLabel(item['frequency']?.toString() ?? '', ar)} · ${item['duration_days']} ${ar ? 'يوم' : 'days'}'),
          if ((item['instructions']?.toString() ?? '').isNotEmpty)
            Text(item['instructions'].toString(), style: TextStyle(color: colors.primary)),
          const SizedBox(height: 6),
          ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: LinearProgressIndicator(
              value: prescribed == 0 ? 0 : (dispensed / prescribed).toDouble(),
              minHeight: 6,
              backgroundColor: colors.border,
              color: colors.success,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            '${l10n.rxDispensedQty}: $dispensed / $prescribed ${item['quantity_unit'] ?? ''} · ${l10n.rxRemainingQty}: $remaining',
            style: TextStyle(color: colors.mutedForeground, fontSize: 12.5),
          ),
        ],
      ),
    );
  }
}


/// Simple spring sheet listing a few lines (prescription numbers, who viewed the file).
class _ListSheet extends StatelessWidget {
  const _ListSheet({required this.title, required this.empty, required this.lines});

  final String title;
  final String empty;
  final List<String> lines;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsetsDirectional.fromSTEB(20, 0, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text(title, style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 12),
            if (lines.isEmpty) Text(empty),
            for (final String l in lines)
              Padding(
                padding: const EdgeInsetsDirectional.only(bottom: 8),
                child: ShBdi(l),
              ),
          ],
        ),
      ),
    );
  }
}


/// Pickup QR with a 10-minute countdown ring. When the ring runs out the QR is blurred and replaced by
/// an "expired" notice, so a stale screenshot is visibly useless. (The backend enforces the same expiry.)
class _PickupQr extends StatefulWidget {
  const _PickupQr({required this.payload, this.expiresAt});

  final String payload;
  final DateTime? expiresAt;

  @override
  State<_PickupQr> createState() => _PickupQrState();
}

class _PickupQrState extends State<_PickupQr> {
  bool _expired = false;

  @override
  Widget build(BuildContext context) {
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final ShColors c = context.shColors;
    const Duration total = Duration(minutes: 10);
    final Duration? left = widget.expiresAt?.difference(DateTime.now());
    final Duration remaining = left == null || left.isNegative
        ? (left == null ? total : Duration.zero)
        : (left > total ? total : left);

    return Row(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: <Widget>[
        Stack(
          alignment: Alignment.center,
          children: <Widget>[
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)),
              child: ImageFiltered(
                enabled: _expired,
                imageFilter: ImageFilter.blur(sigmaX: 9, sigmaY: 9),
                child: QrImageView(data: widget.payload, size: 190, backgroundColor: Colors.white),
              ),
            ),
            if (_expired)
              Container(
                width: 214,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: c.dangerSurface.withValues(alpha: 0.92),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  ar ? 'الكود انتهى — اطلب كود جديد' : 'Code expired — request a new one',
                  textAlign: TextAlign.center,
                  style: ShFonts.bodyStyle(color: c.danger, weight: FontWeight.w800),
                ),
              ),
          ],
        ),
        const SizedBox(width: 16),
        CountdownRing(
          total: total,
          remaining: remaining,
          size: 84,
          label: ar ? 'متبقي' : 'left',
          onExpired: () => setState(() => _expired = true),
        ),
      ],
    );
  }
}
