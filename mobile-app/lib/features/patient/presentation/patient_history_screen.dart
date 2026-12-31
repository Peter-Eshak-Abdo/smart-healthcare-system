import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/security/confirm_identity.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/problem_card.dart';
import '../../../core/widgets/sh_motion.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../l10n/app_localizations.dart';
import '../data/patient_repository.dart';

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
  Object? _error;

  PatientRepository get _repo => PatientRepository(
        api: ref.read(apiClientProvider),
        encryptedStorage: ref.read(encryptedStorageProvider),
      );

  @override
  void initState() {
    super.initState();
    _load();
  }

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

  Widget _encounterCard(
    BuildContext context,
    Map<String, Object?> item,
    AppLocalizations l10n,
    int index,
  ) {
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

    final Widget card = Padding(
      padding: const EdgeInsetsDirectional.only(bottom: 12),
      child: ShGlassCard(
        padding: const EdgeInsetsDirectional.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Row(
              children: <Widget>[
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: (restricted ? colors.warning : colors.primary).withValues(alpha: 0.14),
                  ),
                  child: Icon(
                    restricted ? Icons.lock_outline : Icons.medical_information_outlined,
                    size: 20,
                    color: restricted ? colors.warning : colors.primary,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        m(item['doctor'])['name']?.toString() ?? '',
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      if ((m(item['facility'])['name']?.toString() ?? '').isNotEmpty)
                        Text(
                          m(item['facility'])['name']?.toString() ?? '',
                          style: TextStyle(color: colors.mutedForeground, fontSize: 12),
                        ),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: colors.foreground.withValues(alpha: 0.06),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    when,
                    textDirection: TextDirection.ltr,
                    style: TextStyle(
                      color: colors.mutedForeground,
                      fontSize: 11.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
            if (restricted)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                child: ShStatusPill(
                  label: ar ? 'زيارة مقيّدة — مخفية' : 'Restricted visit — hidden',
                  icon: Icons.lock_outline,
                  tone: ShPillTone.warning,
                ),
              ),
            if (diagnoses.isNotEmpty) ...<Widget>[
              const SizedBox(height: 10),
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
                padding: const EdgeInsets.only(top: 8),
                child: ShStatusPill(
                  label: '${l10n.historyRxCount}: $rxCount',
                  icon: Icons.receipt_long_outlined,
                  tone: ShPillTone.info,
                ),
              ),
            if (id.isNotEmpty) ...<Widget>[
              const SizedBox(height: 4),
              const Divider(height: 16),
              SwitchListTile(
                contentPadding: EdgeInsetsDirectional.zero,
                title: Text(l10n.patientRestrictedToggle, style: const TextStyle(fontSize: 13)),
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
          ],
        ),
      ),
    );

    return ShStaggerIn(
      index: index.clamp(0, 6),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            SizedBox(
              width: 30,
              child: Column(
                children: <Widget>[
                  Container(
                    width: 14,
                    height: 14,
                    margin: const EdgeInsets.only(top: 22),
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: restricted ? colors.warning : colors.primary,
                      border: Border.all(color: colors.background, width: 3),
                      boxShadow: <BoxShadow>[
                        BoxShadow(
                          color: (restricted ? colors.warning : colors.primary).withValues(alpha: 0.45),
                          blurRadius: 8,
                        ),
                      ],
                    ),
                  ),
                  Expanded(
                    child: Container(
                      width: 2,
                      color: colors.border.withValues(alpha: 0.8),
                    ),
                  ),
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
    final ShColors colors = context.shColors;
    final bool ar = Localizations.localeOf(context).languageCode != 'en';
    final List<MapEntry<String, String>> filters = <MapEntry<String, String>>[
      MapEntry<String, String>('all', l10n.patientHistoryAll),
      MapEntry<String, String>('visits', l10n.patientHistoryVisits),
      MapEntry<String, String>('diagnoses', l10n.patientHistoryDiagnoses),
      MapEntry<String, String>('medications', l10n.patientHistoryMeds),
    ];

    return Column(
      children: <Widget>[
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(14, 12, 14, 4),
          child: Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  ar ? 'الخط الزمني الطبي' : 'Medical Timeline',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800),
                ),
              ),
              if (!_loading && _error == null)
                ShStatusPill(
                  label: ar ? '${_items.length} سجل' : '${_items.length} items',
                  icon: Icons.timeline_rounded,
                ),
            ],
          ),
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsetsDirectional.symmetric(horizontal: 12, vertical: 8),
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
              ? ListView(
                  padding: const EdgeInsetsDirectional.fromSTEB(12, 8, 12, 100),
                  children: const <Widget>[
                    ShSkeletonCard(height: 126),
                    ShSkeletonCard(height: 126),
                    ShSkeletonCard(height: 112),
                  ],
                )
              : RefreshIndicator(
                  onRefresh: () {
                    ref.read(apiClientProvider).forgetAnswers();
                    return _load();
                  },
                  child: ListView(
                    key: const Key('history-list'),
                    padding: const EdgeInsetsDirectional.fromSTEB(12, 4, 12, 100),
                    children: <Widget>[
                      if (_error != null) ShProblemCard(error: _error!, onRetry: _load),
                      if (_error == null && _items.isEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 24),
                          child: ShEmptyState(
                            icon: Icons.history_edu_outlined,
                            title: ar ? 'لسه مفيش زيارات في الفلتر ده' : 'No records in this filter yet',
                            subtitle: l10n.historyEmpty,
                            action: OutlinedButton.icon(
                              onPressed: _load,
                              icon: const Icon(Icons.refresh_rounded, size: 18),
                              label: Text(ar ? 'تحديث' : 'Refresh'),
                            ),
                          ),
                        ),
                      for (int i = 0; i < _items.length; i++)
                        _encounterCard(context, _items[i], l10n, i),
                      if (_items.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          child: Text(
                            ar ? 'كل زياراتك محمية ومشفّرة ومحدش يفتحها من غير إذنك.' : 'All visits are encrypted and access-controlled.',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 12, color: colors.mutedForeground),
                          ),
                        ),
                    ],
                  ),
                ),
        ),
      ],
    );
  }
}
