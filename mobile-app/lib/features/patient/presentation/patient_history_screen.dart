import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/security/confirm_identity.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/problem_card.dart';
import '../../../l10n/app_localizations.dart';
import '../data/patient_repository.dart';
import '../../../core/widgets/sh_motion.dart';
import '../../../core/widgets/sh_surfaces.dart';

class PatientHistoryScreen extends ConsumerStatefulWidget {
  const PatientHistoryScreen({super.key});

  @override
  ConsumerState<PatientHistoryScreen> createState() =>
      _PatientHistoryScreenState();
}

class _PatientHistoryScreenState extends ConsumerState<PatientHistoryScreen> {
  String _filter = 'all';
  List<Map<String, Object?>> _items = const <Map<String, Object?>>[];
  bool _loading = true;

  PatientRepository get _repo => PatientRepository(
        api: ref.read(apiClientProvider),
        encryptedStorage: ref.read(encryptedStorageProvider),
      );

  @override
  void initState() {
    super.initState();
    _load();
  }

  Object? _error;

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final Map<String, Object?> res =
          await _repo.getMedicalHistory(type: _filter);
      final Object? raw = res['data'];
      if (mounted) {
        setState(() {
          _items = raw is List
              ? raw
                  .whereType<Map<Object?, Object?>>()
                  .map(
                    (Map<Object?, Object?> m) => m.map(
                      (Object? k, Object? v) =>
                          MapEntry<String, Object?>(k.toString(), v),
                    ),
                  )
                  .toList()
              : const <Map<String, Object?>>[];
          _loading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = e;
        });
      }
    }
  }

  Widget _encounterCard(BuildContext context, Map<String, Object?> item, AppLocalizations l10n) {
    final ShColors colors = context.shColors;
    final bool ar = Localizations.localeOf(context).languageCode != 'en';
    final String id = item['id']?.toString() ?? '';
    final bool restricted = item['visibility']?.toString() == 'restricted';
    Map<String, Object?> m(Object? raw) => raw is Map<Object?, Object?>
        ? raw.map((Object? k, Object? v) => MapEntry<String, Object?>(k.toString(), v))
        : const <String, Object?>{};
    final DateTime? at = DateTime.tryParse(item['started_at']?.toString() ?? '')?.toLocal();
    final String when = at == null ? '' : '${at.day}/${at.month}/${at.year}';
    final List<Map<String, Object?>> diagnoses = item['diagnoses'] is List
        ? (item['diagnoses']! as List<Object?>).map(m).toList()
        : const <Map<String, Object?>>[];
    final int rxCount = item['prescription_ids'] is List ? (item['prescription_ids']! as List<Object?>).length : 0;
    final Widget card = Card(
      margin: const EdgeInsetsDirectional.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsetsDirectional.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Row(
              children: <Widget>[
                Icon(Icons.event_note_outlined, color: colors.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(m(item['doctor'])['name']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w700)),
                ),
                Text(when, style: TextStyle(color: colors.mutedForeground)),
              ],
            ),
            const SizedBox(height: 2),
            Text(m(item['facility'])['name']?.toString() ?? '', style: TextStyle(color: colors.mutedForeground, fontSize: 12.5)),
            if (restricted)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: ShStatusPill(
                  label: ar ? 'زيارة مقيّدة — مخفية' : 'Restricted visit — hidden',
                  icon: Icons.lock_outline,
                  tone: ShPillTone.warning,
                ),
              ),
            if (diagnoses.isNotEmpty) ...<Widget>[
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: <Widget>[
                  for (final Map<String, Object?> d in diagnoses)
                    Chip(
                      visualDensity: VisualDensity.compact,
                      avatar: d['is_primary'] == true ? Icon(Icons.star_rounded, size: 16, color: colors.primary) : null,
                      label: Text('${(ar ? m(d['name'])['ar'] : m(d['name'])['en']) ?? d['icd10_code']} (${d['icd10_code']})'),
                    ),
                ],
              ),
            ],
            if (rxCount > 0)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text('${l10n.historyRxCount}: $rxCount', style: TextStyle(color: colors.mutedForeground, fontSize: 12.5)),
              ),
            if (id.isNotEmpty)
              SwitchListTile(
                contentPadding: EdgeInsetsDirectional.zero,
                title: Text(l10n.patientRestrictedToggle),
                value: restricted,
                onChanged: (bool next) async {
                  try {
                    await _repo.setEncounterVisibility(id, next ? 'restricted' : 'normal');
                    await _load();
                  } catch (e) {
                    if (context.mounted) await showProblemSheet(context, e);
                  }
                },
              ),
          ],
        ),
      ),
    );
    return ShStaggerIn(
      index: 0,
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            SizedBox(
              width: 32,
              child: Column(
                children: <Widget>[
                  Container(
                    width: 16,
                    height: 16,
                    margin: const EdgeInsets.only(top: 18),
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: restricted ? colors.warning : colors.primary,
                      border: Border.all(color: colors.background, width: 3),
                      boxShadow: <BoxShadow>[
                        BoxShadow(
                          color: (restricted ? colors.warning : colors.primary).withValues(alpha: 0.5),
                          blurRadius: 8,
                        ),
                      ],
                    ),
                  ),
                  Expanded(child: Container(width: 2, color: colors.border)),
                ],
              ),
            ),
            Expanded(child: card),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final List<MapEntry<String, String>> filters = <MapEntry<String, String>>[
      MapEntry<String, String>('all', l10n.patientHistoryAll),
      MapEntry<String, String>('visits', l10n.patientHistoryVisits),
      MapEntry<String, String>('diagnoses', l10n.patientHistoryDiagnoses),
      MapEntry<String, String>('medications', l10n.patientHistoryMeds),
    ];

    return Column(
      children: <Widget>[
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsetsDirectional.all(12),
          child: Row(
            children: filters
                .map(
                  (MapEntry<String, String> f) => Padding(
                    padding: const EdgeInsetsDirectional.only(end: 8),
                    child: ChoiceChip(
                      label: Text(f.value),
                      selected: _filter == f.key,
                      onSelected: (_) {
                        setState(() => _filter = f.key);
                        _load();
                      },
                    ),
                  ),
                )
                .toList(),
          ),
        ),
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView(
                    key: const Key('history-list'),
                    padding: const EdgeInsetsDirectional.all(12),
                    children: <Widget>[
                      if (_error != null) ShProblemCard(error: _error!, onRetry: _load),
                      if (_error == null && _items.isEmpty)
                        Padding(
                          padding: const EdgeInsets.all(24),
                          child: Text(
                            l10n.historyEmpty,
                            textAlign: TextAlign.center,
                            style: TextStyle(color: context.shColors.mutedForeground),
                          ),
                        ),
                      for (final Map<String, Object?> item in _items) _encounterCard(context, item, l10n),
                    ],
                  ),
                ),
        ),
      ],
    );
  }
}
