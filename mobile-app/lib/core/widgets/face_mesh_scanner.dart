import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../theme/app_theme.dart';
import '../theme/motion_tokens.dart';
import '../theme/sh_colors.dart';

/// Where the face scan currently is. Drives colour, motion and the status icon.
enum ScanPhase {
  searching,
  aligning,
  aligned,
  challenge,
  capturing,
  success,
  failed,
  locked,
}

/// 3D wireframe face scanner: a perspective-projected hemisphere mesh that turns slowly, three
/// counter-rotating depth rings, a glowing capture sweep and a two-step liveness progress bar.
/// Reduce Motion / Emergency render a still, high-contrast mesh.
class FaceMeshScanner3D extends StatefulWidget {
  const FaceMeshScanner3D({
    super.key,
    required this.hint,
    this.phase = ScanPhase.searching,
    this.livenessStep = 0,
    this.emergency = false,
    this.size = 260,
  });

  final String hint;
  final ScanPhase phase;

  /// 0, 1 or 2 completed liveness steps (the bar has two segments).
  final int livenessStep;
  final bool emergency;
  final double size;

  @override
  State<FaceMeshScanner3D> createState() => _FaceMeshScanner3DState();
}

/// Backwards compatible entry point used by existing screens.
class FaceMeshScanner extends StatelessWidget {
  const FaceMeshScanner({super.key, required this.hint, this.emergency = false});

  final String hint;
  final bool emergency;

  @override
  Widget build(BuildContext context) =>
      FaceMeshScanner3D(hint: hint, emergency: emergency);
}

class _FaceMeshScanner3DState extends State<FaceMeshScanner3D>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 6),
  );

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Color _phaseColor(ShColors c) => switch (widget.phase) {
    ScanPhase.searching => c.info,
    ScanPhase.aligning => c.warning,
    ScanPhase.aligned => c.success,
    ScanPhase.challenge => c.ai,
    ScanPhase.capturing => c.primary,
    ScanPhase.success => c.success,
    ScanPhase.failed => c.danger,
    ScanPhase.locked => c.danger,
  };

  IconData get _icon => switch (widget.phase) {
    ScanPhase.success => Icons.check_circle_outline,
    ScanPhase.failed => Icons.error_outline,
    ScanPhase.locked => Icons.lock_outline,
    ScanPhase.challenge => Icons.swap_horiz,
    _ => Icons.face_retouching_natural,
  };

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    final bool still = MotionTokens.shouldReduceMotion(
      context,
      emergency: widget.emergency,
    );
    if (still) {
      _ctrl
        ..stop()
        ..value = 0.2;
    } else if (!_ctrl.isAnimating) {
      _ctrl.repeat();
    }
    final Color tint = _phaseColor(colors);
    final bool terminal =
        widget.phase == ScanPhase.success ||
        widget.phase == ScanPhase.failed ||
        widget.phase == ScanPhase.locked;

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        SizedBox(
          width: widget.size,
          height: widget.size,
          child: TweenAnimationBuilder<Color?>(
            tween: ColorTween(end: tint),
            duration: const Duration(milliseconds: 350),
            builder: (BuildContext context, Color? color, Widget? _) {
              return AnimatedBuilder(
                animation: _ctrl,
                builder: (BuildContext context, Widget? _) => CustomPaint(
                  painter: _MeshPainter(
                    t: _ctrl.value,
                    color: color ?? tint,
                    phase: widget.phase,
                    frozen: still || terminal,
                  ),
                  child: Center(
                    child: Icon(_icon, size: widget.size * 0.2, color: color),
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(height: 14),
        // Two-step liveness progress.
        SizedBox(
          width: widget.size * 0.8,
          child: Row(
            children: List<Widget>.generate(2, (int i) {
              final bool done = widget.livenessStep > i;
              return Expanded(
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 300),
                  height: 6,
                  margin: EdgeInsetsDirectional.only(end: i == 0 ? 6 : 0),
                  decoration: BoxDecoration(
                    color: done ? tint : colors.border,
                    borderRadius: BorderRadius.circular(3),
                  ),
                ),
              );
            }),
          ),
        ),
        const SizedBox(height: 12),
        Text(
          widget.hint,
          textAlign: TextAlign.center,
          style: ShFonts.bodyStyle(
            color: colors.foreground,
            size: widget.emergency ? 20 : 15,
            weight: FontWeight.w600,
          ),
        ),
      ],
    );
  }
}

