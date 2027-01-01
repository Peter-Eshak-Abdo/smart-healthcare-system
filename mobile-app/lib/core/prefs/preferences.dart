import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../network/api_client.dart';

typedef JsonMap = Map<String, Object?>;

/// How the app looks, moves, speaks and reminds. The same names and values as the web portal
/// (`web-admin/lib/prefs/preferences.ts`), because both save them in the account.
@immutable
class Preferences {
  const Preferences({
    this.preset = 'standard',
    this.theme = 'dark',
    this.font = 'normal',
    this.motion = 'full',
    this.vision = 'none',
    this.labels = false,
    this.simple = false,
    this.autoRead = false,
    this.rate = 0.9,
    this.medicines = true,
    this.appointments = true,
    this.emergency = true,
    this.quiet = false,
    this.quietFrom = '22:00',
    this.quietTo = '07:00',
  });

  /// Anything may be in storage or come from another version: keep what is understood.
  factory Preferences.read(Object? raw) {
    final JsonMap p = _map(raw);
    final JsonMap voice = _map(p['voice']);
    final JsonMap notify = _map(p['notify']);
    final JsonMap quiet = _map(notify['quiet']);
    const Preferences d = Preferences();
    String one(Object? v, Iterable<String> allowed, String other) => allowed.contains(v) ? v! as String : other;
    bool flag(Object? v, {bool other = false}) => v is bool ? v : other;
    String clock(Object? v, String other) =>
        v is String && RegExp(r'^([01]\d|2[0-3]):[0-5]\d$').hasMatch(v) ? v : other;
    final Object? rate = voice['rate'];
    return Preferences(
      preset: one(p['preset'], presets.keys, d.preset),
      theme: one(p['theme'], themes, d.theme),
      font: one(p['font'], fontScales.keys, d.font),
      motion: one(p['motion'], motions, d.motion),
      vision: one(p['vision'], visions, d.vision),
      labels: flag(p['labels']),
      simple: flag(p['simple']),
      autoRead: flag(voice['autoRead']),
      rate: rate is num && rate >= 0.5 && rate <= 1.5 ? rate.toDouble() : d.rate,
      medicines: flag(notify['medicines'], other: true),
      appointments: flag(notify['appointments'], other: true),
      emergency: flag(notify['emergency'], other: true),
      quiet: flag(quiet['on']),
      quietFrom: clock(quiet['from'], d.quietFrom),
      quietTo: clock(quiet['to'], d.quietTo),
    );
  }

  final String preset, theme, font, motion, vision, quietFrom, quietTo;
  final bool labels, simple, autoRead, medicines, appointments, emergency, quiet;
  final double rate;

  static const List<String> themes = <String>['dark', 'light', 'system', 'emergency', 'sunlight'];
  static const List<String> motions = <String>['full', 'subtle', 'reduced'];
  static const List<String> visions = <String>['none', 'deuteranopia', 'protanopia', 'tritanopia'];
  static const Map<String, double> fontScales = <String, double>{
    'small': 0.9,
    'normal': 1,
    'large': 1.15,
    'xl': 1.3,
    'xxl': 1.45,
  };

  /// One tap sets all of these. Language, theme and notifications stay as the person left them.
  static const Map<String, ({String font, String motion, bool helpful, bool autoRead, double rate})> presets =
      <String, ({String font, String motion, bool helpful, bool autoRead, double rate})>{
    'standard': (font: 'normal', motion: 'full', helpful: false, autoRead: false, rate: 0.9),
    'senior': (font: 'xl', motion: 'reduced', helpful: true, autoRead: true, rate: 0.75),
    'junior': (font: 'large', motion: 'subtle', helpful: true, autoRead: false, rate: 0.85),
  };

  double get scale => fontScales[font]!;
  bool get reduced => motion == 'reduced';

