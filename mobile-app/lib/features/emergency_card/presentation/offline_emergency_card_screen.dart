import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../../../core/config/firebase_config.dart';
import '../../../core/platform/call.dart';
import '../../../core/platform/platform_services.dart';
import '../../../core/prefs/preferences.dart';
import '../../../core/widgets/holo_skeleton.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/page_tools.dart';
import '../../../core/widgets/sh_bdi.dart';
import '../../../l10n/app_localizations.dart';
import '../../patient/data/patient_repository.dart';
import '../card_keeper.dart';

/// "Updated 3 hours ago" for the offline ribbon. Pure so it can be tested.
String offlineAgeLabel(DateTime savedAt, DateTime now, {required bool arabic}) {
  final Duration d = now.difference(savedAt);
  if (d.inMinutes < 1) return arabic ? 'اتحدّث دلوقتي' : 'Updated just now';
  if (d.inMinutes < 60) return arabic ? 'اتحدّث من ${d.inMinutes} دقيقة' : 'Updated ${d.inMinutes} min ago';
  if (d.inHours < 24) return arabic ? 'اتحدّث من ${d.inHours} ساعة' : 'Updated ${d.inHours} h ago';
  return arabic ? 'اتحدّث من ${d.inDays} يوم' : 'Updated ${d.inDays} d ago';
}

/// True when the snapshot is old enough that the user should reconnect and refresh it.
bool offlineCardIsStale(DateTime savedAt, DateTime now) => now.difference(savedAt).inDays >= 7;

/// Offline emergency card in true Tier E: pure black, deep-red panels, safety yellow, white text — or
/// the Sunlight variant (white, black text, 4 px red borders) for glare. Works with no network: the
/// signed QR and the readable snapshot come from the encrypted local box.
class OfflineEmergencyCardScreen extends ConsumerStatefulWidget {
  const OfflineEmergencyCardScreen({super.key, this.now});

  /// Clock injection for tests.
  final DateTime Function()? now;

  @override
  ConsumerState<OfflineEmergencyCardScreen> createState() => _OfflineEmergencyCardScreenState();
}

class _OfflineEmergencyCardScreenState extends ConsumerState<OfflineEmergencyCardScreen> {
  Map<String, String>? _card;
  Map<String, Object?>? _display;
  bool _loading = true;
  bool _sunlight = false;

