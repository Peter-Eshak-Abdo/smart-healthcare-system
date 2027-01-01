import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive_ce/hive.dart';
import 'package:smarthealth_mobile/core/network/api_client.dart';
import 'package:smarthealth_mobile/core/network/api_exception.dart';
import 'package:smarthealth_mobile/core/offline/offline_assistant.dart';
import 'package:smarthealth_mobile/core/offline/snapshots.dart';
import 'package:smarthealth_mobile/core/prefs/preferences.dart';
import 'package:smarthealth_mobile/core/reminders/plan.dart';
import 'package:smarthealth_mobile/core/reminders/reminder_service.dart';
import 'package:smarthealth_mobile/core/security/encrypted_storage.dart';
import 'package:smarthealth_mobile/core/time/cairo_time.dart';
import 'package:smarthealth_mobile/features/patient/data/dose_book.dart';
import 'package:smarthealth_mobile/features/patient/data/patient_repository.dart';

Map<String, Object?> _read(String file) => jsonDecode(File(file).readAsStringSync()) as Map<String, Object?>;

/// Answers what [reply] says; null is "no connection".
class _Net implements HttpClientAdapter {
  (int, Object)? Function(RequestOptions) reply = (_) => (200, <String, Object?>{});
  final List<RequestOptions> calls = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    calls.add(o);
    final (int, Object)? r = reply(o);
    if (r == null) throw const SocketException('no network');
    return ResponseBody.fromString(jsonEncode(r.$2), r.$1, headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>['application/json'],
    });
  }

  @override
  void close({bool force = false}) {}
}

class _Alarms extends ReminderService {
  List<Ring> rings = <Ring>[];

  @override
  Future<int> plan(List<Ring> rings, Preferences prefs, RingWords words) async {
    this.rings = rings;
    return rings.length;
  }
}

const RingWords _words = (title: 't', body: _body, taken: 'taken', later: 'later', channel: 'c');
String _body(Object name, Object dose) => '$name $dose';

