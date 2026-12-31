import 'dart:math' as math;

import 'package:flutter/gestures.dart' show PointerHoverEvent;

import 'package:material_ui/material_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../theme/app_theme.dart';
import '../theme/motion_tokens.dart';
import '../theme/sh_colors.dart';
import 'sh_bdi.dart';
import 'sh_logo.dart';

/// Holographic Medical ID card (UI-08 `.idcard`): perspective tilt that follows the mouse
/// (web/desktop) or a drag (touch), a front/back flip on tap (QR on the back), a guilloché pattern
/// and an iridescent sheen that tracks the pointer. Under Reduced Motion or the Emergency theme it
/// renders flat and flips without animation.
class MedicalIdCard3D extends StatefulWidget {
  const MedicalIdCard3D({
    super.key,
    required this.fullName,
    required this.mrn,
    required this.bloodType,
    required this.allergies,
    this.qrPayload,
    this.emergencyMode = false,
  });

  final String fullName;
  final String mrn;
  final String bloodType;
  final List<String> allergies;
  final String? qrPayload;
  final bool emergencyMode;

  @override
  State<MedicalIdCard3D> createState() => _MedicalIdCard3DState();
}

class _MedicalIdCard3DState extends State<MedicalIdCard3D> {
  static const double _maxTiltX = 0.20;
  static const double _maxTiltY = 0.26;

  double _rotX = 0;
  double _rotY = 0;
  Offset _pointer = const Offset(0.5, 0.3); // 0..1 within the card
  bool _flipped = false;

  void _track(Offset local, Size size) {
    if (size.isEmpty) return;
    final double nx = (local.dx / size.width).clamp(0.0, 1.0);
    final double ny = (local.dy / size.height).clamp(0.0, 1.0);
    setState(() {
      _pointer = Offset(nx, ny);
      _rotY = (nx - 0.5) * 2 * _maxTiltY;
      _rotX = -(ny - 0.5) * 2 * _maxTiltX;
    });
  }

  void _reset() => setState(() {
    _rotX = 0;
    _rotY = 0;
    _pointer = const Offset(0.5, 0.3);
  });

  @override
  Widget build(BuildContext context) {
    final bool reduced = MotionTokens.shouldReduceMotion(
      context,
      emergency: widget.emergencyMode,
    );
    final Duration flipTime = reduced
        ? Duration.zero
        : const Duration(milliseconds: 520);

    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints box) {
        final double w = box.maxWidth.isFinite ? box.maxWidth : 360;
        final Size size = Size(w, w / 1.586);
        Widget card = TweenAnimationBuilder<double>(
          tween: Tween<double>(end: _flipped ? math.pi : 0),
          duration: flipTime,
          curve: Curves.easeOutCubic,
          builder: (BuildContext context, double angle, Widget? _) {
            final bool showBack = angle > math.pi / 2;
            return Transform(
              alignment: Alignment.center,
              transform: Matrix4.identity()
                ..setEntry(3, 2, 0.001)
                ..rotateX(reduced ? 0 : _rotX)
                ..rotateY(angle + (reduced ? 0 : _rotY)),
              child: showBack
                  ? Transform(
                      alignment: Alignment.center,
                      transform: Matrix4.rotationY(math.pi),
                      child: _Back(
                        payload: widget.qrPayload,
                        mrn: widget.mrn,
                        emergency: widget.emergencyMode,
                      ),
                    )
                  : _Front(
                      fullName: widget.fullName,
                      mrn: widget.mrn,
                      bloodType: widget.bloodType,
                      allergies: widget.allergies,
                      emergency: widget.emergencyMode,
                      pointer: reduced ? const Offset(0.5, 0.3) : _pointer,
                    ),
            );
          },
        );

        card = Semantics(
          button: true,
          label: widget.fullName,
          child: AspectRatio(aspectRatio: 1.586, child: card),
        );
        if (reduced) {
          return GestureDetector(
            onTap: () => setState(() => _flipped = !_flipped),
            child: card,
          );
        }
        return MouseRegion(
          onHover: (PointerHoverEvent e) => _track(e.localPosition, size),
          onExit: (_) => _reset(),
          child: GestureDetector(
            onTap: () => setState(() => _flipped = !_flipped),
            onPanUpdate: (DragUpdateDetails d) => _track(d.localPosition, size),
            onPanEnd: (_) => _reset(),
            child: card,
          ),
        );
      },
    );
  }
}

class _Front extends StatelessWidget {
  const _Front({
    required this.fullName,
    required this.mrn,
    required this.bloodType,
    required this.allergies,
    required this.emergency,
    required this.pointer,
  });

  final String fullName;
  final String mrn;
  final String bloodType;
  final List<String> allergies;
  final bool emergency;
  final Offset pointer;

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    final bool dark = Theme.of(context).brightness == Brightness.dark;
    final TextTheme text = Theme.of(context).textTheme;
    final Color ink = emergency ? colors.foreground : Colors.white;
    final Alignment spot = Alignment(pointer.dx * 2 - 1, pointer.dy * 2 - 1);