  /// The card on the screen came from the server just now.
  bool _live = false;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    PlatformServices.enableEmergencyDisplay();
    unawaited(_open());
  }

  /// What is saved comes first and waits for nothing; the newest card replaces it when the server answers.
  Future<void> _open() async {
    await _load();
    await _refresh();
  }

  Future<void> _refresh() async {
    if (!mounted || !FirebaseConfig.isSignedIn) return;
    setState(() => _busy = true);
    final bool fresh = await keepCardFresh(ref.read(patientRepositoryProvider));
    if (fresh) await _load();
    if (mounted) {
      setState(() {
        _live = fresh;
        _busy = false;
      });
    }
  }

  @override
  void dispose() {
    PlatformServices.disableEmergencyDisplay();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final storage = ref.read(encryptedStorageProvider);
      final Map<String, String>? card = await storage.readEmergencyCard();
      final Map<String, Object?>? display = await storage.readEmergencyDisplay();
      if (mounted) {
        setState(() {
          _card = card;
          _display = display;
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final ThemeData theme = AppTheme.build(_sunlight ? ShThemeMode.sunlight : ShThemeMode.emergency);
    return Theme(
      data: theme,
      child: Builder(builder: (BuildContext ctx) => _body(ctx, ar)),
    );
  }

  Widget _body(BuildContext context, bool ar) {
    final ShColors c = context.shColors;
    final TextTheme t = Theme.of(context).textTheme;
    final DateTime now = (widget.now ?? DateTime.now)();
    final DateTime? savedAt = DateTime.tryParse('${_display?['saved_at'] ?? ''}');
    final bool hasCard = _card != null;
    // "No allergies recorded" may only be said about data that is here.
    final bool hasDetails = _display?.isNotEmpty ?? false;
    final AppLocalizations l = AppLocalizations.of(context);
    String named(Object? v) => v is Map ? '${v[ar ? 'ar' : 'en'] ?? v['en'] ?? ''}' : '${v ?? ''}';

    return Scaffold(
      key: Key(_sunlight ? 'offline-card-sunlight' : 'offline-card-emergency'),
      backgroundColor: c.background,
      appBar: AppBar(
        backgroundColor: c.background,
        foregroundColor: c.foreground,
        title: Text(ar ? 'كارت الطوارئ الطبي' : 'Medical emergency card'),
        actions: <Widget>[
          const PageTools(guide: 'card', settings: false),
          Semantics(
            label: ar ? 'وضع الشمس' : 'Sunlight mode',
            toggled: _sunlight,
            child: Row(
              children: <Widget>[
                Icon(_sunlight ? Icons.wb_sunny : Icons.wb_sunny_outlined, color: c.foreground),
                Switch(
                  key: const Key('sunlight-toggle'),
                  value: _sunlight,
                  onChanged: (bool v) => setState(() => _sunlight = v),
                ),
              ],
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: _loading
            ? const Padding(padding: EdgeInsets.all(16), child: HoloLoader(shape: HoloShape.card))
            : Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 560),
                  child: ListView(
                    padding: const EdgeInsetsDirectional.all(16),
                    children: <Widget>[
                      _Ribbon(
                        savedAt: savedAt,
                        now: now,
                        arabic: ar,
                        sunlight: _sunlight,
                        state: _live ? l.ecLive : l.ecSaved,
                        live: _live,
                      ),
                      const SizedBox(height: 12),
                      FilledButton.icon(
                        key: const Key('card-call'),
                        style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(60), backgroundColor: c.danger, foregroundColor: const Color(0xFFFFFFFF)),
                        onPressed: () => callNumber(context, ambulance),
                        icon: const Icon(Icons.call, size: 28),
                        label: Text(l.ecCall, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
                      ),
                      const SizedBox(height: 12),
                      if (!hasCard && _busy)
                        const HoloLoader(shape: HoloShape.card)
                      else if (!hasCard)
                        _Panel(
                          sunlight: _sunlight,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: <Widget>[
                              Text(l.ecEmpty, key: const Key('card-empty'), style: t.titleLarge?.copyWith(color: c.foreground, fontWeight: FontWeight.w800)),
                              const SizedBox(height: 8),
                              Text(l.ecEmptyBody, style: t.titleMedium?.copyWith(color: c.foreground)),
                              const SizedBox(height: 16),
                              if (FirebaseConfig.isSignedIn)
                                FilledButton.icon(onPressed: _refresh, icon: const Icon(Icons.refresh), label: Text(l.ecRetry))
                              else
                                FilledButton.icon(
                                  key: const Key('card-sign-in'),
                                  onPressed: () => context.go('/login?role=patient&next=%2Fcard'),
                                  icon: const Icon(Icons.login),
                                  label: Text(l.ecSignIn),
                                ),
                            ],
                          ),
                        )
                      else ...<Widget>[
                        if (!hasDetails) ...<Widget>[
                          _Panel(
                            key: const Key('card-no-details'),
                            sunlight: _sunlight,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: <Widget>[
                                Text(l.ecNoDetails, style: t.titleLarge?.copyWith(color: c.foreground, fontWeight: FontWeight.w800)),
                                const SizedBox(height: 8),
                                Text(l.ecNoDetailsBody, style: t.titleMedium?.copyWith(color: c.foreground)),
                                if (FirebaseConfig.isSignedIn) ...<Widget>[
                                  const SizedBox(height: 16),
                                  FilledButton.icon(onPressed: _busy ? null : _refresh, icon: const Icon(Icons.refresh), label: Text(l.ecRetry)),
                                ],
                              ],
                            ),
                          ),
                          const SizedBox(height: 12),
                        ] else ...<Widget>[
                        _Identity(display: _display, arabic: ar),
                        const SizedBox(height: 12),
                        _BloodType(value: '${_display?['blood_type'] ?? ''}', arabic: ar, sunlight: _sunlight),
                        const SizedBox(height: 12),
                        _Allergies(
                          items: _list(_display?['allergies']).map((Map<String, Object?> a) => <String, Object?>{...a, 'name': named(a['name'])}).toList(),
                          arabic: ar, sunlight: _sunlight),
                        _TextList(
                          title: ar ? 'أمراض مزمنة' : 'Chronic conditions',
                          icon: Icons.monitor_heart_outlined,
                          items: _names(_display?['conditions'], named),
                          sunlight: _sunlight,
                        ),
                        _TextList(
                          title: ar ? 'الأدوية الحالية' : 'Current medications',
                          icon: Icons.medication_outlined,
                          items: _names(_display?['medications'], named),
                          sunlight: _sunlight,
                        ),
                        _Contacts(items: _list(_display?['contacts']), arabic: ar, sunlight: _sunlight),
                        const SizedBox(height: 12),
                        ],
                        _Panel(
                          sunlight: _sunlight,
                          child: Column(
                            children: <Widget>[
                              if ((_card!['offline_text'] ?? '').isNotEmpty) ...<Widget>[
                                _Code(key: const Key('offline-text-qr'), data: _card!['offline_text']!, label: l.ecQrOffline),
                                const SizedBox(height: 20),
                              ],
                              _Code(key: const Key('offline-qr'), data: _card!['qr_payload'] ?? '', label: l.ecQrSigned),
                            ],
                          ),
                        ),
                        SwitchListTile(
                          key: const Key('card-keep'),
                          contentPadding: EdgeInsets.zero,
                          title: Text(l.ecKeep, style: TextStyle(color: c.foreground, fontWeight: FontWeight.w700)),
                          subtitle: Text(l.ecKeepNote, style: TextStyle(color: c.foreground)),
                          value: keepsCard(ref.read(sharedPreferencesProvider)),
                          onChanged: (bool on) async {
                            await setKeepsCard(on, ref.read(sharedPreferencesProvider));
                            if (mounted) setState(() {});
                          },
                        ),
                      ],
                    ],
                  ),
                ),
              ),
      ),
    );
  }

  static List<Map<String, Object?>> _list(Object? v) => v is List
      ? v.whereType<Map<Object?, Object?>>().map((Map<Object?, Object?> m) => m.map((Object? k, Object? x) => MapEntry<String, Object?>('$k', x))).toList()
      : const <Map<String, Object?>>[];

  static List<String> _names(Object? v, String Function(Object?) named) =>
      v is List ? v.map(named).where((String s) => s.trim().isNotEmpty).toList() : const <String>[];
}

