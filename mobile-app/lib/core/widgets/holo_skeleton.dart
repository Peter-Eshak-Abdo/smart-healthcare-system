import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../theme/app_theme.dart';
import '../theme/motion_tokens.dart';
import '../theme/sh_colors.dart';

enum HoloShape { card, list, rx, timeline, chart, form, scan }

/// Loading placeholder: glass plates at different depths in the shape of the coming content, with one
/// heartbeat running through all of them. With reduced motion the plates stand still.
class HoloLoader extends StatefulWidget {
  const HoloLoader({super.key, this.shape = HoloShape.list, this.rows = 3});

  final HoloShape shape;
  final int rows;

  @override
  State<HoloLoader> createState() => _HoloLoaderState();
}

class _HoloLoaderState extends State<HoloLoader> with SingleTickerProviderStateMixin {
  late final AnimationController _beat =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 1700));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MotionTokens.shouldReduceMotion(context)) {
      _beat
        ..stop()
        ..value = 0;
    } else if (!_beat.isAnimating) {
      _beat.repeat();
    }
  }

  @override
  void dispose() {
    _beat.dispose();
    super.dispose();
  }

  Widget _bar(double width, {double height = 11}) => FractionallySizedBox(
        alignment: AlignmentDirectional.centerStart,
        widthFactor: width,
        child: _solid(height: height),
      );

  Widget _solid({double? width, double height = 11, double radius = 99}) => Container(
        width: width,
        height: height,
        decoration: BoxDecoration(
          color: context.shColors.foreground.withValues(alpha: 0.10),
          borderRadius: BorderRadius.circular(radius),
        ),
      );

  Widget _gap(double h) => SizedBox(height: h);

  Widget _plate(int i, Widget child) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: _Plate(beat: _beat, index: i, child: child),
      );

  Widget _line({double lead = 40, double leadRadius = 14}) => Row(
        children: <Widget>[
          _solid(width: lead, height: lead, radius: leadRadius),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[_bar(0.6), _gap(9), _bar(0.36, height: 9)],
            ),
          ),
        ],
      );

  List<Widget> _plates() {
    List<Widget> many(Widget Function(int) make) => <Widget>[for (int i = 0; i < widget.rows; i++) _plate(i, make(i))];
    return switch (widget.shape) {
      HoloShape.list => many((_) => _line()),
      HoloShape.rx => many(
          (_) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              _line(lead: 52, leadRadius: 99),
              _gap(14),
              Row(children: <Widget>[_solid(width: 96, height: 34, radius: 12), const SizedBox(width: 8), _solid(width: 34, height: 34, radius: 12)]),
            ],
          ),
        ),
      HoloShape.timeline => many((_) => _line(lead: 16, leadRadius: 99)),
      HoloShape.form => many(
          (_) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[_bar(0.28, height: 9), _gap(8), _solid(height: 44, radius: 14)],
          ),
        ),
      HoloShape.card => <Widget>[
          _plate(
            0,
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[_line(lead: 52), _gap(22), _bar(0.7, height: 16), _gap(12), _bar(0.45)],
            ),
          ),
          ...<Widget>[for (int i = 1; i < widget.rows; i++) _plate(i, _line())],
        ],
      HoloShape.chart => <Widget>[
          _plate(
            0,
            SizedBox(
              height: 90,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: <Widget>[
                  for (final double h in const <double>[0.45, 0.7, 0.55, 0.85, 0.6, 0.95, 0.75]) ...<Widget>[
                    Expanded(child: _solid(height: 90 * h, radius: 8)),
                    const SizedBox(width: 6),
                  ],
                ],
              ),
            ),
          ),
        ],
      HoloShape.scan => <Widget>[
          _plate(
            0,
            Center(
              child: SizedBox.square(
                dimension: 130,
                child: Stack(
                  alignment: Alignment.center,
                  children: <Widget>[_solid(width: 130, height: 130, radius: 28), _solid(width: 74, height: 74, radius: 99)],
                ),
              ),
            ),
          ),
        ],
    };
  }

  @override
  Widget build(BuildContext context) => Semantics(
        liveRegion: true,
        label: AppLocalizations.of(context).loadingLabel,
        child: ExcludeSemantics(
          key: const Key('holo-loader'),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: _plates()),
        ),
      );
}

