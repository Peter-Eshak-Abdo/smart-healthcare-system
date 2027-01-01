import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/services/haptic_service.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/page_tools.dart';
import '../../../core/widgets/sh_bdi.dart';
import '../../../l10n/app_localizations.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/countdown_ring.dart';
import '../../../core/widgets/rx_authenticity_seal.dart';
import '../../../core/widgets/sh_motion.dart';
import '../../../core/network/uuid.dart';

class RxDispenseScreen extends ConsumerStatefulWidget {
  const RxDispenseScreen({
    super.key,
    required this.prescriptionId,
    required this.verificationId,
  });

  final String prescriptionId;
  final String verificationId;

  @override
  ConsumerState<RxDispenseScreen> createState() => _RxDispenseScreenState();
}

class _RxDispenseScreenState extends ConsumerState<RxDispenseScreen> {
  Map<String, Object?>? _detail;
  final Map<String, double> _quantities = <String, double>{};
  bool _counselling = false;
  bool _offline = false;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _checkConnectivity();
    _load();
  }

  Future<void> _checkConnectivity() async {
    final List<ConnectivityResult> results = await Connectivity()
        .checkConnectivity();
    if (mounted) {
      setState(() => _offline = results.contains(ConnectivityResult.none));
    }
  }

  Future<void> _load() async {
    final Map<String, Object?> res = await ref
        .read(apiClientProvider)
        .getJson(
          '/v1/pharmacy/prescriptions/${widget.prescriptionId}',
          query: <String, Object?>{'verification_id': widget.verificationId},
        );
    final Object? rx = res['prescription'];
    if (rx is Map<Object?, Object?>) {
      final Object? itemsRaw = rx['items'];
      if (itemsRaw is List) {
        for (final Object? item in itemsRaw) {
          if (item is Map<Object?, Object?>) {
            final String id = item['id']?.toString() ?? '';
            final num rem = (item['quantity_remaining'] as num?) ?? 0;
            _quantities[id] = rem.toDouble();
          }
        }
      }
    }
    if (mounted) setState(() => _detail = res);
  }

  Future<void> _dispense() async {
    if (_offline || _submitting || _detail == null) return;
    setState(() => _submitting = true);
    try {
      final Map<String, Object?>? rx =
          _detail!['prescription'] as Map<String, Object?>?;
      final int version = (rx?['version'] as int?) ?? 1;
      final List<Map<String, Object?>> items = _quantities.entries
          .where((MapEntry<String, double> e) => e.value > 0)
          .map(
            (MapEntry<String, double> e) => <String, Object?>{
              'prescription_item_id': e.key,
              'quantity': e.value,
            },
          )
          .toList();

      await ref
          .read(apiClientProvider)
          .postJson(
            '/v1/pharmacy/prescriptions/${widget.prescriptionId}/dispensations',
            idempotencyKey: uuidV4(),
            body: <String, Object?>{
              'verification_id': widget.verificationId,
              'expected_version': version,
              'items': items,
              'counselling_given': _counselling,
            },
          );
      await HapticService.medium();
      if (mounted) context.pop();
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final Object? rxRaw = _detail?['prescription'];
    final List<Object?> items =
        rxRaw is Map<Object?, Object?> && rxRaw['items'] is List
        ? rxRaw['items'] as List<Object?>
        : const <Object?>[];

    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final RxSealState seal = _detail == null
        ? RxSealState.verifying
        : _offline
        ? RxSealState.offline
        : RxSealState.authentic;

    return Scaffold(
      appBar: AppBar(title: Text(l10n.rxDispenseBtn), actions: const <Widget>[PageTools(guide: 'rx-dispense')]),
      body: ShAdaptiveBody(
        child: SafeArea(
          child: ListView(
            padding: const EdgeInsetsDirectional.all(16),
            children: <Widget>[
              // Counter header: authenticity seal + the 15-minute dispensing context ring.
              ShGlassCard(
                radius: ShRadii.xl,
                holographic: true,
                child: Row(
                  children: <Widget>[
                    RxAuthenticitySeal(key: const Key('rx-seal'), state: seal, size: 112),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            seal == RxSealState.offline
                                ? (ar ? 'أوفلاين — نسخة محفوظة' : 'Offline — saved copy')
                                : (ar ? 'روشتة أصلية وموثّقة رقمياً' : 'Genuine, digitally signed'),
                            style: Theme.of(context).textTheme.titleMedium,
                          ),
                          const SizedBox(height: 4),
                          Text(
                            ar
                                ? 'الصرف متاح لمدة 15 دقيقة من التحقق.'
                                : 'Dispensing stays open for 15 minutes after verification.',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ],
                      ),
                    ),
                    CountdownRing(
                      key: const Key('rx-time-left'),
                      total: const Duration(minutes: 15),
                      size: 84,
                      label: ar ? 'متبقي' : 'left',
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              if (_offline)
                Container(
                  margin: const EdgeInsetsDirectional.only(bottom: 12),
                  padding: const EdgeInsetsDirectional.all(14),
                  decoration: BoxDecoration(
                    color: colors.warningSurface,
                    borderRadius: BorderRadius.circular(ShRadii.md),
                  ),
                  child: Row(
                    children: <Widget>[
                      Icon(Icons.cloud_off_outlined, color: colors.warning),
                      const SizedBox(width: 10),
                      Expanded(child: Text(l10n.rxOfflineWarn)),
                    ],
                  ),
                ),
              for (final (int i, Object? item) in items.indexed)
                if (item is Map<Object?, Object?>)
                  ShStaggerIn(
                    index: i,
                    child: _MedicationCard(
                      key: Key('rx-item-$i'),
                      name:
                          (item['drug'] as Map<Object?, Object?>?)?['brand_name']
                              ?.toString() ??
                          '',
                      remaining: ((item['quantity_remaining'] as num?) ?? 1)
                          .toDouble(),
                      value: _quantities[item['id']?.toString() ?? ''] ?? 0,
                      onChanged: (double v) => setState(() {
                        _quantities[item['id']?.toString() ?? ''] = v;
                      }),
                    ),
                  ),
              Container(
                margin: const EdgeInsetsDirectional.only(top: 4, bottom: 12),
                decoration: BoxDecoration(
                  color: colors.raised,
                  borderRadius: BorderRadius.circular(ShRadii.md),
                ),
                child: SwitchListTile(
                  key: const Key('rx-counselling'),
                  title: Text(AppLocalizations.of(context).rxCounsellingGiven),
                  value: _counselling,
                  onChanged: (bool v) => setState(() => _counselling = v),
                ),
              ),
              FilledButton.icon(
                key: const Key('rx-confirm'),
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(56),
                ),
                onPressed: _offline || _submitting ? null : _dispense,
                icon: const Icon(Icons.check_circle_outline),
                label: Text(l10n.rxDispenseBtn),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Tactile medication card: pill icon, name, remaining quantity, a +/- stepper and the two quick
/// partial-dispensing chips (`اتصرف` = all remaining, `مش متوفر عندي` = none).
class _MedicationCard extends StatelessWidget {
  const _MedicationCard({
    super.key,
    required this.name,
    required this.remaining,
    required this.value,
    required this.onChanged,
  });

  final String name;
  final double remaining;
  final double value;
  final ValueChanged<double> onChanged;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final bool all = value >= remaining && remaining > 0;
    final bool none = value == 0;
    return Container(
      margin: const EdgeInsetsDirectional.only(bottom: 12),
      padding: const EdgeInsetsDirectional.all(16),
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(ShRadii.lg),
        border: Border.all(
          color: all ? c.success : c.border,
          width: all ? 2 : 1,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: c.successSurface,
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Icon(Icons.medication_outlined, color: c.success),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    ShBdi(
                      name,
                      style: ShFonts.numberStyle(
                        color: c.foreground,
                        size: 16,
                        weight: FontWeight.w700,
                      ),
                    ),
                    Text(
                      '${ar ? 'المتبقي' : 'Remaining'}: ${remaining.toStringAsFixed(0)}',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
              IconButton.filledTonal(
                tooltip: ar ? 'أقل' : 'Less',
                onPressed: value > 0 ? () => onChanged(value - 1) : null,
                icon: const Icon(Icons.remove),
              ),
              SizedBox(
                width: 44,
                child: Text(
                  value.toStringAsFixed(0),
                  textAlign: TextAlign.center,
                  style: ShFonts.numberStyle(
                    color: c.foreground,
                    size: 22,
                    weight: FontWeight.w800,
                  ),
                ),
              ),
              IconButton.filledTonal(
                tooltip: ar ? 'أكتر' : 'More',
                onPressed: value < remaining ? () => onChanged(value + 1) : null,
                icon: const Icon(Icons.add),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            children: <Widget>[
              FilterChip(
                selected: all,
                showCheckmark: true,
                avatar: const Icon(Icons.check, size: 16),
                label: Text(ar ? 'اتصرف' : 'Dispense all'),
                onSelected: (_) => onChanged(remaining),
              ),
              FilterChip(
                selected: none,
                avatar: const Icon(Icons.block, size: 16),
                label: Text(ar ? 'مش متوفر عندي' : 'Not in stock'),
                onSelected: (_) => onChanged(0),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
