import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/firebase_config.dart';
import '../../core/network/connectivity.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/sh_colors.dart';
import '../../core/widgets/holo_skeleton.dart';
import '../../core/widgets/home_or_back_button.dart';
import '../../core/widgets/page_tools.dart';
import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';
import '../patient/data/dose_book.dart';
import '../patient/data/patient_repository.dart';
import '../patient/presentation/dose_tile.dart';
import 'offline_chat.dart';

/// What works without internet: the assistant, the saved medical card and today's medicines.
class OfflineHubScreen extends ConsumerStatefulWidget {
  const OfflineHubScreen({super.key});

  @override
  ConsumerState<OfflineHubScreen> createState() => _OfflineHubScreenState();
}

class _OfflineHubScreenState extends ConsumerState<OfflineHubScreen> {
  Json? _card;
  bool _looked = false;

  @override
  void initState() {
    super.initState();
    unawaited(_read());
    if (FirebaseConfig.isSignedIn) {
      Future<void>.microtask(() => mounted ? ref.read(doseBookProvider.notifier).load() : null);
    }
  }

  Future<void> _read() async {
    Json? card;
    try {
      card = await ref.read(encryptedStorageProvider).readEmergencyDisplay();
    } catch (_) {
      // No storage on this device: the page says that no card is saved.
    }
    if (!mounted) return;
    setState(() {
      _card = card;
      _looked = true;
    });
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final bool online = ref.watch(onlineProvider).value ?? false;
    return DefaultTabController(
      length: 3,
      child: Scaffold(
        key: const Key('offline-screen'),
        appBar: AppBar(
          leading: const HomeOrBackButton(home: '/login'),
          title: FittedBox(fit: BoxFit.scaleDown, child: Text(l.hubTitle)),
          actions: const <Widget>[PageTools(guide: 'offline')],
          bottom: TabBar(
            isScrollable: true,
            tabAlignment: TabAlignment.start,
            tabs: <Widget>[
              Tab(key: const Key('hub-assistant'), icon: const Icon(Icons.smart_toy_outlined), text: l.hubTabsAssistant),
              Tab(key: const Key('hub-card'), icon: const Icon(Icons.badge_outlined), text: l.hubTabsCard),
              Tab(key: const Key('hub-medicines'), icon: const Icon(Icons.medication_outlined), text: l.hubTabsMedicines),
            ],
          ),
        ),
        body: ShAdaptiveBody(
          maxWidth: 720,
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                child: online
                    ? Wrap(
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 8,
                        children: <Widget>[
                          Icon(Icons.wifi, color: c.success),
                          Text(l.hubBack, style: TextStyle(color: c.success, fontWeight: FontWeight.w700)),
                          TextButton(
                            key: const Key('hub-continue'),
                            onPressed: () => context.canPop() ? context.pop() : context.go('/login'),
                            child: Text(l.hubContinue),
                          ),
                        ],
                      )
                    : Text(l.hubSubtitle, style: TextStyle(color: c.mutedForeground)),
              ),
              Expanded(
                child: TabBarView(
                  children: <Widget>[
                    ListView(padding: const EdgeInsets.all(16), children: const <Widget>[OfflineChat()]),
                    ListView(padding: const EdgeInsets.all(16), children: <Widget>[_cardTab(l, c)]),
                    ListView(padding: const EdgeInsets.all(16), children: <Widget>[_medicines(l)]),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _cardTab(AppLocalizations l, ShColors c) {
    if (!_looked) return const HoloLoader(shape: HoloShape.card);
    final Json? card = _card;
    if (card == null) return ShEmptyState(icon: Icons.badge_outlined, title: l.hubCardEmpty);
    final String blood = '${card['blood_type'] ?? ''}';
    Widget block(IconData icon, String title, List<String> lines, Color tone) => Padding(
          padding: const EdgeInsets.only(top: 14),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Icon(icon, color: tone),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
                    for (final String line in lines.isEmpty ? <String>[l.hubCardNone] : lines) Text(line),
                  ],
                ),
              ),
            ],
          ),
        );
    List<String> names(Object? v) => <String>[
          for (final Object? i in v as List<Object?>? ?? const <Object?>[])
            if (i is Map<Object?, Object?>)
              <Object?>[i['name'], i['phone']].whereType<Object>().join(' · ')
            else
              '$i',
        ];
    return ShGlassCard(
      key: const Key('hub-card-body'),
      holographic: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text('${card['name'] ?? ''}', style: Theme.of(context).textTheme.titleLarge),
          block(Icons.bloodtype_outlined, l.hubCardBlood, <String>[
            if (blood.isEmpty || blood == 'unknown') l.hubCardUnknown else blood,
          ], c.danger),
          block(Icons.warning_amber_rounded, l.hubCardAllergies, names(card['allergies']), c.danger),
          block(Icons.monitor_heart_outlined, l.hubCardConditions, names(card['conditions']), c.warning),
          block(Icons.medication_outlined, l.hubCardMedicines, names(card['medications']), c.success),
          block(Icons.contact_phone_outlined, l.hubCardContacts, names(card['contacts']), c.info),
          const SizedBox(height: 16),
          FilledButton.icon(
            key: const Key('hub-open-card'),
            onPressed: () => context.push('/card'),
            icon: const Icon(Icons.qr_code_2),
            label: Text(l.hubOpenCard, textAlign: TextAlign.center),
          ),
        ],
      ),
    );
  }

  Widget _medicines(AppLocalizations l) {
    final Widget empty = ShEmptyState(icon: Icons.medication_outlined, title: l.hubMedsEmpty);
    if (!FirebaseConfig.isSignedIn) return empty;
    return ref.watch(doseBookProvider).when(
          loading: () => const HoloLoader(shape: HoloShape.rx),
          error: (_, _) => empty,
          data: (DoseDay day) => day.doses.isEmpty
              ? empty
              : Column(children: <Widget>[for (final Json d in day.doses) DoseTile(dose: d)]),
        );
  }
}
