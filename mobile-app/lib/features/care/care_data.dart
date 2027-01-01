import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/services.dart' show rootBundle;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/network/api_client.dart';
import '../../core/network/uuid.dart';
import '../../core/platform/app_visible.dart';
import '../../core/providers/app_providers.dart';
import '../../core/widgets/holo_skeleton.dart';
import '../../core/widgets/problem_card.dart';
import '../patient/data/patient_repository.dart' show Json;

export '../patient/data/patient_repository.dart' show Json, jsonList, jsonMap;

/// An amount in reading order, with 0-9 digits in Arabic too. The marks keep number and currency together.
String money(Object? egp, String lang) {
  final num n = egp is num ? egp : num.tryParse('$egp') ?? 0;
  final List<String> parts = n.toStringAsFixed(n == n.roundToDouble() ? 0 : 2).split('.');
  final String whole = parts.first.replaceAllMapped(RegExp(r'(?<=\d)(?=(\d{3})+$)'), (_) => ',');
  final String text = parts.length > 1 ? '$whole.${parts[1]}' : whole;
  return lang == 'en' ? 'EGP $text' : '\u2067$text ج.م\u2069';
}

String langOf(BuildContext context) => Localizations.localeOf(context).languageCode;

/// `+201001234567` as people write it: `01001234567`.
String localPhone(Object? p) => p == null ? '' : '$p'.replaceFirst(RegExp(r'^\+20'), '0');

/// 010, 011, 012 or 015 and eight digits, also in Arabic digits; null when it is something else.
String? egyptMobile(String raw) {
  final String digits = westernDigits(raw).replaceAll(RegExp(r'[\s()-]'), '');
  return RegExp(r'^(?:\+?20|0)1[0125]\d{8}$').hasMatch(digits) ? digits : null;
}

String westernDigits(String s) =>
    s.replaceAllMapped(RegExp('[٠-٩]'), (Match m) => '${'٠١٢٣٤٥٦٧٨٩'.indexOf(m.group(0)!)}');

// ─── The country ─────────────────────────────────────────────────────────────────────────────

class Place {
  const Place(this.id, this.ar, this.en);
  final String id;
  final String ar;
  final String en;
  String name(String lang) => lang == 'en' ? en : ar;
}

class Governorate extends Place {
  const Governorate(super.id, super.ar, super.en, this.lat, this.lng, this.districts);
  final double lat;
  final double lng;
  final List<Place> districts;
}

List<Governorate> readCountry(String json) => <Governorate>[
      for (final Map<String, Object?> g in (jsonDecode(json) as List<Object?>).cast<Map<String, Object?>>())
        Governorate('${g['code']}', '${g['ar']}', '${g['en']}', (g['lat']! as num).toDouble(), (g['lng']! as num).toDouble(), <Place>[
          for (final Map<String, Object?> d in (g['districts']! as List<Object?>).cast<Map<String, Object?>>())
            Place('${d['id']}', '${d['ar']}', '${d['en']}'),
        ]),
    ];

/// The 27 governorates and their districts; `npm run geo:build` writes the file from the shared contracts.
final countryProvider = FutureProvider<List<Governorate>>((Ref ref) async => readCountry(await rootBundle.loadString('assets/geo/egypt.json')));

double distanceKm(double lat1, double lng1, double lat2, double lng2) {
  const double rad = math.pi / 180;
  final double a = math.pow(math.sin((lat2 - lat1) * rad / 2), 2) +
      math.cos(lat1 * rad) * math.cos(lat2 * rad) * math.pow(math.sin((lng2 - lng1) * rad / 2), 2);
  return 12742 * math.asin(math.sqrt(a));
}

/// One line for lists and couriers.
String addressLine(Json? a, List<Governorate> country, String lang) {
  if (a == null) return '';
  final bool en = lang == 'en';
  String part(String ar, String e, Object? v) => '${v ?? ''}'.isEmpty ? '' : '${en ? e : ar} $v';
  final Governorate? g = country.where((Governorate x) => x.id == a['governorate']).firstOrNull;
  final Place? d = g?.districts.where((Place x) => x.id == a['district']).firstOrNull;
  return <String>[
    '${a['street'] ?? ''}', part('عمارة', 'building', a['building']), part('دور', 'floor', a['floor']),
    part('شقة', 'apartment', a['apartment']), '${a['landmark'] ?? ''}', d?.name(lang) ?? '', g?.name(lang) ?? '',
  ].where((String s) => s.isNotEmpty).join(en ? ', ' : '، ');
}

// ─── Asking and changing ─────────────────────────────────────────────────────────────────────

/// Shows one answer of the API and keeps it fresh while the app is open.
class Live extends ConsumerStatefulWidget {
  const Live({super.key, required this.path, this.query, this.every, this.shape = HoloShape.card, this.quiet = false, required this.builder});

  final String path;
  final Map<String, Object?>? query;
  final Duration? every;
  final HoloShape shape;

  /// For an extra on a page that works without it: no placeholder and no error.
  final bool quiet;
  final Widget Function(BuildContext context, Json data, LiveState page) builder;

  @override
  ConsumerState<Live> createState() => LiveState();
}

class LiveState extends ConsumerState<Live> {
  Json? _data;
  Object? _error;
  Timer? _timer;
  int _ticket = 0;

  ApiClient get api => ref.read(apiClientProvider);

  @override
  void initState() {
    super.initState();
    reload();
    if (widget.every case final Duration d) {
      _timer = Timer.periodic(d, (_) {
        if (isAppVisible) reload();
      });
    }
  }

  @override
  void didUpdateWidget(Live oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.path != widget.path || '${oldWidget.query}' != '${widget.query}') reload();
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> reload() async {
    final int ticket = ++_ticket;
    try {
      final Json d = await api.getJson(widget.path, query: widget.query);
      if (mounted && ticket == _ticket) {
        setState(() {
          _data = d;
          _error = null;
        });
      }
    } catch (e) {
      // What is on the screen stays there when only a refresh fails.
      if (mounted && ticket == _ticket) setState(() => _error = e);
    }
  }

  /// An answer that a change has just returned.
  void show(Json data) {
    _ticket++;
    if (mounted) setState(() => _data = data);
  }

  @override
  Widget build(BuildContext context) {
    final Json? d = _data;
    if (d != null) return widget.builder(context, d, this);
    final Object? e = _error;
    if (widget.quiet) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: e != null ? ShProblemCard(error: e, onRetry: reload) : HoloLoader(shape: widget.shape),
    );
  }
}

/// Sends changes. The same change that is sent again after a lost answer carries the same key, so that the server
/// does it once.
mixin Sends<T extends ConsumerStatefulWidget> on ConsumerState<T> {
  bool busy = false;
  Object? problem;
  (String, String)? _last;

  Future<Json?> send(String path, {String method = 'POST', Json body = const <String, Object?>{}}) async {
    if (busy) return null;
    final String what = '$method $path ${jsonEncode(body)}';
    if (_last?.$1 != what) _last = (what, uuidV4());
    final Map<String, String> headers = <String, String>{'Idempotency-Key': _last!.$2};
    setState(() {
      busy = true;
      problem = null;
    });
    try {
      final ApiClient api = ref.read(apiClientProvider);
      final Json answer = switch (method) {
        'PUT' => await api.putJson(path, body: body, headers: headers),
        'DELETE' => await api.delete(path, headers: headers).then((_) => const <String, Object?>{}),
        _ => await api.postJson(path, body: body, headers: headers),
      };
      _last = null;
      return answer;
    } catch (e) {
      if (mounted) setState(() => problem = e);
      return null;
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }
}
