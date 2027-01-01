import 'package:material_ui/material_ui.dart';

import '../../../core/theme/motion_tokens.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../l10n/app_localizations.dart';
import '../data/dose_book.dart';
import 'patient_widgets.dart';

/// How much of today's medicine is taken, as a ring with the number in it.
class DoseRing extends StatelessWidget {
  const DoseRing({super.key, required this.taken, required this.all, this.size = 92});

  final int taken;
  final int all;
  final double size;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: all == 0 ? 0 : taken / all),
      duration: MotionTokens.shouldReduceMotion(context) ? Duration.zero : const Duration(milliseconds: 900),
      curve: Curves.easeOutCubic,
      builder: (BuildContext context, double v, _) => SizedBox.square(
        dimension: size,
        child: CustomPaint(
          painter: _RingPainter(v, v >= 1 ? c.success : c.primary, c.foreground.withValues(alpha: 0.12)),
          child: Center(
            child: all == 0
                ? Icon(Icons.medication_outlined, color: c.mutedForeground)
                : Text(
                    '$taken/$all',
                    textDirection: TextDirection.ltr,
                    textScaler: TextScaler.noScaling,
                    style: TextStyle(fontSize: size / 4.4, fontWeight: FontWeight.w900, color: c.foreground),
                  ),
          ),
        ),
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  const _RingPainter(this.part, this.color, this.track);

  final double part;
  final Color color;
  final Color track;

  @override
  void paint(Canvas canvas, Size size) {
    const double full = 2 * 3.141592653589793;
    final Paint p = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = size.width * 0.11
      ..strokeCap = StrokeCap.round
      ..color = track;
    final Rect r = (Offset.zero & size).deflate(size.width * 0.07);
    canvas.drawArc(r, 0, full, false, p);
    if (part > 0) canvas.drawArc(r, -full / 4, full * part, false, p..color = color);
  }

  @override
  bool shouldRepaint(covariant _RingPainter old) => old.part != part || old.color != color || old.track != track;
}

class DoseProgress extends StatelessWidget {
  const DoseProgress({super.key, required this.day});

  final DoseDay day;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final int all = day.doses.length;
    final List<Json> week = jsonList(day.adherence?['days']);
    final int streak = (day.adherence?['streak'] as num?)?.toInt() ?? 0;
    return Wrap(
      key: const Key('dose-progress'),
      spacing: 20,
      runSpacing: 14,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: <Widget>[
        ExcludeSemantics(child: DoseRing(taken: day.taken, all: all)),
        Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              all == 0 ? l.medProgressNone : l.medProgressToday(all, day.taken),
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
            if (day.adherence != null) Text(l.medProgressStreak(streak), style: TextStyle(color: c.success)),
          ],
        ),
        if (week.isNotEmpty)
          Row(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.end,
            children: <Widget>[
              for (final Json d in week)
                Builder(
                  builder: (BuildContext context) {
                    final int planned = (d['planned'] as num?)?.toInt() ?? 0;
                    final int taken = (d['taken'] as num?)?.toInt() ?? 0;
                    final String name = formatDate(DateTime.parse('${d['date']}'), 'E', l.localeName);
                    return Semantics(
                      label: l.medProgressDay(planned, name, taken),
                      excludeSemantics: true,
                      child: Padding(
                        padding: const EdgeInsetsDirectional.only(end: 7),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: <Widget>[
                            Container(
                              width: 18,
                              height: 54,
                              alignment: Alignment.bottomCenter,
                              decoration: BoxDecoration(
                                color: c.foreground.withValues(alpha: 0.10),
                                borderRadius: BorderRadius.circular(6),
                              ),
                              child: FractionallySizedBox(
                                heightFactor: planned == 0 ? 0 : (taken / planned).clamp(0, 1).toDouble(),
                                widthFactor: 1,
                                child: DecoratedBox(
                                  decoration: BoxDecoration(
                                    color: taken >= planned ? c.success : c.warning,
                                    borderRadius: BorderRadius.circular(6),
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              name.length > 3 && l.localeName == 'en' ? name.substring(0, 3) : name,
                              textScaler: TextScaler.noScaling,
                              style: TextStyle(fontSize: 9.5, color: c.mutedForeground),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
            ],
          ),
      ],
    );
  }
}