/// A QR code on white, with what it is for.
class _Code extends StatelessWidget {
  const _Code({super.key, required this.data, required this.label});

  final String data;
  final String label;

  @override
  Widget build(BuildContext context) => Column(
        children: <Widget>[
          Container(
            color: const Color(0xFFFFFFFF), // a QR needs a white quiet zone to scan
            padding: const EdgeInsets.all(12),
            child: QrImageView(data: data, size: 260, backgroundColor: const Color(0xFFFFFFFF)),
          ),
          const SizedBox(height: 8),
          Text(label, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: context.shColors.foreground)),
        ],
      );
}

/// Tier E panel: deep-red on black, or white with a 4 px red border in Sunlight.
class _Panel extends StatelessWidget {
  const _Panel({super.key, required this.child, required this.sunlight, this.alert = false});

  final Widget child;
  final bool sunlight;

  /// Anaphylaxis / severe: safety yellow in Emergency, red-tinted in Sunlight.
  final bool alert;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    final Color fill = alert ? (sunlight ? c.dangerSurface : c.warning) : (sunlight ? c.background : c.dangerSurface);
    return Container(
      width: double.infinity,
      margin: const EdgeInsetsDirectional.only(bottom: 12),
      padding: const EdgeInsetsDirectional.all(16),
      decoration: BoxDecoration(
        color: fill,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: sunlight ? c.danger : c.foreground.withValues(alpha: alert ? 0 : 0.35), width: sunlight ? 4 : 2),
      ),
      child: child,
    );
  }
}