class _MeshPainter extends CustomPainter {
  _MeshPainter({
    required this.t,
    required this.color,
    required this.phase,
    required this.frozen,
  });

  final double t;
  final Color color;
  final ScanPhase phase;
  final bool frozen;

  /// Perspective projection of a point on the unit hemisphere after rotation about Y.
  Offset _project(double lat, double lon, double yaw, double r, Offset c) {
    final double x = math.cos(lat) * math.sin(lon + yaw);
    final double y = -math.sin(lat);
    final double z = math.cos(lat) * math.cos(lon + yaw) + 2.4;
    final double s = 2.4 / z;
    return c + Offset(x * s * r, y * s * r);
  }

  @override
  void paint(Canvas canvas, Size size) {
    final Offset c = size.center(Offset.zero);
    final double r = size.width * 0.36;
    final double yaw = frozen ? 0.35 : t * math.pi * 2;
    final Paint mesh = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2
      ..color = color.withValues(alpha: 0.55);

    // Latitude lines.
    for (int i = -3; i <= 4; i++) {
      final double lat = i * math.pi / 9;
      final Path p = Path();
      for (int k = 0; k <= 36; k++) {
        final double lon = -math.pi / 2 + k * math.pi / 36;
        final Offset o = _project(lat, lon, yaw * 0.3, r, c);
        k == 0 ? p.moveTo(o.dx, o.dy) : p.lineTo(o.dx, o.dy);
      }
      canvas.drawPath(p, mesh);
    }
    // Longitude lines.
    for (int j = 0; j < 9; j++) {
      final double lon = -math.pi / 2 + j * math.pi / 8;
      final Path p = Path();
      for (int k = -9; k <= 9; k++) {
        final Offset o = _project(k * math.pi / 20, lon, yaw * 0.3, r, c);
        k == -9 ? p.moveTo(o.dx, o.dy) : p.lineTo(o.dx, o.dy);
      }
      canvas.drawPath(p, mesh);
    }

    // Three rotating depth rings (tilted ellipses at different radii).
    for (int i = 0; i < 3; i++) {
      final double rr = r * (1.08 + i * 0.16);
      final double a = (frozen ? 0.4 : t * math.pi * 2) * (i.isEven ? 1 : -1) + i;
      canvas.save();
      canvas.translate(c.dx, c.dy);
      canvas.rotate(a);
      canvas.drawOval(
        Rect.fromCenter(center: Offset.zero, width: rr * 2, height: rr * 2 * (0.5 + 0.12 * i)),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.5
          ..color = color.withValues(alpha: 0.5 - i * 0.12),
      );
      canvas.restore();
    }

    // Capture sweep beam.
    if (!frozen &&
        (phase == ScanPhase.searching ||
            phase == ScanPhase.capturing ||
            phase == ScanPhase.challenge)) {
      final double sweep = (math.sin(t * math.pi * 4) + 1) / 2;
      final double y = c.dy - r + sweep * r * 2;
      canvas.drawRect(
        Rect.fromLTWH(c.dx - r * 1.15, y - 14, r * 2.3, 28),
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: <Color>[
              color.withValues(alpha: 0),
              color.withValues(alpha: 0.55),
              color.withValues(alpha: 0),
            ],
          ).createShader(Rect.fromLTWH(c.dx - r, y - 14, r * 2, 28)),
      );
    }

    // Outer ring: solid when aligned/success, dashed otherwise.
    final Paint outer = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3
      ..strokeCap = StrokeCap.round
      ..color = color;
    final bool solid = phase == ScanPhase.aligned ||
        phase == ScanPhase.success ||
        phase == ScanPhase.failed ||
        phase == ScanPhase.locked;
    final double orr = size.width * 0.47;
    if (solid) {
      canvas.drawCircle(c, orr, outer);
    } else {
      for (int i = 0; i < 40; i++) {
        canvas.drawArc(
          Rect.fromCircle(center: c, radius: orr),
          i * math.pi / 20,
          math.pi / 40,
          false,
          outer,
        );
      }
    }
  }

  @override
  bool shouldRepaint(covariant _MeshPainter old) =>
      old.t != t || old.color != color || old.phase != phase || old.frozen != frozen;
}
