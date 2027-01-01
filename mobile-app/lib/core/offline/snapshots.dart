import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:hive_ce/hive.dart';

/// Saved copies of the patient's own pages, in an encrypted box, shown when the service cannot answer.
class SnapshotStore {
  SnapshotStore(this._open);

  final Future<Box<String>> Function() _open;

  /// When the oldest copy on the screen was saved; null while everything is live.
  final ValueNotifier<DateTime?> shownSince = ValueNotifier<DateTime?>(null);

  static final List<RegExp> _kept = <RegExp>[
    RegExp(r'^/v1/me$'),
    RegExp(
      r'^/v1/patients/me/(critical-info|emergency-contacts|medication-schedules|adherence|access-grants|doses|'
      r'prescriptions|medical-history)$',
    ),
    RegExp(r'^/v1/(appointments|orders|payments|me/profile)$'),
    RegExp(r'^/v1/payments/[^/]+/receipt$'),
  ];

  static bool keeps(String path) => _kept.any((RegExp re) => re.hasMatch(path));

  static const String queue = 'dose-queue';
  static const String _prefix = 'snap ';

  Future<void> save(String key, Map<String, Object?> body) async {
    shownSince.value = null;
    try {
      final Box<String> box = await _open();
      await box.put(
        '$_prefix$key',
        jsonEncode(<String, Object?>{'at': DateTime.now().toUtc().toIso8601String(), 'body': body}),
      );
    } catch (_) {
      // No storage: the app works, only without a copy for later.
    }
  }

  Future<Map<String, Object?>?> read(String key) async {
    try {
      final Object? saved = jsonDecode((await _open()).get('$_prefix$key') ?? 'null');
      if (saved is! Map<String, Object?>) return null;
      final DateTime at = DateTime.parse(saved['at']! as String);
      final DateTime? shown = shownSince.value;
      shownSince.value = shown == null || at.isBefore(shown) ? at : shown;
      return (saved['body']! as Map<Object?, Object?>).cast<String, Object?>();
    } catch (_) {
      return null;
    }
  }

  /// Something the person is still working on, such as a cart. It has nothing to do with saved copies of answers.
  Future<void> keep(String name, Map<String, Object?>? body) async {
    try {
      final Box<String> box = await _open();
      await (body == null ? box.delete('keep $name') : box.put('keep $name', jsonEncode(body)));
    } catch (_) {
      // No storage: it lasts as long as the screen.
    }
  }

  Future<Map<String, Object?>?> kept(String name) async {
    try {
      return (jsonDecode((await _open()).get('keep $name') ?? 'null') as Map<Object?, Object?>?)?.cast<String, Object?>();
    } catch (_) {
      return null;
    }
  }

  Future<List<Map<String, Object?>>> queuedDoses() async {
    try {
      final Object? list = jsonDecode((await _open()).get(queue) ?? '[]');
      return (list! as List<Object?>).cast<Map<String, Object?>>();
    } catch (_) {
      return <Map<String, Object?>>[];
    }
  }

  static bool _same(Map<String, Object?> a, Map<String, Object?> b) =>
      a['schedule_id'] == b['schedule_id'] && a['due_at'] == b['due_at'];

  /// "Taken" pressed without internet. The newest answer for a dose wins.
  Future<void> queueDose(Map<String, Object?> dose) async {
    final List<Map<String, Object?>> rest = (await queuedDoses())..removeWhere((Map<String, Object?> d) => _same(d, dose));
    await (await _open()).put(queue, jsonEncode(<Object?>[...rest, dose]));
  }

  Future<void> unqueueDose(Map<String, Object?> dose) async {
    final List<Map<String, Object?>> rest = (await queuedDoses())
      ..removeWhere((Map<String, Object?> d) => _same(d, dose) && d['status'] == dose['status']);
    await (await _open()).put(queue, jsonEncode(rest));
  }
}