class _Ribbon extends StatelessWidget {
  const _Ribbon({required this.savedAt, required this.now, required this.arabic, required this.sunlight, required this.state, required this.live});

  final DateTime? savedAt;
  final String state;
  final bool live;
  final DateTime now;
  final bool arabic;
  final bool sunlight;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    final bool stale = savedAt == null || offlineCardIsStale(savedAt!, now);
    final String age = savedAt == null
        ? (arabic ? 'مفيش تاريخ مزامنة' : 'No sync date')
        : offlineAgeLabel(savedAt!.toLocal(), now, arabic: arabic);
    return Semantics(
      container: true,
      child: Container(
        key: const Key('offline-ribbon'),
        padding: const EdgeInsetsDirectional.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: sunlight ? c.background : c.warning,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: sunlight ? c.foreground : c.warning, width: sunlight ? 3 : 0),
        ),
        child: Row(
          children: <Widget>[
            Icon(live ? Icons.cloud_done_outlined : Icons.save_outlined, color: sunlight ? c.foreground : c.background),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                '$state · $age${stale ? (arabic ? ' · حدّث لما النت يرجع' : ' · refresh when online') : ''}',
                style: Theme.of(context).textTheme.titleSmall?.copyWith(color: sunlight ? c.foreground : c.background, fontWeight: FontWeight.w800),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Identity extends StatelessWidget {
  const _Identity({required this.display, required this.arabic});

  final Map<String, Object?>? display;
  final bool arabic;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    final TextTheme t = Theme.of(context).textTheme;
    final String name = '${display?['name'] ?? ''}';
    final String mrn = '${display?['mrn'] ?? ''}';
    final String nid = '${display?['national_id'] ?? ''}';
    if (name.isEmpty && mrn.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        if (name.isNotEmpty) Text(name, style: t.headlineMedium?.copyWith(color: c.foreground, fontWeight: FontWeight.w800)),
        if (nid.isNotEmpty) Wrap(spacing: 6, children: <Widget>[Text('${AppLocalizations.of(context).ecNid}:', style: TextStyle(color: c.foreground)), ShBdi(nid)]),
        if (mrn.isNotEmpty) ShBdi(mrn),
      ],
    );
  }
}

class _BloodType extends StatelessWidget {
  const _BloodType({required this.value, required this.arabic, required this.sunlight});

  final String value;
  final bool arabic;
  final bool sunlight;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    final bool known = value.isNotEmpty && value.toLowerCase() != 'unknown';
    return _Panel(
      sunlight: sunlight,
      child: Column(
        children: <Widget>[
          Text(arabic ? 'فصيلة الدم' : 'BLOOD TYPE', style: Theme.of(context).textTheme.titleMedium?.copyWith(color: c.foreground, fontWeight: FontWeight.w800)),
          Semantics(
            label: known ? '${arabic ? 'فصيلة الدم' : 'Blood type'} $value' : (arabic ? 'فصيلة الدم غير معروفة' : 'Blood type unknown'),
            excludeSemantics: true,
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                known ? value : '?',
                key: const Key('blood-type-giant'),
                textDirection: TextDirection.ltr,
                style: TextStyle(fontSize: 120, height: 1.05, fontWeight: FontWeight.w900, color: sunlight ? c.danger : c.foreground),
              ),
            ),
          ),
          if (!known)
            Text(arabic ? 'غير مسجّلة — اعمل تحليل فصيلة' : 'Not recorded — type & screen needed', style: Theme.of(context).textTheme.titleMedium?.copyWith(color: c.foreground)),
        ],
      ),
    );
  }
}

class _Allergies extends StatelessWidget {
  const _Allergies({required this.items, required this.arabic, required this.sunlight});

