import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/core/network/api_client.dart';
import 'package:smarthealth_mobile/core/offline/snapshots.dart';
import 'package:smarthealth_mobile/core/providers/app_providers.dart';
import 'package:smarthealth_mobile/core/theme/app_theme.dart';
import 'package:smarthealth_mobile/core/time/cairo_time.dart';
import 'package:smarthealth_mobile/features/patient/presentation/appointments_screen.dart';
import 'package:smarthealth_mobile/features/patient/presentation/medicines_screen.dart';
import 'package:smarthealth_mobile/l10n/app_localizations.dart';

typedef _Json = Map<String, Object?>;

const _Json _doctor = <String, Object?>{
  'id': 'doc1',
  'full_name': 'د. نادية حسن',
  'specialty': <String, Object?>{
    'code': 'cardio',
    'name': <String, Object?>{'ar': 'قلب', 'en': 'Cardiology'},
  },
  'facility': <String, Object?>{'id': 'f1', 'name': 'عيادة النيل', 'address': null},
  'governorate': 'القاهرة',
  'fee_egp': 350,
  'slot_minutes': 20,
};

class _Api implements HttpClientAdapter {
  _Json right = <String, Object?>{'eligible': false, 'reason': 'no_exam', 'lastExamDate': null, 'validUntil': null, 'remainingDays': 0, 'alreadyUsed': false, 'windowDays': 14};
  final List<RequestOptions> calls = <RequestOptions>[];
  final List<_Json> appointments = <_Json>[];
  bool slotTaken = false;
  String? doseStatus;

  List<RequestOptions> sent(String method, String path) =>
      calls.where((RequestOptions o) => o.method == method && o.path == path).toList();

  _Json appointment(String status, {int? queue, int? ahead}) => <String, Object?>{
        'id': 'a1',
        'status': status,
        'starts_at': DateTime.now().toUtc().toIso8601String(),
        'ends_at': DateTime.now().toUtc().toIso8601String(),
        'doctor': <String, Object?>{'id': 'doc1', 'full_name': 'د. نادية حسن', 'specialty_code': 'cardio'},
        'facility': <String, Object?>{'name': 'عيادة النيل', 'address': null},
        'fee_egp': 350,
        'queue_number': queue,
        'ahead_of_you': ahead,
      };

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    calls.add(o);
    final String key = '${o.method} ${o.path}';
    if (key == 'POST /v1/appointments' && slotTaken) {
      return _reply(<String, Object?>{'code': 'APPT_SLOT_TAKEN', 'detail': 'slot_taken', 'status': 409}, 409);
    }
    if (key == 'POST /v1/appointments') {
      appointments.add(appointment('booked'));
      return _reply(appointments.last, 201);
    }
    if (key == 'POST /v1/appointments/a1/check-in') {
      appointments
        ..clear()
        ..add(appointment('checked_in', queue: 4, ahead: 2));
      return _reply(appointments.last);
    }
    if (key == 'PUT /v1/patients/me/doses') {
      doseStatus = (o.data as Map<Object?, Object?>)['status'] as String?;
      return ResponseBody.fromString('', 204);
    }
    return _reply(switch (key) {
      'GET /v1/appointments' => <String, Object?>{'data': appointments},
      'GET /v1/doctors' => <String, Object?>{
          'data': <_Json>[_doctor],
          'facets': <String, Object?>{
            'specialties': <Object?>[_doctor['specialty']],
            'governorates': <String>['القاهرة'],
          },
        },
      'GET /v1/doctors/doc1/slots' => <String, Object?>{
          'doctor': _doctor,
          'days': <_Json>[
            <String, Object?>{
              'date': '2027-01-05',
              'slots': <String>['2027-01-05T15:00:00.000Z'],
            },
            <String, Object?>{
              'date': '2027-01-12',
              'slots': <String>['2027-01-12T15:00:00.000Z'],
            },
          ],
          'visit_types': <_Json>[
            <String, Object?>{'type': 'new', 'fee_egp': 400, 'minutes': 20, 'available': true},
            <String, Object?>{'type': 'follow_up', 'fee_egp': 150, 'minutes': 10, 'available': right['eligible']},
          ],
          'follow_up': right,
        },
      'GET /v1/patients/me/doses' => <String, Object?>{
          'date': '2027-01-05',
          'data': <_Json>[
            <String, Object?>{
              'schedule_id': 's1',
              'name': 'Glucophage',
              'dose': 'قرص بعد الأكل',
              'due_at': '2027-01-05T07:00:00.000Z',
              'status': doseStatus ?? 'due',
            },
          ],
        },
      'GET /v1/patients/me/medication-schedules' => <String, Object?>{'data': <_Json>[]},
      'GET /v1/ref/drugs' => <String, Object?>{
          'prices_as_of': '2026-06-20',
          'data': <_Json>[
            <String, Object?>{
              'id': o.queryParameters.containsKey('equivalent_to') ? 'd2' : 'd1',
              'brand_name': o.queryParameters.containsKey('equivalent_to') ? 'Cidophage' : 'Glucophage',
              'brand_name_ar': o.queryParameters.containsKey('equivalent_to') ? 'سيدوفاج' : 'جلوكوفاج',
              'generic_name': 'metformin',
              'requires_prescription': true,
              'price_egp': o.queryParameters.containsKey('equivalent_to') ? null : 72.5,
              'on_market': true,
            },
          ],
        },
      _ => <String, Object?>{},
    });
  }

  ResponseBody _reply(Object body, [int status = 200]) => ResponseBody.fromString(jsonEncode(body), status,
      headers: <String, List<String>>{Headers.contentTypeHeader: <String>['application/json']});

  @override
  void close({bool force = false}) {}
}