  Preferences withPreset(String name) {
    final ({String font, String motion, bool helpful, bool autoRead, double rate}) p = presets[name]!;
    return change(<String, Object?>{
      'preset': name,
      'font': p.font,
      'motion': p.motion,
      'labels': p.helpful,
      'simple': p.helpful,
      'voice': <String, Object?>{'autoRead': p.autoRead, 'rate': p.rate},
    });
  }

  /// [patch] has the shape of [toJson]; inner maps are merged.
  Preferences change(JsonMap patch) => Preferences.read(_merge(toJson(), patch));

  JsonMap toJson() => <String, Object?>{
        'preset': preset,
        'theme': theme,
        'font': font,
        'motion': motion,
        'vision': vision,
        'labels': labels,
        'simple': simple,
        'voice': <String, Object?>{'autoRead': autoRead, 'rate': rate},
        'notify': <String, Object?>{
          'medicines': medicines,
          'appointments': appointments,
          'emergency': emergency,
          'quiet': <String, Object?>{'on': quiet, 'from': quietFrom, 'to': quietTo},
        },
      };

  /// Quiet hours may pass midnight (22:00 to 07:00).
  bool isQuiet(String clock) {
    if (!quiet || quietFrom == quietTo) return false;
    final bool after = clock.compareTo(quietFrom) >= 0;
    final bool before = clock.compareTo(quietTo) < 0;
    return quietFrom.compareTo(quietTo) < 0 ? after && before : after || before;
  }
}

JsonMap _map(Object? raw) =>
    raw is Map ? raw.map((Object? k, Object? v) => MapEntry<String, Object?>('$k', v)) : <String, Object?>{};

JsonMap _merge(JsonMap base, JsonMap patch) => <String, Object?>{
      ...base,
      for (final MapEntry<String, Object?> e in patch.entries)
        e.key: e.value is Map ? _merge(_map(base[e.key]), _map(e.value)) : e.value,
    };

/// Saved on this device, and in the account while somebody is signed in.
class PreferencesController extends StateNotifier<Preferences> {
  PreferencesController([SharedPreferences? store])
      : _store = store,
        super(_load(store));

  static const String _slot = 'sh-prefs';
  final SharedPreferences? _store;
  Timer? _sending;
  ApiClient? _api;

  static Preferences _load(SharedPreferences? store) {
    try {
      return Preferences.read(jsonDecode(store?.getString(_slot) ?? '{}'));
    } catch (_) {
      return const Preferences();
    }
  }

  void change(JsonMap patch) => _set(state.change(patch));
  void choosePreset(String name) => _set(state.withPreset(name));

  void _set(Preferences next, {bool send = true}) {
    state = next;
    unawaited(_store?.setString(_slot, jsonEncode(next.toJson())));
    final ApiClient? api = _api;
    if (!send || api == null) return;
    _sending?.cancel();
    _sending = Timer(const Duration(milliseconds: 800), () {
      // Not saved in the account (no connection): this device still has it, the next change sends all of it.
      unawaited(api.putJson('/v1/me/preferences', body: next.toJson()).then<void>((_) {}, onError: (Object _) {}));
    });
  }

  /// After sign-in the account's own choices win; an account without any gets the ones of this device.
  Future<void> follow(ApiClient api) async {
    _api = api;
    try {
      final Object? saved = (await api.getJson('/v1/me/preferences'))['preferences'];
      if (!mounted) return;
      _set(saved == null ? state : Preferences.read(saved), send: saved == null);
    } catch (_) {
      // The choices of this device stay.
    }
  }

  void leave() {
    _sending?.cancel();
    _api = null;
  }

  @override
  void dispose() {
    _sending?.cancel();
    super.dispose();
  }
}

/// `main()` replaces this with the device's storage. Without it (tests) nothing is kept.
final sharedPreferencesProvider = Provider<SharedPreferences?>((Ref ref) => null);

final preferencesProvider = StateNotifierProvider<PreferencesController, Preferences>(
  (Ref ref) => PreferencesController(ref.watch(sharedPreferencesProvider)),
);
