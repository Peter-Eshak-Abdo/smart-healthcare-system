import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:smarthealth_mobile/core/network/answer_cache.dart';

void main() {
  late DateTime now;
  late AnswerCache cache;
  late int asked;

  setUp(() {
    now = DateTime(2027);
    asked = 0;
    cache = AnswerCache(now: () => now);
  });

  Future<Map<String, Object?>> ask(String path, {String user = 'mona', FutureOr<void> wait}) => cache.get(
        path,
        user: user,
        key: path,
        load: () async {
          asked += 1;
          final int n = asked;
          await wait;
          return <String, Object?>{'n': n, 'list': <Object?>[2, 1]};
        },
      );

  test('repeats an answer for a short time only', () async {
    expect((await ask('/v1/me'))['n'], 1);
    expect((await ask('/v1/me'))['n'], 1);
    now = now.add(const Duration(seconds: 16));
    expect((await ask('/v1/me'))['n'], 2);
  });

  test('asks once when two parts of a screen need the same', () async {
    final Completer<void> gate = Completer<void>();
    final Future<Map<String, Object?>> a = ask('/v1/me', wait: gate.future);
    final Future<Map<String, Object?>> b = ask('/v1/me', wait: gate.future);
    gate.complete();
    expect(((await a)['n'], (await b)['n']), (1, 1));
  });

  test('never repeats emergency data, free times, or the face check', () async {
    for (final String path in <String>[
      '/v1/emergency/sessions/1/profile',
      '/v1/doctors/1/slots',
      '/v1/biometric/challenge',
      '/v1/notifications/unread-count',
      '/v1/patients/me/emergency-card',
    ]) {
      asked = 0;
      await ask(path);
      await ask(path);
      expect(asked, 2, reason: path);
    }
  });

  test('another user never sees the answers of the one before', () async {
    await ask('/v1/me');
    expect((await ask('/v1/me', user: 'fatma'))['n'], 2);
    expect((await ask('/v1/me'))['n'], 3);
  });

  test('a change on the way makes the old answer unusable', () async {
    final Completer<void> gate = Completer<void>();
    final Future<Map<String, Object?>> old = ask('/v1/appointments', wait: gate.future);
    cache.forget();
    gate.complete();
    await old;
    expect((await ask('/v1/appointments'))['n'], 2);
  });

  test('a screen may change its copy, and an error is not kept', () async {
    ((await ask('/v1/me'))['list']! as List<Object?>).clear();
    expect((await ask('/v1/me'))['list'], <Object?>[2, 1]);
    cache.forget();
    await expectLater(
      cache.get('/v1/me', user: 'mona', key: '/v1/me', load: () async => throw StateError('offline')),
      throwsStateError,
    );
    expect((await ask('/v1/me'))['n'], 2);
  });
}
