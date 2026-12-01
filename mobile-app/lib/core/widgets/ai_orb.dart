import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../theme/motion_tokens.dart';
import '../theme/sh_colors.dart';

/// The seven moods of the living AI orb.
///  idle: calm blue · listening: cyan ripples · thinking: violet swirl · guidance: reassuring green
///  urgent: pulsing amber · emergency: strong red heartbeat · unavailable: grey and still.
enum AiOrbState {
  idle,
  listening,
  thinking,
  guidance,
  urgent,
  emergency,
  unavailable,
}

/// Fluid, glowing orb (UI-08 "living AI orb"). Colours interpolate smoothly when the state changes;
/// motion is organic (three drifting blobs) and soft bloom surrounds it. Under Reduced Motion or the
/// Emergency theme it holds a still, fully coloured frame.
class AiOrb extends StatefulWidget {
  const AiOrb({super.key, this.state = AiOrbState.idle, this.size = 76});

  final AiOrbState state;
  final double size;

  @override
  State<AiOrb> createState() => _AiOrbState();
}

typedef AiOrb3D = AiOrb;

class _AiOrbState extends State<AiOrb> with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(vsync: this, duration: _period(widget.state));
  }

  @override
  void didUpdateWidget(covariant AiOrb old) {
    super.didUpdateWidget(old);
    if (old.state != widget.state) {
      _ctrl.duration = _period(widget.state);
      if (_ctrl.isAnimating) _ctrl.repeat();
    }
  }

  static Duration _period(AiOrbState s) => switch (s) {
    AiOrbState.idle => const Duration(milliseconds: 4200),
    AiOrbState.listening => const Duration(milliseconds: 1800),
    AiOrbState.thinking => const Duration(milliseconds: 1500),
    AiOrbState.guidance => const Duration(milliseconds: 3200),
    AiOrbState.urgent => const Duration(milliseconds: 900),
    AiOrbState.emergency => const Duration(milliseconds: 700),
    AiOrbState.unavailable => const Duration(milliseconds: 6000),
  };

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Color _tint(ShColors c) => switch (widget.state) {
    AiOrbState.idle => c.primary,
    AiOrbState.listening => c.info,
    AiOrbState.thinking => c.ai,
    AiOrbState.guidance => c.success,
    AiOrbState.urgent => c.warning,
    AiOrbState.emergency => c.danger,
    AiOrbState.unavailable => c.mutedForeground,
  };

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    final bool still =
        MotionTokens.shouldReduceMotion(
          context,
          emergency: widget.state == AiOrbState.emergency,
        ) ||
        widget.state == AiOrbState.unavailable;
    if (still) {
      _ctrl
        ..stop()
        ..value = 0.3;
    } else if (!_ctrl.isAnimating) {
      _ctrl.repeat();
    }

    return Semantics(
      label: 'AI assistant ${widget.state.name}',
      child: SizedBox(
        width: widget.size * 1.5,
        height: widget.size * 1.5,
        child: TweenAnimationBuilder<Color?>(
          tween: ColorTween(end: _tint(colors)),
          duration: const Duration(milliseconds: 600),
          builder: (BuildContext context, Color? tint, Widget? _) {
            return AnimatedBuilder(
              animation: _ctrl,
              builder: (BuildContext context, Widget? _) => CustomPaint(
                painter: _OrbPainter(
                  t: _ctrl.value,
                  tint: tint ?? _tint(colors),
                  state: widget.state,
                  highlight: colors.foreground,
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

class _OrbPainter extends CustomPainter {
  _OrbPainter({
    required this.t,
    required this.tint,
    required this.state,
    required this.highlight,
  });

  final double t;
  final Color tint;
  final AiOrbState state;
  final Color highlight;

  @override
  void paint(Canvas canvas, Size size) {
    final Offset c = size.center(Offset.zero);
    final double r = size.width / 3; // orb radius (canvas is 1.5x the orb)
    final double phase = t * math.pi * 2;
    final bool pulse =
        state == AiOrbState.urgent || state == AiOrbState.emergency;
    final double beat = pulse ? 1 + 0.07 * math.sin(phase * 2) : 1;
    final double breathe = 1 + 0.035 * math.sin(phase);

    // Bloom.
    canvas.drawCircle(
      c,
      r * 1.45 * beat,
      Paint()
        ..color = tint.withValues(alpha: state == AiOrbState.unavailable ? 0.10 : 0.32)
        ..maskFilter = MaskFilter.blur(BlurStyle.normal, r * 0.55),
    );

    // Listening ripples.
    if (state == AiOrbState.listening) {
      for (int i = 0; i < 3; i++) {
        final double p = (t + i / 3) % 1;
        canvas.drawCircle(
          c,
          r * (1 + p * 0.55),
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2
            ..color = tint.withValues(alpha: (1 - p) * 0.5),
        );
      }
    }

    // Body: radial gradient sphere.
    final Rect body = Rect.fromCircle(center: c, radius: r * breathe * beat);
    canvas.drawCircle(
      c,
      body.width / 2,
      Paint()
        ..shader = RadialGradient(
          center: const Alignment(-0.35, -0.4),
          radius: 1.0,
          colors: <Color>[
            Color.lerp(tint, Colors.white, 0.55)!,
            tint,
            Color.lerp(tint, Colors.black, 0.45)!,
          ],
          stops: const <double>[0.0, 0.55, 1.0],
        ).createShader(body),
    );

    // Organic drifting blobs (fluid feel), clipped to the sphere.
    canvas.save();
    canvas.clipPath(Path()..addOval(body));
    final double speed = switch (state) {
      AiOrbState.thinking => 2.0,
      AiOrbState.urgent || AiOrbState.emergency => 1.5,
      _ => 1.0,
    };
    for (int i = 0; i < 3; i++) {
      final double a = phase * speed + i * 2.1;
      final Offset o =
          c + Offset(math.cos(a) * r * 0.45, math.sin(a * 0.8 + i) * r * 0.45);
      canvas.drawCircle(
        o,
        r * (0.42 + 0.06 * i),
        Paint()
          ..color = Color.lerp(tint, Colors.white, 0.35 + 0.1 * i)!.withValues(alpha: 0.28)
          ..maskFilter = MaskFilter.blur(BlurStyle.normal, r * 0.3),
      );
    }
    canvas.restore();

    // Specular highlight.
    canvas.drawCircle(
      c + Offset(-r * 0.35, -r * 0.4),
      r * 0.16,
      Paint()
        ..color = Colors.white.withValues(alpha: 0.55)
        ..maskFilter = MaskFilter.blur(BlurStyle.normal, r * 0.08),
    );

    // Unavailable: dashed ring.
    if (state == AiOrbState.unavailable) {
      final Paint dash = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..color = highlight.withValues(alpha: 0.5);
      for (int i = 0; i < 24; i += 2) {
        canvas.drawArc(
          Rect.fromCircle(center: c, radius: r * 1.2),
          i * math.pi / 12,
          math.pi / 16,
          false,
          dash,
        );
      }
    }
  }

  @override
  bool shouldRepaint(covariant _OrbPainter old) =>
      old.t != t || old.tint != tint || old.state != state;
}