Future<void> _open(WidgetTester t, _Api api, Widget screen, {String lang = 'ar', double width = 360}) async {
  await t.binding.setSurfaceSize(Size(width, 2400));
  addTearDown(() => t.binding.setSurfaceSize(null));
  await t.pumpWidget(ProviderScope(
    overrides: <Override>[
      snapshotStoreProvider.overrideWithValue(SnapshotStore(() async => throw StateError('no storage'))),
      apiClientProvider.overrideWithValue(ApiClient(
        baseUrl: 'http://stub',
        tokenProvider: () async => 't',
        localeProvider: () => lang,
        dio: Dio(BaseOptions(baseUrl: 'http://stub'))..httpClientAdapter = api,
      )),
    ],
    child: MaterialApp(
      theme: AppTheme.build(ShThemeMode.dark),
      locale: Locale(lang),
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: <LocalizationsDelegate<dynamic>>[
        AppLocalizations.delegate,
        ...GlobalMaterialLocalizations.delegates,
      ],
      home: screen,
    ),
  ));
  await t.pumpAndSettle();
}

Future<void> _tap(WidgetTester t, String key) async {
  await t.tap(find.byKey(Key(key)));
  await t.pumpAndSettle();
}

void main() {
  test('Cairo time follows Egyptian summer time', () {
    String at(String iso) => toCairo(DateTime.parse(iso)).toIso8601String().substring(0, 16);
    expect(at('2026-12-29T10:00:00Z'), '2026-12-29T12:00');
    expect(at('2026-07-01T10:00:00Z'), '2026-07-01T13:00');
    // Starts Friday 24 April 2026 at 00:00, ends when Thursday 29 October 2026 is over.
    expect(at('2026-04-23T21:59:00Z'), '2026-04-23T23:59');
    expect(at('2026-04-23T22:00:00Z'), '2026-04-24T01:00');
    expect(at('2026-10-29T20:59:00Z'), '2026-10-29T23:59');
    expect(at('2026-10-29T21:00:00Z'), '2026-10-29T23:00');
  });

  testWidgets('books a time with an idempotency key, then checks in and sees the queue', (WidgetTester t) async {
    final _Api api = _Api();
    await _open(t, api, const AppointmentsScreen());

    await _tap(t, 'pick-doctor-doc1');
    await _tap(t, 'slot-2027-01-05T15:00:00.000Z');
    await _tap(t, 'share-record');
    await _tap(t, 'confirm-booking');

    final RequestOptions booking = api.sent('POST', '/v1/appointments').single;
    expect(booking.data, <String, Object?>{
      'doctor_id': 'doc1',
      'starts_at': '2027-01-05T15:00:00.000Z',
      'share_record': true,
    });
    expect('${booking.headers['Idempotency-Key']}', hasLength(36));

    await _tap(t, 'check-in-a1');
    expect(find.text('رقمك 4 · قدامك اتنين'), findsOneWidget);
    // The list polls while someone waits; leaving the screen must stop it.
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('sharing the record is off by default, and a taken time is explained', (WidgetTester t) async {
    final _Api api = _Api()..slotTaken = true;
    await _open(t, api, const AppointmentsScreen(), lang: 'en');

    await _tap(t, 'pick-doctor-doc1');
    await _tap(t, 'slot-2027-01-05T15:00:00.000Z');
    await _tap(t, 'confirm-booking');

    expect((api.sent('POST', '/v1/appointments').single.data as Map<Object?, Object?>)['share_record'], false);
    expect(find.text('Someone else just booked this time. Choose another one.'), findsOneWidget);
    // Free times are read again and nothing stays selected.
    expect(api.sent('GET', '/v1/doctors/doc1/slots'), hasLength(2));
    expect(find.byKey(const Key('confirm-booking')), findsNothing);
  });

  testWidgets('a follow-up is off without a recent visit and leads to a new visit', (WidgetTester t) async {
    final _Api api = _Api();
    await _open(t, api, const AppointmentsScreen());
    await _tap(t, 'pick-doctor-doc1');
    expect(t.widget<ChoiceChip>(find.byKey(const Key('kind-follow_up'))).onSelected, isNull);
    expect(find.textContaining('خلال آخر 14 يوم'), findsOneWidget);
    await _tap(t, 'book-exam-instead');
    expect(t.widget<ChoiceChip>(find.byKey(const Key('kind-new'))).selected, isTrue);
  });

  testWidgets('a follow-up shows its last day and no later time', (WidgetTester t) async {
    final _Api api = _Api()
      ..right = <String, Object?>{'eligible': true, 'reason': null, 'lastExamDate': '2027-01-02', 'validUntil': '2027-01-08', 'remainingDays': 6, 'alreadyUsed': false, 'windowDays': 14};
    await _open(t, api, const AppointmentsScreen(), lang: 'en');
    await _tap(t, 'pick-doctor-doc1');
    expect(find.textContaining('8 January 2027 (6 days left'), findsOneWidget);
    expect(find.byKey(const Key('slot-2027-01-12T15:00:00.000Z')), findsOneWidget);
    await _tap(t, 'kind-follow_up');
    expect(find.byKey(const Key('slot-2027-01-12T15:00:00.000Z')), findsNothing);
    await _tap(t, 'slot-2027-01-05T15:00:00.000Z');
    await _tap(t, 'confirm-booking');
    expect(api.sent('POST', '/v1/appointments').single.data, containsPair('visit_type', 'follow_up'));
  });

  testWidgets('cancelling asks first', (WidgetTester t) async {
    final _Api api = _Api();
    api.appointments.add(api.appointment('booked'));
    await _open(t, api, const AppointmentsScreen());

    await _tap(t, 'cancel-a1');
    expect(api.sent('POST', '/v1/appointments/a1/cancel'), isEmpty);
    await _tap(t, 'cancel-confirm');
    expect(api.sent('POST', '/v1/appointments/a1/cancel'), hasLength(1));
  });

  testWidgets('a dose is recorded on the server and can be taken back', (WidgetTester t) async {
    final _Api api = _Api();
    await _open(t, api, const MedicinesScreen());
    expect(find.textContaining('9:00'), findsOneWidget); // 07:00Z is 09:00 in Cairo in winter

    await _tap(t, 'taken-s1|2027-01-05T07:00:00.000Z');
    expect(api.doseStatus, 'taken');
    expect(find.text('اتاخدت'), findsOneWidget);

    await t.tap(find.text('تراجع'));
    await t.pumpAndSettle();
    expect(api.doseStatus, isNull);
  });

  testWidgets('prices show their date, and an unknown price is not shown as zero', (WidgetTester t) async {
    final _Api api = _Api();
    await _open(t, api, const MedicinesScreen(), lang: 'en');

    await t.enterText(find.byKey(const Key('drug-query')), 'gluco');
    await t.pump(const Duration(milliseconds: 400));
    await t.pumpAndSettle();
    expect(api.sent('GET', '/v1/ref/drugs').single.queryParameters, <String, Object?>{'query': 'gluco', 'limit': 10});
    expect(find.text('72.5 EGP'), findsOneWidget);
    expect(find.textContaining('20 June 2026'), findsOneWidget);

    await _tap(t, 'alternatives-d1');
    expect(find.text('• Cidophage: Price not known'), findsOneWidget);
  });

  testWidgets('a reminder needs a name and a dose', (WidgetTester t) async {
    final _Api api = _Api();
    await _open(t, api, const MedicinesScreen(), lang: 'en');
    await _tap(t, 'reminder-add');
    FilledButton save() => t.widget<FilledButton>(find.byKey(const Key('reminder-save')));
    expect(save().onPressed, isNull);
    await t.enterText(find.byKey(const Key('reminder-name')), 'Concor 5');
    await t.enterText(find.byKey(const Key('reminder-dose')), '1 tablet');
    await t.pump();
    await _tap(t, 'reminder-save');
    expect(api.sent('POST', '/v1/patients/me/medication-schedules').single.data, <String, Object?>{
      'name': 'Concor 5',
      'dose': '1 tablet',
      'times': <String>['09:00'],
    });
  });
}
