import 'dart:convert';

import 'package:flutter/services.dart' show rootBundle;
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class GuideStep {
  const GuideStep(this.target, this.text);

  /// Key of the thing the step talks about. `a|b` takes the first one that is on the page, `dose-*` the first
  /// key that starts like this.
  final String target;
  final Map<String, String> text;
}

class Guide {
  const Guide({required this.id, required this.title, required this.intro, required this.steps});

  factory Guide.read(Map<String, Object?> j) {
    Map<String, String> both(Object? v) => (v! as Map<Object?, Object?>).cast<String, String>();
    return Guide(
      id: j['id']! as String,
      title: both(j['title']),
      intro: both(j['intro']),
      steps: <GuideStep>[
        for (final Map<Object?, Object?> s in (j['steps']! as List<Object?>).cast<Map<Object?, Object?>>())
          GuideStep(s['target']! as String, <String, String>{'ar': s['ar']! as String, 'en': s['en']! as String}),
      ],
    );
  }

  final String id;
  final Map<String, String> title;
  final Map<String, String> intro;
  final List<GuideStep> steps;

  /// What "Listen to Guide" reads.
  String spoken(String lang) => <String>[
        intro[lang]!,
        for (final (int i, GuideStep s) in steps.indexed) '${i + 1}. ${s.text[lang]}',
      ].join('\n');
}

Map<String, Guide> readGuides(String json) => <String, Guide>{
      for (final Map<Object?, Object?> g in (jsonDecode(json) as List<Object?>).cast<Map<Object?, Object?>>())
        '${g['id']}': Guide.read(g.cast<String, Object?>()),
    };

final guidesProvider = FutureProvider<Map<String, Guide>>(
  (Ref ref) async => readGuides(await rootBundle.loadString('assets/guides/pages.json')),
);

/// The first visible widget of the open page whose key fits [target].
BuildContext? findTarget(String target) {
  final Element? root = WidgetsBinding.instance.rootElement;
  for (final String name in target.split('|')) {
    Element? found;
    void visit(Element e) {
      if (found != null) return;
      final Key? key = e.widget.key;
      if (key is ValueKey<String> &&
          (name.endsWith('*') ? key.value.startsWith(name.substring(0, name.length - 1)) : key.value == name)) {
        final RenderObject? box = e.findRenderObject();
        final bool seen = box is RenderBox && box.attached && box.hasSize && !box.size.isEmpty;
        if (seen && (ModalRoute.of(e)?.isCurrent ?? true)) {
          found = e;
          return;
        }
      }
      e.visitChildren(visit);
    }

    root?.visitChildren(visit);
    if (found != null) return found;
  }
  return null;
}