void main() {
  late Box<String> box;
  late _Net net;
  late SnapshotStore store;
  late ApiClient api;
  Future<bool> Function() connection = () async => false;

  setUp(() async {
    box = await Hive.openBox<String>('snap-test', bytes: Uint8List(0));
    await box.clear();
    net = _Net();
    store = SnapshotStore(() async => box);
    api = ApiClient(
      baseUrl: 'http://stub',
      tokenProvider: () async => 't',
      localeProvider: () => 'ar',
      dio: Dio(BaseOptions(baseUrl: 'http://stub'))..httpClientAdapter = net,
      snapshots: store,
      waitForConnection: () => connection(),
      retryAfter: const <Duration>[Duration.zero, Duration.zero],
    );
  });

  group('the assistant without internet gives the answers of the server', () {
    final OfflineAssistant bot = OfflineAssistant(_read('assets/offline/kit.json'));
    final Map<String, Object?> cases = _read('../packages/offline-kit/cases.json');
    List<Map<String, Object?>> of(String k) => (cases[k]! as List<Object?>).cast<Map<String, Object?>>();

    test('red flags', () {
      for (final Map<String, Object?> c in of('redFlags')) {
        final OfflineAnswer a = bot.answer('${c['text']}');
        expect(a.rules, c['rules'], reason: '${c['text']}');
        if (c['level'] != null) expect(a.kind, c['level'], reason: '${c['text']}');
      }
    });

    test('topics and medicines', () {
      for (final Map<String, Object?> c in of('topics')) {
        final OfflineAnswer a = bot.answer('${c['text']}');
        expect(a.topic, c['topic'], reason: '${c['text']}');
        if (c['topic'] != null) expect(a.steps.length, greaterThan(2));
      }
      for (final Map<String, Object?> c in of('medicines')) {
        final List<String> found = bot.answer('${c['text']}').medicines;
        if (c['brand'] == null) {
          expect(found, isEmpty, reason: '${c['text']}');
        } else {
          expect(found.first, startsWith('${c['brand']}'));
        }
      }
    });

    test('joins signs from several messages, and gives the helpline in a crisis', () {
      expect(bot.answer('وعرقان ودراعي منمل', earlier: <String>['عندي وجع في صدري']).kind, 'emergency');
      final OfflineAnswer crisis = bot.answer('عايز أموت');
      expect(crisis.crisis, isTrue);
      expect(crisis.text, contains('08008880700'));
    });
  });

  group('saved copies', () {
    const String info = '/v1/patients/me/critical-info';

    test('the last good answer is shown when the database limit is used up, without retries', () async {
      net.reply = (_) => (200, <String, Object?>{'blood_type': 'O-'});
      await api.getJson(info);
      expect(store.shownSince.value, isNull);

      net
        ..reply = ((_) => (503, <String, Object?>{'code': 'UNAVAILABLE', 'detail': 'database_quota_exceeded'}))
        ..calls.clear();
      final ApiClient later = ApiClient(
        baseUrl: 'http://stub',
        tokenProvider: () async => 't',
        localeProvider: () => 'ar',
        dio: Dio(BaseOptions(baseUrl: 'http://stub'))..httpClientAdapter = net,
        snapshots: store,
      );
      expect((await later.getJson(info))['blood_type'], 'O-');
      expect(net.calls, hasLength(1));
      expect(store.shownSince.value, isNotNull);

      net.reply = (_) => (200, <String, Object?>{'blood_type': 'A+'});
      expect((await later.getJson(info))['blood_type'], 'A+');
      await Future<void>.delayed(Duration.zero);
      expect(store.shownSince.value, isNull, reason: 'live again');
    });

    test('a short problem is tried again; a refusal never shows an old copy', () async {
      int left = 2;
      net.reply = (_) => left-- > 0 ? (502, <String, Object?>{}) : (200, <String, Object?>{'ok': true});
      expect((await api.getJson(info))['ok'], true);
      expect(net.calls, hasLength(3));

      net.reply = (_) => (403, <String, Object?>{'code': 'FORBIDDEN'});
      await expectLater(
        ApiClient(
          baseUrl: 'http://stub',
          tokenProvider: () async => 'other',
          localeProvider: () => 'ar',
          dio: Dio(BaseOptions(baseUrl: 'http://stub'))..httpClientAdapter = net,
          snapshots: store,
        ).getJson(info),
        throwsA(isA<ApiException>()),
      );
    });

    test('emergency files of other people are never kept', () {
      expect(SnapshotStore.keeps('/v1/emergency/sessions/1/profile'), isFalse);
      expect(SnapshotStore.keeps('/v1/patients/abc/critical-info'), isFalse);
    });
  });

  test('booking without internet waits for the connection and is then sent once', () async {
    bool online = false;
    net.reply = (_) => online ? (201, <String, Object?>{'id': 'a1'}) : null;
    connection = () async => online = true;
    expect((await api.postJson('/v1/appointments', idempotencyKey: 'k'))['id'], 'a1');
    expect(net.calls.map((RequestOptions o) => o.headers['Idempotency-Key']).toSet(), <String>{'k'});

    online = false;
    connection = () async => false;
    await expectLater(api.postJson('/v1/appointments'), throwsA(isA<ApiException>()));
  });

  group('medicine plan', () {
    Map<String, Object?> plan({List<String> times = const <String>['09:00'], String start = '2027-01-01', bool remind = true, int every = 1}) =>
        <String, Object?>{
          'id': 's1', 'name': 'Concor', 'dose': '1', 'active': true, 'remind': remind, //
          'start_date': start, 'end_date': null, 'times': times, 'every_days': every, 'snooze_minutes': 15,
        };

    test('follows Cairo clocks in winter and summer', () {
      expect(dosesOnDay(<PlanJson>[plan()], '2027-01-05').single.dueAt, DateTime.utc(2027, 1, 5, 7));
      expect(dosesOnDay(<PlanJson>[plan()], '2027-07-05').single.dueAt, DateTime.utc(2027, 7, 5, 6));
      expect(dosesOnDay(<PlanJson>[plan(every: 2)], '2027-01-02'), isEmpty);
    });

    test('rings for what is ahead: not for taken doses or reminders that are off, again after "later"', () {
      final DateTime now = DateTime.utc(2027, 1, 5, 6);
      final List<PlanJson> plans = <PlanJson>[plan(times: <String>['09:00', '21:00'])];
      final List<Ring> all = upcomingRings(plans, const <PlanJson>[], now, days: 2);
      expect(all.map((Ring r) => r.at.hour), <int>[7, 19, 7, 19]);
      final List<PlanJson> taken = <PlanJson>[
        <String, Object?>{'schedule_id': 's1', 'due_at': '2027-01-05T07:00:00.000Z', 'status': 'taken'},
      ];
      expect(upcomingRings(plans, taken, now, days: 2), hasLength(3));
      expect(upcomingRings(<PlanJson>[plan(remind: false)], const <PlanJson>[], now), isEmpty);
      expect(upcomingRings(plans, const <PlanJson>[], now).length, 28);

      final DateTime put = DateTime.utc(2027, 1, 5, 7, 15);
      final List<Ring> again = upcomingRings(plans, const <PlanJson>[], DateTime.utc(2027, 1, 5, 7, 1),
          later: <String, DateTime>{doseKey('s1', DateTime.utc(2027, 1, 5, 7)): put}, days: 1);
      expect(again.first.at, put);
    });

    test('ready-made times', () {
      expect(timesOfPlan('every8', '08:00'), <String>['00:00', '08:00', '16:00']);
      expect(planOf(<String>['21:00', '09:00']), 'every12');
      expect(planOf(<String>['09:00', '10:30']), isNull);
    });
  });

  test('"taken" without internet is kept, shown at once, and sent later', () async {
    final String today = isoDate(toCairo(DateTime.now()));
    final DateTime due = cairoToUtc(today, '23:58')!;
    final List<Object?> sent = <Object?>[];
    bool online = true;
    net.reply = (RequestOptions o) {
      if (!online) return null;
      if (o.method == 'PUT' && o.path.endsWith('/doses')) sent.add(o.data);
      return (
        200,
        switch (o.path) {
          '/v1/patients/me/medication-schedules' => <String, Object?>{
              'data': <Object?>[
                <String, Object?>{
                  'id': 's1', 'name': 'Concor', 'dose': '1', 'active': true, 'remind': true, //
                  'start_date': '2027-01-01', 'end_date': null, 'times': <String>['23:58'], 'snooze_minutes': 5,
                },
              ],
            },
          '/v1/patients/me/doses' => <String, Object?>{
              'date': today,
              'data': <Object?>[
                <String, Object?>{
                  'schedule_id': 's1', 'name': 'Concor', 'dose': '1', 'due_at': due.toIso8601String(), //
                  'status': sent.isEmpty ? 'due' : 'taken',
                },
              ],
            },
          _ => <String, Object?>{},
        },
      );
    };
    final _Alarms alarms = _Alarms();
    final DoseBook book = DoseBook(PatientRepository(api: api, encryptedStorage: EncryptedStorage()), store, alarms, () => const Preferences(), () => _words);
    addTearDown(book.dispose);
    await book.load();
    await pumpEventQueue();
    expect(alarms.rings, isNotEmpty);
    final int before = alarms.rings.length;

    online = false;
    await book.answer('s1', due.toIso8601String(), 'taken');
    await pumpEventQueue();
    expect(book.state.value!.taken, 1);
    expect(book.state.value!.doses.single['queued'], true);
    expect(alarms.rings.length, lessThanOrEqualTo(before));
    expect(sent, isEmpty);

    online = true;
    await book.load();
    expect((sent.single! as Map<Object?, Object?>)['status'], 'taken');
    expect(await store.queuedDoses(), isEmpty);
    expect(book.state.value!.doses.single['queued'], isNull);
  });
}
