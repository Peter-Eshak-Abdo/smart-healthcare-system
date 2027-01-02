import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/platform/call.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../l10n/app_localizations.dart';
import '../data/dose_book.dart';
import 'dose_progress.dart';
import 'patient_widgets.dart';

final _nextVisitProvider = FutureProvider.autoDispose<Json?>((Ref ref) async {
  final List<Json> all = jsonList((await ref.watch(patientRepositoryProvider).listAppointments())['data']);
  final String now = DateTime.now().toUtc().toIso8601String();
  final List<Json> ahead = all
      .where((Json a) => a['status'] == 'booked' && '${a['starts_at']}'.compareTo(now) > 0)
      .toList()
    ..sort((Json a, Json b) => '${a['starts_at']}'.compareTo('${b['starts_at']}'));
  return ahead.firstOrNull;
});

/// What comes next for the patient, and the things people open the app for.
class HomeNext extends ConsumerStatefulWidget {
  const HomeNext({super.key});

  @override
  ConsumerState<HomeNext> createState() => _HomeNextState();
}

class _HomeNextState extends ConsumerState<HomeNext> {
  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      if (mounted && !ref.read(doseBookProvider).hasValue) unawaited(ref.read(doseBookProvider.notifier).load());
    });
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final DoseDay day = ref.watch(doseBookProvider).value ?? const DoseDay();
    final Json? visit = ref.watch(_nextVisitProvider).value;
    final Json? dose = day.next;

    Widget line(Key key, IconData icon, Color tone, String title, String body, VoidCallback onTap) => InkWell(
          key: key,
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(
              children: <Widget>[
                CircleAvatar(backgroundColor: tone.withValues(alpha: 0.15), child: Icon(icon, color: tone)),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(title, style: TextStyle(color: c.mutedForeground, fontSize: 13)),
                      Text(body, style: const TextStyle(fontWeight: FontWeight.w700)),
                    ],
                  ),
                ),
                Icon(Icons.arrow_forward, size: 18, color: c.mutedForeground),
              ],
            ),
          ),
        );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        ShGlassCard(
          key: const Key('home-next'),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Row(
                children: <Widget>[
                  Expanded(child: Text(l.homeNextTitle, style: Theme.of(context).textTheme.titleMedium)),
                  if (day.doses.isNotEmpty)
                    Semantics(
                      label: '${l.homeNextDoses}: ${l.homeNextOf(day.doses.length, day.taken)}',
                      excludeSemantics: true,
                      child: DoseRing(taken: day.taken, all: day.doses.length, size: 58),
                    ),
                ],
              ),
              line(
                const Key('next-dose'),
                Icons.medication_outlined,
                c.success,
                l.homeNextDose,
                dose == null
                    ? l.homeNextNoDose
                    : '${cairoFormat(context, dose['due_at'], 'h:mm a')} · ${dose['name']}',
                () => context.push('/p/medicines'),
              ),
              line(
                const Key('next-visit'),
                Icons.event_available_outlined,
                c.info,
                l.homeNextVisit,
                visit == null
                    ? l.homeNextNoVisit
                    : '${cairoFormat(context, visit['starts_at'], 'EEEE d MMMM، h:mm a')} · ${jsonMap(visit['doctor'])['full_name'] ?? ''}',
                () => context.push('/p/appointments'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Wrap(
          key: const Key('home-actions'),
          spacing: 8,
          runSpacing: 8,
          children: <Widget>[
            for (final (String id, IconData icon, String label, String route) in <(String, IconData, String, String)>[
              ('book', Icons.event_outlined, l.homeActBook, '/p/appointments'),
              ('medicines', Icons.alarm, l.homeActMedicines, '/p/medicines'),
              ('health', Icons.monitor_heart_outlined, l.homeActHealth, '/p/health'),
              ('order', Icons.local_pharmacy_outlined, l.homeActOrder, '/p/pharmacies'),
              ('orders', Icons.delivery_dining_outlined, l.homeActOrders, '/p/orders'),
              ('payments', Icons.payments_outlined, l.homeActPayments, '/p/payments'),
              ('details', Icons.badge_outlined, l.homeActProfile, '/me'),
              ('scan', Icons.document_scanner_outlined, l.homeActScan, '/p/vision'),
              ('offline', Icons.cloud_off_outlined, l.homeActOffline, '/card'),
            ])
              ActionChip(
                key: Key('act-$id'),
                avatar: Icon(icon),
                label: Text(label),
                onPressed: () => context.push(route),
              ),
            ActionChip(
              key: const Key('act-call'),
              avatar: Icon(Icons.call, color: c.danger),
              label: Text(l.homeActCall),
              onPressed: () => callNumber(context, ambulance),
            ),
          ],
        ),
        const SizedBox(height: 16),
      ],
    );
  }
}
