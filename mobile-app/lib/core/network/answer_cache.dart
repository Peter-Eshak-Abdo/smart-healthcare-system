import 'dart:convert';

/// Repeats an answer of the API for a short time, so that going back to a screen, or two parts of one screen
/// that need the same data, do not ask twice. Everything is forgotten after a change and when the user changes.
class AnswerCache {
  AnswerCache({DateTime Function()? now}) : _now = now ?? DateTime.now;

  static const int _maxAnswers = 60;
  static const Duration _short = Duration(seconds: 15);
  static const Duration _long = Duration(minutes: 10);

  /// Only these addresses are repeated. Emergency data, free appointment times and one-time questions
  /// (the face check) must always come from the server.
  static final List<(RegExp, Duration)> _rules = <(RegExp, Duration)>[
    (RegExp(r'^/v1/ref/'), _long),
    (RegExp(r'^/v1/doctors$'), _long),
    (RegExp(r'^/v1/(me|me/profile|appointments|notifications|orders|payments|pharmacies)$'), _short),
    (
      RegExp(
        r'^/v1/patients/me/(critical-info|emergency-contacts|access-grants|access-log|prescriptions|doses|'
        r'medication-schedules|adherence|medical-history)$',
      ),
      _short,
    ),
  ];

  final DateTime Function() _now;
  final Map<String, ({DateTime until, String json})> _answers = <String, ({DateTime until, String json})>{};
  final Map<String, Future<Map<String, Object?>>> _running = <String, Future<Map<String, Object?>>>{};
  String? _user;
  int _version = 0;

  void forget() {
    _version += 1;
    _answers.clear();
    _running.clear();
  }

  /// [user] is the sign-in token: another person, or the same one after a new sign-in, starts empty.
  Future<Map<String, Object?>> get(
    String path, {
    required String? user,
    required String key,
    required Future<Map<String, Object?>> Function() load,
  }) async {
    Duration? keep;
    for (final (RegExp address, Duration time) in _rules) {
      if (address.hasMatch(path)) keep = time;
    }
    if (keep == null) return load();
    if (user != _user) {
      forget();
      _user = user;
    }

    final ({DateTime until, String json})? known = _answers[key];
    if (known != null && _now().isBefore(known.until)) return _copy(known.json);

    final Future<Map<String, Object?>>? same = _running[key];
    if (same != null) return _copy(jsonEncode(await same));

    final int version = _version;
    final Future<Map<String, Object?>> answer = load();
    _running[key] = answer;
    try {
      final Map<String, Object?> json = await answer;
      // Something was saved in the meantime, so this answer may already be old.
      if (version == _version) {
        if (_answers.length >= _maxAnswers) _answers.remove(_answers.keys.first);
        _answers[key] = (until: _now().add(keep), json: jsonEncode(json));
      }
      return json;
    } finally {
      if (version == _version) _running.removeWhere((String k, _) => k == key);
    }
  }

  /// A screen may sort or change what it gets; the next one must not see that.
  static Map<String, Object?> _copy(String json) => (jsonDecode(json) as Map<String, dynamic>).cast<String, Object?>();
}
