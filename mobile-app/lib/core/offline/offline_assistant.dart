import 'dart:convert';

import 'package:flutter/services.dart' show rootBundle;
import 'package:flutter_riverpod/flutter_riverpod.dart';

typedef _Json = Map<String, Object?>;

List<_Json> _list(Object? v) => (v! as List<Object?>).cast<Map<Object?, Object?>>().map((m) => m.cast<String, Object?>()).toList();
List<String> _strings(Object? v) => (v as List<Object?>? ?? const <Object?>[]).cast<String>();

class OfflineAnswer {
  const OfflineAnswer({
    required this.kind,
    required this.crisis,
    required this.rules,
    required this.topic,
    required this.specialty,
    required this.medicines,
    required this.text,
    this.steps = const <String>[],
    this.warn,
  });

  /// emergency, urgent, topic, medicine or unknown.
  final String kind;
  final bool crisis;
  final List<String> rules;
  final String? topic;
  final String? specialty;

  /// English names of the medicines in the message.
  final List<String> medicines;
  final String text;
  final List<String> steps;
  final String? warn;

  String get full => <String>[
        text,
        if (steps.isNotEmpty) steps.map((String s) => '• $s').join('\n'),
        if (warn != null) '⚠ $warn',
      ].join('\n\n');
}

/// The assistant without internet: the server's red-flag rules, topics written by hand and the Egyptian medicine list,
/// all from `assets/offline/kit.json` (built by `npm run offline:build`). The same question always gets the same answer.
/// Twin of `web-admin/lib/offline/assistant.ts`; both are tested with `packages/offline-kit/cases.json`.
class OfflineAssistant {
  OfflineAssistant(this._kit)
      : _rules = _list(_kit['rules'])
            .map((_Json r) => (rule: r, tests: _strings(r['all']).map((String s) => RegExp(s, unicode: true)).toList()))
            .toList(),
        _negated = RegExp(_kit['negated']! as String),
        _asking = RegExp(_kit['asking']! as String, unicode: true),
        _topics = _list(_kit['topics']),
        _medicines = _list(_kit['medicines']),
        _interactions = _list(_kit['interactions']);

  final _Json _kit;
  final List<({_Json rule, List<RegExp> tests})> _rules;
  final RegExp _negated;
  final RegExp _asking;
  final List<_Json> _topics;
  final List<_Json> _medicines;
  final List<_Json> _interactions;

  static String normalize(String input) {
    String s = input.toLowerCase();
    s = s.replaceAllMapped(RegExp('[٠-٩]'), (Match m) => '${'٠١٢٣٤٥٦٧٨٩'.indexOf(m[0]!)}');
    for (final (String from, String to) in const <(String, String)>[
      ('[\u064B-\u065F\u0670\u0640]', ''),
      ('[أإآ]', 'ا'),
      ('ؤ', 'و'),
      ('ئ', 'ي'),
      ('ى', 'ي'),
      ('ة', 'ه'),
      ("['’‘`]", ''),
    ]) {
      s = s.replaceAll(RegExp(from), to);
    }
    return s
        .replaceAllMapped(RegExp(r'(\p{L})\1{2,}', unicode: true), (Match m) => m[1]!)
        .replaceAll(RegExp(r'\b(3ndy|3andy|3andi|andi)\b'), 'عندي')
        .replaceAll(RegExp(r'\b(sadry|sadri|sedry)\b'), 'صدري')
        .replaceAll(RegExp(r'\b(alam|waga3|wag3)\b'), 'وجع');
  }

  static String _plain(String s) => s
      .replaceAll(RegExp(r'[^\p{L}\p{N}\s]', unicode: true), ' ')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();

  static String _words(String s) => _plain(normalize(s));

  List<_Json> _redFlags(String message) {
    final List<String> parts = normalize(message)
        .split(RegExp(r'[.,،؛;!?؟\n]+|\s(?:بس|لكن|but|however)\s', unicode: true))
        .map(_plain)
        .where((String p) => p.isNotEmpty)
        .toList();
    bool present(RegExp re) => parts.any(
          (String part) => re.allMatches(part).any((RegExpMatch m) {
            final String before = part.substring(0, m.start);
            return !_negated.hasMatch(before) && !_asking.hasMatch(before);
          }),
        );
    return <_Json>[
      for (final ({_Json rule, List<RegExp> tests}) r in _rules)
        if (r.tests.every(present)) r.rule,
    ];
  }

  /// The topic with the most matching words; the earlier topic wins a draw.
  _Json? _topic(String message) {
    final String text = ' ${_words(message)} ';
    _Json? best;
    int top = 0;
    for (final _Json t in _topics) {
      int score = 0;
      for (final String w in _strings(t['words'])) {
        final bool found = const <String>[' ', ' ال', ' بال', ' لل', ' و', ' وال', ' ل', ' ب', ' في ']
            .any((String p) => text.contains('$p$w '));
        if (found) score += w.split(' ').length * 2 - 1;
      }
      if (score > top) (best, top) = (t, score);
    }
    return best;
  }

