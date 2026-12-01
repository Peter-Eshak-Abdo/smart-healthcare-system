import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../theme/app_theme.dart';
import '../theme/motion_tokens.dart';
import '../theme/sh_colors.dart';

/// Result of verifying a prescription's Ed25519 signature.
enum RxSealState { verifying, authentic, offline, failed, grey }

/// Holographic authenticity seal: a rotating ring of text around a shield. When the state settles on
/// authentic / failed the seal "stamps" in with a spring bounce; a failed (forged) prescription also
/// gets crimson cracks across the shield. Presentation only: the verification itself happens in the
/// existing signature check.
class RxAuthenticitySeal extends StatefulWidget {
  const RxAuthenticitySeal({
    super.key,
    required this.state,
    this.size = 150,
    this.ringText,
  });

  final RxSealState state;
  final double size;

  /// Text printed around the ring. Defaults to the Arabic/English "digitally signed" line.
  final String? ringText;

  @override
  State<RxAuthenticitySeal> createState() => _RxAuthenticitySealState();
}

class _RxAuthenticitySealState extends State<RxAuthenticitySeal>
    with TickerProviderStateMixin {
  late final AnimationController _spin = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 24),
  );
  late final AnimationController _stamp = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 620),
  );

  @override
  void initState() {
    super.initState();
    if (_settled(widget.state)) _stamp.value = 1;
  }

  @override
  void didUpdateWidget(covariant RxAuthenticitySeal old) {
    super.didUpdateWidget(old);
    if (old.state != widget.state && _settled(widget.state)) {
      _stamp.forward(from: 0);
    }
  }

  static bool _settled(RxSealState s) =>
      s == RxSealState.authentic || s == RxSealState.failed;

  @override
  void dispose() {
    _spin.dispose();
    _stamp.dispose();
    super.dispose();
  }

  Color _tint(ShColors c) => switch (widget.state) {
    RxSealState.verifying => c.info,
    RxSealState.authentic => c.success,
    RxSealState.offline => c.warning,
    RxSealState.failed => c.danger,
    RxSealState.grey => c.mutedForeground,
  };

  IconData get _icon => switch (widget.state) {
    RxSealState.verifying => Icons.shield_outlined,
    RxSealState.authentic => Icons.verified_user,
    RxSealState.offline => Icons.cloud_off_outlined,
    RxSealState.failed => Icons.gpp_bad_outlined,
    RxSealState.grey => Icons.shield_outlined,
  };

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final bool still = MotionTokens.shouldReduceMotion(context);
    if (still) {
      _spin.stop();
      _stamp.value = 1;
    } else if (widget.state != RxSealState.grey && !_spin.isAnimating) {
      _spin.repeat();
    } else if (widget.state == RxSealState.grey) {
      _spin.stop();
    }

    final String text =
        widget.ringText ??
        switch (widget.state) {
          RxSealState.failed => ar ? 'تزوير مشتبه فيه · لا تصرف · ' : 'SUSPECTED FORGERY · DO NOT DISPENSE · ',
          RxSealState.offline => ar ? 'أوفلاين · نسخة محفوظة · ' : 'OFFLINE · SAVED COPY · ',
          RxSealState.verifying => ar ? 'جاري التحقق من التوقيع · ' : 'VERIFYING SIGNATURE · ',
          _ => ar ? 'روشتة أصلية وموثّقة رقمياً · Ed25519 · ' : 'GENUINE · DIGITALLY SIGNED · Ed25519 · ',
        };

    return Semantics(
      label: 'Prescription seal ${widget.state.name}',
      child: AnimatedBuilder(
        animation: Listenable.merge(<Listenable>[_spin, _stamp]),
        builder: (BuildContext context, Widget? _) {
          // Spring bounce: overshoot to ~1.15 then settle to 1.
          final double s = Curves.elasticOut.transform(_stamp.value);
          final double scale = _settled(widget.state) ? 0.7 + 0.3 * s : 1;
          return Opacity(
            opacity: _settled(widget.state) ? _stamp.value.clamp(0.0, 1.0) : 1,
            child: Transform.scale(
              scale: scale,
              child: SizedBox(
                width: widget.size,
                height: widget.size,
                child: CustomPaint(
                  painter: _SealPainter(
                    rotation: _spin.value * math.pi * 2,
                    tint: _tint(colors),
                    text: text,
                    cracked: widget.state == RxSealState.failed,
                    surface: colors.card,
                    textStyle: ShFonts.bodyStyle(
                      color: _tint(colors),
                      size: widget.size * 0.075,
                      weight: FontWeight.w700,
                    ),
                  ),
                  child: Center(
                    child: Icon(
                      _icon,
                      size: widget.size * 0.34,
                      color: _tint(colors),
                    ),
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _SealPainter extends CustomPainter {
  _SealPainter({
    required this.rotation,
    required this.tint,
    required this.text,
    required this.cracked,
    required this.surface,
    required this.textStyle,
  });

  final double rotation;
  final Color tint;
  final String text;
  final bool cracked;
  final Color surface;
  final TextStyle textStyle;

  @override
  void paint(Canvas canvas, Size size) {
    final Offset c = size.center(Offset.zero);
    final double r = size.width / 2;

    canvas.drawCircle(c, r, Paint()..color = surface);
    canvas.drawCircle(
      c,
      r,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..color = tint.withValues(alpha: 0.9),
    );
    canvas.drawCircle(
      c,
      r * 0.62,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5
        ..color = tint.withValues(alpha: 0.5),
    );
    // Holographic wash.
    canvas.drawCircle(
      c,
      r * 0.62,
      Paint()
        ..shader = SweepGradient(
          transform: GradientRotation(rotation),
          colors: <Color>[
            tint.withValues(alpha: 0.18),
            tint.withValues(alpha: 0.02),
            tint.withValues(alpha: 0.18),
          ],
        ).createShader(Rect.fromCircle(center: c, radius: r * 0.62)),
    );

    // Rotating text ring, one glyph at a time along the circle.
    final List<String> glyphs = text.runes.map(String.fromCharCode).toList();
    final double step = (math.pi * 2) / glyphs.length;
    final double ringR = r * 0.81;
    for (int i = 0; i < glyphs.length; i++) {
      final double a = rotation + i * step - math.pi / 2;
      final TextPainter tp = TextPainter(
        text: TextSpan(text: glyphs[i], style: textStyle),
        textDirection: TextDirection.ltr,
      )..layout();
      canvas.save();
      canvas.translate(c.dx + math.cos(a) * ringR, c.dy + math.sin(a) * ringR);
      canvas.rotate(a + math.pi / 2);
      tp.paint(canvas, Offset(-tp.width / 2, -tp.height / 2));
      canvas.restore();
    }

    // Cracks for a forged prescription.
    if (cracked) {
      final Paint crack = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.4
        ..strokeCap = StrokeCap.round
        ..color = tint;
      const List<List<Offset>> lines = <List<Offset>>[
        <Offset>[Offset(-0.1, -0.55), Offset(0.05, -0.2), Offset(-0.08, 0.05), Offset(0.12, 0.35), Offset(0.0, 0.58)],
        <Offset>[Offset(0.05, -0.2), Offset(0.32, -0.12), Offset(0.5, -0.3)],
        <Offset>[Offset(-0.08, 0.05), Offset(-0.34, 0.14), Offset(-0.52, 0.04)],
      ];
      for (final List<Offset> pts in lines) {
        final Path p = Path();
        for (int i = 0; i < pts.length; i++) {
          final Offset o = c + pts[i] * r;
          i == 0 ? p.moveTo(o.dx, o.dy) : p.lineTo(o.dx, o.dy);
        }
        canvas.drawPath(p, crack);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _SealPainter old) =>
      old.rotation != rotation || old.tint != tint || old.text != text || old.cracked != cracked;
}
