import '../time/cairo_time.dart';

typedef PlanJson = Map<String, Object?>;

const int planDays = 14;
const int mostRings = 60; // iPhones keep 64

class PlannedDose {
  const PlannedDose({
    required this.scheduleId,
    required this.name,
    required this.dose,
    required this.dueAt,
    this.remind = true,
    this.snoozeMinutes = 10,
  });

  final String scheduleId;
  final String name;
  final String dose;
  final DateTime dueAt;
  final bool remind;
  final int snoozeMinutes;

  String get key => doseKey(scheduleId, dueAt);

  PlanJson toDose() => <String, Object?>{
        'schedule_id': scheduleId,
        'name': name,
        'dose': dose,
        'due_at': dueAt.toIso8601String(),
        'status': 'due',
      };
}

String doseKey(String scheduleId, DateTime dueAt) => '$scheduleId|${dueAt.toUtc().toIso8601String()}';

/// The instant when Cairo clocks show [date] [time], or null when the spring change skips that time.
DateTime? cairoToUtc(String date, String time) {
  final DateTime wall = DateTime.parse('${date}T$time:00Z');
  for (final int offset in const <int>[2, 3]) {
    final DateTime at = wall.subtract(Duration(hours: offset));
    if (toCairo(at) == wall) return at;
  }
  return null;
}

/// The doses of one Cairo day, worked out on this device from the saved plan (the same rule as the API).
List<PlannedDose> dosesOnDay(Iterable<PlanJson> schedules, String day) {
  final DateTime date = DateTime.parse('${day}T00:00:00Z');
  final List<PlannedDose> doses = <PlannedDose>[];
  for (final PlanJson s in schedules) {
    final String? start = s['start_date'] as String?;
    final String? end = s['end_date'] as String?;
    if (s['active'] != true || start == null || day.compareTo(start) < 0) continue;
    if (end != null && day.compareTo(end) > 0) continue;
    final int every = (s['every_days'] as num?)?.toInt() ?? 1;
    if (date.difference(DateTime.parse('${start}T00:00:00Z')).inDays % every != 0) continue;
    for (final Object? time in s['times'] as List<Object?>? ?? const <Object?>[]) {
      final DateTime? due = cairoToUtc(day, '$time');
      if (due == null) continue;
      doses.add(PlannedDose(
        scheduleId: '${s['id']}',
        name: '${s['name']}',
        dose: '${s['dose']}',
        dueAt: due,
        remind: s['remind'] != false,
        snoozeMinutes: (s['snooze_minutes'] as num?)?.toInt() ?? 10,
      ));
    }
  }
  return doses..sort((PlannedDose a, PlannedDose b) => a.dueAt.compareTo(b.dueAt));
}

/// A time to ring: the dose, and the moment (the dose time, or later when the person asked for that).
typedef Ring = ({PlannedDose dose, DateTime at});

/// What to ring for in the coming [days]: reminders that are on, not answered yet, plus the ones put off.
/// [answers] are today's doses from the API or the saved copy.
List<Ring> upcomingRings(
  Iterable<PlanJson> schedules,
  Iterable<PlanJson> answers,
  DateTime now, {
  Map<String, DateTime> later = const <String, DateTime>{},
  int days = planDays,
  int most = mostRings,
}) {
  final Map<String, PlanJson> byKey = <String, PlanJson>{
    for (final PlanJson a in answers) doseKey('${a['schedule_id']}', DateTime.parse('${a['due_at']}')): a,
  };
  final List<Ring> rings = <Ring>[];
  final DateTime today = toCairo(now);
  // From yesterday: a dose of 23:50 may have been put off until after midnight.
  for (int i = -1; i < days; i++) {
    final String day = isoDate(DateTime.utc(today.year, today.month, today.day + i));
    for (final PlannedDose d in dosesOnDay(schedules, day)) {
      final PlanJson? answer = byKey[d.key];
      if (answer?['status'] == 'taken' || answer?['status'] == 'skipped') continue;
      final DateTime? again = later[d.key] ?? DateTime.tryParse('${answer?['snoozed_until']}');
      if (again != null && again.isAfter(now)) rings.add((dose: d, at: again));
      if (d.remind && d.dueAt.isAfter(now)) rings.add((dose: d, at: d.dueAt));
    }
  }
  rings.sort((Ring a, Ring b) => a.at.compareTo(b.at));
  return rings.take(most).toList();
}

String clockAfter(String time, int minutes) {
  final List<int> p = time.split(':').map(int.parse).toList();
  final int at = (p[0] * 60 + p[1] + minutes) % 1440;
  return '${(at ~/ 60).toString().padLeft(2, '0')}:${(at % 60).toString().padLeft(2, '0')}';
}

/// Ready-made plans, counted from the first time so that "every 8 hours" keeps the hour the person likes.
const Map<String, List<int>> timePlans = <String, List<int>>{
  'daily': <int>[0],
  'every12': <int>[0, 720],
  'every8': <int>[0, 480, 960],
};

List<String> timesOfPlan(String plan, String first) =>
    timePlans[plan]!.map((int m) => clockAfter(first, m)).toList()..sort();

/// The ready-made plan that these times follow, or null for the person's own times.
String? planOf(List<String> times) {
  if (times.isEmpty) return null;
  final List<String> sorted = <String>[...times]..sort();
  for (final String plan in timePlans.keys) {
    if (timesOfPlan(plan, sorted.first).join() == sorted.join()) return plan;
  }
  return null;
}