class _Plate extends StatelessWidget {
  const _Plate({required this.beat, required this.index, required this.child});

  final Animation<double> beat;
  final int index;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    return AnimatedBuilder(
      animation: beat,
      builder: (BuildContext context, Widget? plate) => Transform(
        alignment: Alignment.center,
        transform: Matrix4.identity()
          ..setEntry(3, 2, 0.0012)
          ..rotateX(-0.05 + 0.02 * math.sin(beat.value * 2 * math.pi + index)),
        child: CustomPaint(
          foregroundPainter: beat.value == 0 ? null : EcgPainter(beat.value, c.info.withValues(alpha: 0.55)),
          child: plate,
        ),
      ),
      child: Container(
        padding: const EdgeInsetsDirectional.all(16),
        decoration: BoxDecoration(
          color: c.card.withValues(alpha: 0.72),
          borderRadius: BorderRadius.circular(ShRadii.lg),
          border: Border.all(color: c.foreground.withValues(alpha: 0.10)),
          boxShadow: <BoxShadow>[BoxShadow(color: Colors.black.withValues(alpha: 0.18), blurRadius: 18, offset: const Offset(0, 10))],
        ),
        child: child,
      ),
    );
  }
}

/// A light that runs along a heartbeat line; [t] goes from 0 to 1.
class EcgPainter extends CustomPainter {
  const EcgPainter(this.t, this.color, {this.width = 2});

  final double t;
  final Color color;
  final double width;

  @override
  void paint(Canvas canvas, Size size) {
    final double mid = size.height / 2;
    final double tall = math.min(size.height * 0.4, 26);
    final Path path = Path()..moveTo(0, mid);
    for (final (double x, double y) in const <(double, double)>[
      (0.30, 0), (0.34, -0.3), (0.38, 0), (0.43, 0), (0.46, 0.35), (0.50, -1), (0.54, 0.7), (0.57, 0), (0.66, 0), (0.70, -0.4), (0.74, 0), (1, 0), //
    ]) {
      path.lineTo(size.width * x, mid + y * tall);
    }
    final double at = -0.25 + t * 1.5;
    canvas.drawPath(
      path,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = width
        ..strokeJoin = StrokeJoin.round
        ..shader = LinearGradient(
          colors: <Color>[color.withValues(alpha: 0), color, color.withValues(alpha: 0)],
          stops: <double>[(at - 0.22).clamp(0, 1), at.clamp(0, 1), (at + 0.06).clamp(0, 1)],
        ).createShader(Offset.zero & size),
    );
  }

  @override
  bool shouldRepaint(covariant EcgPainter old) => old.t != t || old.color != color;
}

/// A small heartbeat for inside a button, instead of a spinner.
class Beat extends StatefulWidget {
  const Beat({super.key, this.size = 20, this.color});

  final double size;
  final Color? color;

  @override
  State<Beat> createState() => _BeatState();
}

class _BeatState extends State<Beat> with SingleTickerProviderStateMixin {
  late final AnimationController _beat =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 1100));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MotionTokens.shouldReduceMotion(context)) {
      _beat
        ..stop()
        ..value = 0.5;
    } else if (!_beat.isAnimating) {
      _beat.repeat();
    }
  }

  @override
  void dispose() {
    _beat.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SizedBox(
        width: widget.size * 1.6,
        height: widget.size,
        child: AnimatedBuilder(
          animation: _beat,
          builder: (BuildContext context, Widget? _) =>
              CustomPaint(painter: EcgPainter(_beat.value, widget.color ?? context.shColors.primary, width: 2.4)),
        ),
      );
}