  final List<Map<String, Object?>> items;
  final bool arabic;
  final bool sunlight;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    final TextTheme t = Theme.of(context).textTheme;
    if (items.isEmpty) {
      return _Panel(
        sunlight: sunlight,
        child: Text(arabic ? 'مفيش حساسية مسجّلة' : 'No allergies recorded', style: t.titleMedium?.copyWith(color: c.foreground)),
      );
    }
    final bool severe = items.any((Map<String, Object?> a) => a['severity'] == 'anaphylaxis' || a['severity'] == 'severe');
    // Text on the yellow alert panel is always black (≥ 7:1); otherwise the theme foreground.
    final Color ink = (severe && !sunlight) ? c.background : c.foreground;
    return _Panel(
      key: const Key('allergy-block'),
      sunlight: sunlight,
      alert: severe,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Icon(Icons.warning_amber_rounded, color: ink, size: 30),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  severe ? (arabic ? 'حساسية شديدة — خطر صدمة تحسسية' : 'SEVERE ALLERGY — ANAPHYLAXIS RISK') : (arabic ? 'حساسية' : 'Allergies'),
                  style: t.titleMedium?.copyWith(color: ink, fontWeight: FontWeight.w900),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          for (final Map<String, Object?> a in items)
            Padding(
              padding: const EdgeInsetsDirectional.only(bottom: 4),
              child: Text(
                '• ${a['name']}${a['severity'] == 'anaphylaxis' ? (arabic ? ' (صدمة تحسسية)' : ' (anaphylaxis)') : ''}',
                style: t.titleLarge?.copyWith(color: ink, fontWeight: FontWeight.w800),
              ),
            ),
        ],
      ),
    );
  }
}

class _TextList extends StatelessWidget {
  const _TextList({required this.title, required this.icon, required this.items, required this.sunlight});

  final String title;
  final IconData icon;
  final List<String> items;
  final bool sunlight;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    final ShColors c = context.shColors;
    final TextTheme t = Theme.of(context).textTheme;
    return _Panel(
      sunlight: sunlight,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(children: <Widget>[
            Icon(icon, color: sunlight ? c.foreground : c.warning),
            const SizedBox(width: 8),
            Text(title, style: t.titleMedium?.copyWith(color: sunlight ? c.foreground : c.warning, fontWeight: FontWeight.w800)),
          ]),
          const SizedBox(height: 6),
          for (final String s in items) Text('• $s', style: t.titleMedium?.copyWith(color: c.foreground)),
        ],
      ),
    );
  }
}

class _Contacts extends StatelessWidget {
  const _Contacts({required this.items, required this.arabic, required this.sunlight});

  final List<Map<String, Object?>> items;
  final bool arabic;
  final bool sunlight;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    final ShColors c = context.shColors;
    final TextTheme t = Theme.of(context).textTheme;
    return _Panel(
      sunlight: sunlight,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(children: <Widget>[
            Icon(Icons.call_outlined, color: sunlight ? c.foreground : c.warning),
            const SizedBox(width: 8),
            Text(arabic ? 'اتصل بـ' : 'Call', style: t.titleMedium?.copyWith(color: sunlight ? c.foreground : c.warning, fontWeight: FontWeight.w800)),
          ]),
          const SizedBox(height: 6),
          for (final Map<String, Object?> p in items)
            Padding(
              padding: const EdgeInsetsDirectional.only(bottom: 4),
              child: OutlinedButton.icon(
                style: OutlinedButton.styleFrom(foregroundColor: c.foreground, minimumSize: const Size.fromHeight(52), side: BorderSide(color: c.foreground)),
                onPressed: () => callNumber(context, '${p['phone'] ?? ''}'),
                icon: const Icon(Icons.call),
                label: Wrap(
                  spacing: 10,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: <Widget>[
                    Text('${p['name'] ?? ''}', style: t.titleMedium?.copyWith(color: c.foreground, fontWeight: FontWeight.w800)),
                    ShBdi('${p['phone'] ?? ''}'),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