  List<_Json> _medicinesIn(String message) {
    final List<String> said = _words(message).split(' ');
    final Set<String> keys = <String>{
      for (final String w in said) ...<String>[w, w.replaceFirst(RegExp('^(?:و|ب|ل)?(?:ال)?'), '')],
    }..removeWhere((String w) => w.length < 4);
    int closeness(_Json m) {
      final List<String> name = '${_words('${m['en']}')} ${_words('${m['ar']}')}'.split(' ');
      return said.where(name.contains).length;
    }

    final List<({_Json m, int close, int at})> found = <({_Json m, int close, int at})>[
      for (final (int i, _Json m) in _medicines.indexed)
        if (_strings(m['k']).any(keys.contains)) (m: m, close: closeness(m), at: i),
    ]..sort((a, b) => a.close == b.close ? a.at - b.at : b.close - a.close);
    final Set<String> seen = <String>{};
    return found.map((f) => f.m).where((_Json m) => seen.add(_strings(m['k']).first)).take(3).toList();
  }

  _Json? _clash(List<_Json> found) {
    bool has(_Json m, Object? i) => (m['i']! as List<Object?>).contains(i);
    for (final _Json x in _interactions) {
      for (final (int a, _Json m) in found.indexed) {
        for (final (int b, _Json n) in found.indexed) {
          if (a != b && has(m, x['a']) && has(n, x['b'])) return x;
        }
      }
    }
    return null;
  }

  OfflineAnswer answer(String message, {List<String> earlier = const <String>[], String locale = 'ar'}) {
    final String l = locale == 'en' ? 'en' : 'ar';
    String text(Object? v) => (v! as Map<Object?, Object?>)[l]! as String;
    bool emergency(_Json r) => r['level'] == 'emergency';

    List<_Json> hits = _redFlags(message);
    if (!hits.any(emergency) && earlier.isNotEmpty) {
      final String before = earlier.skip(earlier.length > 3 ? earlier.length - 3 : 0).join('\n');
      final List<_Json> together = _redFlags('$before\n$message');
      if (together.any(emergency) && !_redFlags(before).any(emergency)) hits = together;
    }
    final _Json? flag = hits.where(emergency).firstOrNull ?? hits.firstOrNull;
    final _Json? topic = _topic(message);
    final List<_Json> medicines = _medicinesIn(message);

    OfflineAnswer make(String kind, String? specialty, String body, {List<String> steps = const <String>[], String? warn}) =>
        OfflineAnswer(
          kind: kind,
          crisis: hits.any((_Json h) => h['crisis'] == true),
          rules: hits.map((_Json h) => h['id']! as String).toList(),
          topic: topic?['id'] as String?,
          specialty: specialty,
          medicines: medicines.map((_Json m) => m['en']! as String).toList(),
          text: body,
          steps: steps,
          warn: warn,
        );

    if (flag != null) return make(flag['level']! as String, flag['specialty'] as String?, flag[l]! as String);
    if (topic == null && medicines.isEmpty) return make('unknown', null, _unknown[l]!);
    final _Json? clash = _clash(medicines);
    return make(
      topic == null ? 'medicine' : 'topic',
      topic == null ? 'pharmacy' : topic['specialty'] as String?,
      <String>[
        if (clash != null) clash[l]! as String,
        for (final _Json m in medicines) _describe(m, l),
        if (topic != null) text(topic['answer']),
      ].join('\n\n'),
      steps: topic == null ? const <String>[] : _strings((topic['steps']! as Map<Object?, Object?>)[l]),
      warn: topic == null ? null : text(topic['warn']),
    );
  }

  String _describe(_Json m, String l) {
    final String when = ((_kit['timings']! as List<Object?>)[m['t']! as int]! as Map<Object?, Object?>)[l]! as String;
    final String strength = m['s'] == '' ? '' : ' ${m['s']}';
    final bool rx = m['rx'] == 1;
    final String arabic = '${m['ar']}'.isEmpty ? '${m['en']}' : '${m['ar']}';
    return (l == 'ar'
            ? '$arabic$strength: المادة الفعالة ${m['g']}. ميعاده: $when. ${rx ? 'بيتصرف بروشتة.' : ''} الجرعة يحددها الدكتور أو الصيدلي.'
            : '${m['en']}$strength: contains ${m['g']}. When: $when. ${rx ? 'Needs a prescription.' : ''} Your doctor or pharmacist sets the dose.')
        .replaceAll(RegExp(r'\s+'), ' ');
  }

  static const Map<String, String> _unknown = <String, String>{
    'ar':
        'انت من غير إنترنت، فبرد من المعلومات المحفوظة على جهازك ومعنديش إجابة مضبوطة للسؤال ده. جرّب كلمة أبسط زي «صداع» أو اسم دوا، أو اسأل الصيدلي أو دكتورك.',
    'en':
        'You are offline, so I answer from what is saved on this device, and I have no exact answer to this. Try a simpler word such as “headache” or a medicine name, or ask your pharmacist or doctor.',
  };
}

final offlineAssistantProvider = FutureProvider<OfflineAssistant>((Ref ref) async {
  final String raw = await rootBundle.loadString('assets/offline/kit.json', cache: false);
  return OfflineAssistant((jsonDecode(raw) as Map<String, Object?>));
});
