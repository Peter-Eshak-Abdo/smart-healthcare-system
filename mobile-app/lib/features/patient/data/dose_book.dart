import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/offline/snapshots.dart';
import '../../../core/services/push_service.dart';
import '../../../core/prefs/preferences.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/reminders/plan.dart';
import '../../../core/reminders/reminder_service.dart';
import '../../../core/time/cairo_time.dart';
import '../../../l10n/app_localizations.dart';
import '../../notifications/notification_center.dart';
import 'patient_repository.dart';

@immutable
class DoseDay {
  const DoseDay({this.schedules = const <Json>[], this.doses = const <Json>[], this.adherence});

  final List<Json> schedules;

  /// Today's doses, with answers given on this device that the server has not received yet (`queued: true`).
  final List<Json> doses;
  final Json? adherence;

  int get taken => doses.where((Json d) => d['status'] == 'taken').length;

  /// The next dose that still waits for an answer and is not long past.
  Json? get next => doses.where((Json d) => d['status'] == 'due').firstOrNull;
}

/// Today's doses and the alarms that follow from them. Reading works without internet from the saved copy, and an
/// answer given without internet is kept and sent later.
class DoseBook extends StateNotifier<AsyncValue<DoseDay>> {
  DoseBook(this._repo, this._store, this._alarms, this._prefs, this._words, {this.onPlanned}) : super(const AsyncValue<DoseDay>.loading());

  final PatientRepository _repo;
  final SnapshotStore _store;
  final ReminderService _alarms;
  final Preferences Function() _prefs;
  final RingWords Function() _words;

  /// Called with the last moment that the alarms of this device cover, after a plan made from live data.
  final void Function(DateTime at, DateTime until)? onPlanned;
  DateTime? _liveAt;
  final Map<String, DateTime> _later = <String, DateTime>{};

  Map<String, DateTime> get later => Map<String, DateTime>.unmodifiable(_later);

  Future<void> load() async {
    final DateTime asked = DateTime.now();
    try {
      await _sendQueued();
      final List<Json> r = await Future.wait(<Future<Json>>[
        _repo.listMedicationSchedules(),
        _repo.listDoses(),
        _repo.adherence().catchError((Object _) => const <String, Object?>{}),
      ]);
      final List<Json> schedules = jsonList(r[0]['data']);
      final List<Json> doses = await _today(schedules, r[1]);
      if (!mounted) return;
      if (_store.shownSince.value == null) _liveAt = asked;
      state = AsyncValue<DoseDay>.data(DoseDay(
        schedules: schedules,
        doses: doses,
        adherence: r[2]['days'] == null ? null : r[2],
      ));
      unawaited(replan());
    } catch (e, at) {
      if (mounted) state = AsyncValue<DoseDay>.error(e, at);
    }
  }

  /// The saved copy may be from yesterday; then today's doses are worked out from the plan.
  Future<List<Json>> _today(List<Json> schedules, Json answer) async {
    final String today = isoDate(toCairo(DateTime.now()));
    final bool stale = _store.shownSince.value != null && answer['date'] != today;
    final List<Json> doses = stale
        ? dosesOnDay(schedules, today).map((PlannedDose d) => d.toDose()).toList()
        : jsonList(answer['data']);
    for (final Json q in await _store.queuedDoses()) {
      for (int i = 0; i < doses.length; i++) {
        if (_same(doses[i], q)) doses[i] = <String, Object?>{...doses[i], 'status': q['status'] ?? 'due', 'queued': true};
      }
    }
    return doses;
  }

  static bool _same(Json a, Json b) =>
      a['schedule_id'] == b['schedule_id'] && DateTime.tryParse('${a['due_at']}') == DateTime.tryParse('${b['due_at']}');

  Future<void> _sendQueued() async {
    for (final Json q in await _store.queuedDoses()) {
      try {
        await _send(q);
      } on ApiException catch (e) {
        // The server refused it (the plan was changed meanwhile): drop it. No connection: keep the rest.
        if (e.statusCode < 400 || e.statusCode >= 500 || e.statusCode == 401 || e.statusCode == 429) return;
      }
      await _store.unqueueDose(q);
    }
  }

  Future<void> _send(Json dose) =>
      _repo.recordDose(scheduleId: '${dose['schedule_id']}', dueAt: '${dose['due_at']}', status: dose['status'] as String?);

  /// [status] is `taken`, `skipped`, or null to take an answer back.
  Future<void> answer(String scheduleId, String dueAt, String? status) async {
    final Json dose = <String, Object?>{'schedule_id': scheduleId, 'due_at': dueAt, 'status': status};
    try {
      await _send(dose);
    } on ApiException catch (e) {
      if (!e.isOffline && e.statusCode < 500 && e.statusCode != 429) rethrow;
      await _store.queueDose(dose);
    }
    _later.remove(doseKey(scheduleId, DateTime.parse(dueAt)));
    await load();
  }

  /// Rings again after the minutes chosen for this medicine. The server is told too, for the person's other devices.
  Future<DateTime> snooze(String scheduleId, String dueAt) async {
    final Json? plan = state.value?.schedules.where((Json s) => s['id'] == scheduleId).firstOrNull;
    final int minutes = (plan?['snooze_minutes'] as num?)?.toInt() ?? 10;
    final DateTime until = DateTime.now().add(Duration(minutes: minutes));
    _later[doseKey(scheduleId, DateTime.parse(dueAt))] = until;
    unawaited(_repo.snoozeDose(scheduleId: scheduleId, dueAt: dueAt).then<void>((_) {}, onError: (Object _) {}));
    await replan();
    if (mounted) state = state;
    return until;
  }

  Future<void> change(String id, Json patch) async {
    await _repo.updateMedicationSchedule(id, patch);
    await load();
  }

  Future<void> remove(String id) async {
    await _repo.deleteMedicationSchedule(id);
    await load();
  }

  Future<void> replan() async {
    final DoseDay? day = state.value;
    if (day == null) return;
    final DateTime now = DateTime.now();
    final List<Ring> rings = upcomingRings(day.schedules, day.doses, now, later: _later);
    final int set = await _alarms.plan(rings, _prefs(), _words());
    final DateTime? live = _liveAt;
    if (live == null || set == 0 || set < rings.length) return;
    // A full list may have been cut short: it covers only the time up to its last alarm.
    onPlanned?.call(live, rings.length < mostRings ? now.add(const Duration(days: planDays)) : rings.last.at);
  }
}

final doseBookProvider = StateNotifierProvider<DoseBook, AsyncValue<DoseDay>>((Ref ref) {
  final DoseBook book = DoseBook(
    ref.watch(patientRepositoryProvider),
    ref.watch(snapshotStoreProvider),
    ref.watch(reminderServiceProvider),
    () => ref.read(preferencesProvider),
    () {
      final AppLocalizations l = lookupAppLocalizations(ref.read(localeProvider));
      return (title: l.medAlertTitle, body: (String name, String dose) => l.medAlertBody(dose, name), taken: l.medTaken, later: l.medSnooze, channel: l.medChannel);
    },
    onPlanned: (DateTime at, DateTime until) => unawaited(
      linkPushDevice(ref.read(apiClientProvider), ref.read(pushServiceProvider), planned: (at: at, until: until)),
    ),
  );
  ref
    ..listen(
      preferencesProvider.select((Preferences p) => '${p.medicines} ${p.quiet} ${p.quietFrom} ${p.quietTo}'),
      (_, _) => unawaited(book.replan()),
    )
    ..listen(localeProvider, (_, _) => unawaited(book.replan()));
  return book;
});