    final BoxDecoration face = emergency
        ? BoxDecoration(
            color: colors.card,
            borderRadius: BorderRadius.circular(ShRadii.lg),
            border: Border.all(color: colors.danger, width: 2),
          )
        : BoxDecoration(
            borderRadius: BorderRadius.circular(ShRadii.lg),
            gradient: LinearGradient(
              begin: AlignmentDirectional.topStart,
              end: AlignmentDirectional.bottomEnd,
              colors: dark
                  ? const <Color>[Color(0xFF1D4ED8), Color(0xFF0F766E)]
                  : const <Color>[Color(0xFF2563EB), Color(0xFF0D9488)],
            ),
            boxShadow: <BoxShadow>[
              BoxShadow(
                color: colors.primary.withValues(alpha: 0.35),
                blurRadius: 40,
                spreadRadius: -12,
                offset: const Offset(0, 24),
              ),
            ],
          );

    return DecoratedBox(
      decoration: face,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(ShRadii.lg),
        child: Stack(
          fit: StackFit.expand,
          children: <Widget>[
            if (!emergency) ...<Widget>[
              const CustomPaint(painter: _GuillochePainter()),
              // Iridescent foil that follows the pointer.
              Opacity(
                opacity: 0.3,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: SweepGradient(
                      center: spot,
                      colors: const <Color>[
                        Color(0xFFFF9AD5),
                        Color(0xFF9AE6FF),
                        Color(0xFFB4FF9A),
                        Color(0xFFFFF59A),
                        Color(0xFFFF9AD5),
                      ],
                    ),
                  ),
                ),
              ),
              DecoratedBox(
                decoration: BoxDecoration(
                  gradient: RadialGradient(
                    center: spot,
                    radius: 0.9,
                    colors: <Color>[
                      Colors.white.withValues(alpha: 0.28),
                      Colors.transparent,
                    ],
                  ),
                ),
              ),
            ],
            Padding(
              padding: const EdgeInsetsDirectional.fromSTEB(18, 14, 18, 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      const ShLogoMark(size: 24),
                      const SizedBox(width: 8),
                      Flexible(
                        child: Text(
                          'SmartHealth Medical ID',
                          textDirection: TextDirection.ltr,
                          overflow: TextOverflow.ellipsis,
                          style: ShFonts.bodyStyle(
                            color: ink.withValues(alpha: 0.85),
                            size: 11,
                            weight: FontWeight.w600,
                          ),
                        ),
                      ),
                      const Spacer(),
                      Icon(Icons.verified, size: 16, color: colors.success),
                    ],
                  ),
                  const Spacer(),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: <Widget>[
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(
                              fullName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: text.titleLarge?.copyWith(color: ink),
                            ),
                            const SizedBox(height: 2),
                            ShBdi(
                              mrn,
                              style: ShFonts.monoStyle(
                                color: ink.withValues(alpha: 0.85),
                                size: 12,
                                weight: FontWeight.w700,
                              ),
                            ),
                          ],
                        ),
                      ),
                      // Giant self-reported blood type.
                      Container(
                        padding: const EdgeInsetsDirectional.symmetric(
                          horizontal: 14,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: ShBdi(
                          bloodType == 'unknown' ? '?' : bloodType,
                          style: ShFonts.numberStyle(
                            color: const Color(0xFFB91C1C),
                            size: 26,
                            weight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: allergies
                        .map(
                          (String a) => Container(
                            padding: const EdgeInsetsDirectional.symmetric(
                              horizontal: 10,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: colors.danger,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: <Widget>[
                                Icon(
                                  Icons.warning_amber_rounded,
                                  size: 14,
                                  color: colors.primaryForeground,
                                ),
                                const SizedBox(width: 4),
                                Flexible(
                                  child: Text(
                                    a,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: ShFonts.bodyStyle(
                                      color: colors.primaryForeground,
                                      size: 12,
                                      weight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        )
                        .toList(),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Back extends StatelessWidget {
  const _Back({
    required this.payload,
    required this.mrn,
    required this.emergency,
  });

  final String? payload;
  final String mrn;
  final bool emergency;

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(ShRadii.lg),
        border: emergency ? Border.all(color: colors.danger, width: 2) : null,
      ),
      child: Padding(
        padding: const EdgeInsetsDirectional.all(14),
        child: Row(
          children: <Widget>[
            if (payload != null && payload!.isNotEmpty)
              AspectRatio(
                aspectRatio: 1,
                child: QrImageView(
                  data: payload!,
                  version: QrVersions.auto,
                  backgroundColor: Colors.white,
                ),
              )
            else
              const Icon(Icons.qr_code_2, size: 96, color: Colors.black54),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    'SHEC1 · Emergency QR',
                    textDirection: TextDirection.ltr,
                    style: ShFonts.bodyStyle(
                      color: Colors.black87,
                      size: 12,
                      weight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 4),
                  ShBdi(
                    mrn,
                    style: ShFonts.monoStyle(color: Colors.black54, size: 11),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Fine guilloché: concentric hairlines, like banknote security printing.
class _GuillochePainter extends CustomPainter {
  const _GuillochePainter();

  @override
  void paint(Canvas canvas, Size size) {
    final Paint paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = Colors.white.withValues(alpha: 0.09);
    final Offset center = Offset(size.width * 0.7, size.height * 1.2);
    for (double r = 8; r < size.longestSide * 1.4; r += 7) {
      canvas.drawCircle(center, r, paint);
    }
  }

  @override
  bool shouldRepaint(covariant _GuillochePainter oldDelegate) => false;
}
