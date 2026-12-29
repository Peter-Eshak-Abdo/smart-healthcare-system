/// Clinic and dose times are Cairo times, wherever the phone is. Egypt has summer time (UTC+3) from
/// the last Friday of April to the end of the last Thursday of October, and UTC+2 otherwise.
DateTime toCairo(DateTime instant) {
  final DateTime utc = instant.toUtc();
  final DateTime summer = _lastWeekday(utc.year, DateTime.april, DateTime.friday).subtract(const Duration(hours: 2));
  final DateTime winter = _lastWeekday(utc.year, DateTime.october, DateTime.thursday).add(const Duration(hours: 21));
  final bool dst = !utc.isBefore(summer) && utc.isBefore(winter);
  return utc.add(Duration(hours: dst ? 3 : 2));
}

DateTime _lastWeekday(int year, int month, int weekday) {
  final DateTime last = DateTime.utc(year, month + 1, 0);
  return last.subtract(Duration(days: (last.weekday - weekday + 7) % 7));
}

/// `2026-12-29`, the date format of the API.
String isoDate(DateTime d) =>
    '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
