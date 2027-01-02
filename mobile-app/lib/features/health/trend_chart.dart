import 'package:material_ui/material_ui.dart';

import '../../core/theme/sh_colors.dart';
import '../care/care_data.dart' show Json;

/// The line a reading should stay under (or above, for oxygen). For adults, as in the levels of the server.
const Map<String, num> vitalLimit = <String, num>{'bp': 140, 'sugar': 200, 'heart_rate': 100, 'spo2': 94};

/// Sugar has one limit before eating and another after it, so a mixture of both has no line.
num? limitFor(String kind, List<Json> rows) {
  if (!rows.any((Json r) => r['level'] != null)) return null;
  if (kind != 'sugar') return vitalLimit[kind];
  final int fasting = rows.where((Json r) => r['sugar_time'] == 'fasting').length;
  return fasting == rows.length ? 126 : fasting == 0 ? vitalLimit['sugar'] : null;
}

String readingText(Json v) => v['value2'] == null ? _plain(v['value']) : '${_plain(v['value'])}/${_plain(v['value2'])}';
String _plain(Object? n) => n is num && n == n.roundToDouble() ? '${n.round()}' : '$n';

/// Round numbers around the readings, three to five of them.
List<num> ticksFor(num low, num high) {
  final int step = const <int>[1, 2, 5, 10, 20, 50, 100, 200].firstWhere((int s) => (high - low) / s <= 4, orElse: () => 500);
  final List<num> out = <num>[(low / step).floor() * step];
  while (out.last < high || out.length < 2) {
    out.add(out.last + step);
  }
  return out;
}

/// One measurement over time; a touch reads the nearest point. Blood pressure has two lines, the upper number above.
class TrendChart extends StatefulWidget {
  const TrendChart({super.key, required this.kind, required this.rows, required this.label, required this.when});

  final String kind;

  /// In any order.
  final List<Json> rows;
  final String label;
  final String Function(Object? iso) when;

  @override
  State<TrendChart> createState() => _TrendChartState();
}

class _TrendChartState extends State<TrendChart> {
  int? _at;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    final List<Json> points = <Json>[...widget.rows]..sort((Json a, Json b) => '${a['at']}'.compareTo('${b['at']}'));
    final List<double> times = <double>[for (final Json p in points) DateTime.parse('${p['at']}').millisecondsSinceEpoch.toDouble()];
    final int? at = _at != null && _at! < points.length ? _at : null;
    return Semantics(
      label: '${widget.label}: ${points.map(readingText).join('، ')}',
      child: ExcludeSemantics(
        child: Column(
          children: <Widget>[
            // Time runs from left to right in both languages, as on the paper of every hospital.
            Directionality(
              textDirection: TextDirection.ltr,
              child: LayoutBuilder(
                builder: (BuildContext context, BoxConstraints box) {
                  final _Plot plot = _Plot(
                    points: points,
                    times: times,
                    limit: limitFor(widget.kind, points),
                    at: at,
                    line: c.primary,
                    grid: c.border,
                    text: c.mutedForeground,
                    ground: c.card,
                  );
                  void near(Offset o) {
                    int best = 0;
                    for (int i = 1; i < times.length; i++) {
                      if ((plot.x(i, box.maxWidth) - o.dx).abs() < (plot.x(best, box.maxWidth) - o.dx).abs()) best = i;
                    }
                    if (best != _at) setState(() => _at = best);
                  }

                  return GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTapDown: (TapDownDetails d) => near(d.localPosition),
                    onHorizontalDragUpdate: (DragUpdateDetails d) => near(d.localPosition),
                    child: CustomPaint(size: Size(box.maxWidth, 170), painter: plot),
                  );
                },
              ),
            ),
            SizedBox(
              height: 24,
              child: at == null ? null : Text('${readingText(points[at])}  ·  ${widget.when(points[at]['at'])}', key: const Key('chart-reading'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
            ),
          ],
        ),
      ),
    );
  }
}

class _Plot extends CustomPainter {
  _Plot({required this.points, required this.times, required this.limit, required this.at, required this.line, required this.grid, required this.text, required this.ground}) {
    final List<num> all = <num>[
      for (final Json p in points) ...<num>[p['value']! as num, if (p['value2'] != null) p['value2']! as num],
      ?limit,
    ];
    ticks = ticksFor(all.reduce((num a, num b) => a < b ? a : b), all.reduce((num a, num b) => a > b ? a : b));
  }

  final List<Json> points;
  final List<double> times;
  final num? limit;
  final int? at;
  final Color line;
  final Color grid;
  final Color text;
  final Color ground;
  late final List<num> ticks;

  static const double _left = 36;
  static const double _right = 12;
  static const double _top = 14;
  static const double _bottom = 10;

  double x(int i, double width) => times.first == times.last ? (_left + width - _right) / 2 : _left + (times[i] - times.first) / (times.last - times.first) * (width - _left - _right);
  double _y(num v, double height) => _top + (1 - (v - ticks.first) / (ticks.last - ticks.first)) * (height - _top - _bottom);

  void _write(Canvas canvas, String s, Offset o, {bool end = false}) {
    final TextPainter t = TextPainter(text: TextSpan(text: s, style: TextStyle(color: text, fontSize: 11)), textDirection: TextDirection.ltr)..layout();
    t.paint(canvas, Offset(end ? o.dx - t.width : o.dx, o.dy - t.height / 2));
  }

  @override
  void paint(Canvas canvas, Size size) {
    final Paint hair = Paint()..color = grid;
    for (final num v in ticks) {
      canvas.drawLine(Offset(_left, _y(v, size.height)), Offset(size.width - _right, _y(v, size.height)), hair);
      _write(canvas, '$v', Offset(_left - 6, _y(v, size.height)), end: true);
    }
    if (limit != null) {
      final Paint dash = Paint()
        ..color = text
        ..strokeWidth = 1.5;
      for (double d = _left; d < size.width - _right; d += 10) {
        canvas.drawLine(Offset(d, _y(limit!, size.height)), Offset(d + 6, _y(limit!, size.height)), dash);
      }
    }
    if (at != null) canvas.drawLine(Offset(x(at!, size.width), _top), Offset(x(at!, size.width), size.height - _bottom), Paint()..color = text);
    for (final String key in <String>['value', if (points.first['value2'] != null) 'value2']) {
      final Path path = Path();
      for (int i = 0; i < points.length; i++) {
        final Offset o = Offset(x(i, size.width), _y(points[i][key]! as num, size.height));
        i == 0 ? path.moveTo(o.dx, o.dy) : path.lineTo(o.dx, o.dy);
      }
      canvas.drawPath(
        path,
        Paint()
          ..color = line
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2
          ..strokeJoin = StrokeJoin.round
          ..strokeCap = StrokeCap.round,
      );
      for (int i = 0; i < points.length; i++) {
        if (points.length > 20 && i != points.length - 1 && i != at) continue;
        final Offset o = Offset(x(i, size.width), _y(points[i][key]! as num, size.height));
        canvas
          ..drawCircle(o, i == at ? 8 : 6, Paint()..color = ground)
          ..drawCircle(o, i == at ? 6 : 4, Paint()..color = line);
      }
    }
  }

  @override
  bool shouldRepaint(_Plot old) => old.at != at || old.points != points || old.line != line;
}
