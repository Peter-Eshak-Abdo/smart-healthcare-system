import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../theme/app_theme.dart';
import '../theme/motion_tokens.dart';
import '../theme/sh_colors.dart';

/// What the user is pointing the camera at.
enum VisionMode { lab, paperRx, medicineBox }

extension VisionModeLabels on VisionMode {
  String label(bool ar) => switch (this) {
    VisionMode.lab => ar ? 'تحليل طبي' : 'Lab report',
    VisionMode.paperRx => ar ? 'روشتة ورقية' : 'Paper Rx',
    VisionMode.medicineBox => ar ? 'علبة دواء' : 'Medicine box',
  };

  IconData get icon => switch (this) {
    VisionMode.lab => Icons.biotech_outlined,
    VisionMode.paperRx => Icons.description_outlined,
    VisionMode.medicineBox => Icons.medication_outlined,
  };
}

/// Animated viewfinder: corner brackets, a laser sweep and a three-way mode switcher. [child] is the
/// live camera preview (or a placeholder); this widget only draws the framing chrome.
class SmartVisionScanner extends StatefulWidget {
  const SmartVisionScanner({
    super.key,
    required this.mode,
    required this.onModeChanged,
    this.child,
    this.height = 340,
  });

  final VisionMode mode;
  final ValueChanged<VisionMode> onModeChanged;
  final Widget? child;
  final double height;

  @override
  State<SmartVisionScanner> createState() => _SmartVisionScannerState();
}

class _SmartVisionScannerState extends State<SmartVisionScanner>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2200),
  );

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final bool still = MotionTokens.shouldReduceMotion(context);
    if (still) {
      _ctrl
        ..stop()
        ..value = 0.5;
    } else if (!_ctrl.isAnimating) {
      _ctrl.repeat(reverse: true);
    }

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        SegmentedButton<VisionMode>(
          showSelectedIcon: false,
          // Explicit colors: the default selected fill is a dark tint, which left the selected
          // label (dark on dark) nearly unreadable in the Dark theme.
          style: SegmentedButton.styleFrom(
            foregroundColor: colors.foreground,
            selectedBackgroundColor: colors.primary,
            selectedForegroundColor: colors.primaryForeground,
            side: BorderSide(color: colors.border),
          ),
          segments: VisionMode.values
              .map(
                (VisionMode m) => ButtonSegment<VisionMode>(
                  value: m,
                  icon: Icon(m.icon, size: 18),
                  label: Text(m.label(ar)),
                ),
              )
              .toList(),
          selected: <VisionMode>{widget.mode},
          onSelectionChanged: (Set<VisionMode> s) =>
              widget.onModeChanged(s.first),
        ),
        const SizedBox(height: 14),
        ClipRRect(
          borderRadius: BorderRadius.circular(ShRadii.lg),
          child: SizedBox(
            height: widget.height,
            child: Stack(
              fit: StackFit.expand,
              children: <Widget>[
                ColoredBox(color: colors.sunk),
                if (widget.child != null) widget.child!,
                AnimatedBuilder(
                  animation: _ctrl,
                  builder: (BuildContext context, Widget? _) => CustomPaint(
                    painter: _ViewfinderPainter(
                      t: _ctrl.value,
                      color: colors.primary,
                      mode: widget.mode,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _ViewfinderPainter extends CustomPainter {
  _ViewfinderPainter({required this.t, required this.color, required this.mode});

  final double t;
  final Color color;
  final VisionMode mode;

  @override
  void paint(Canvas canvas, Size size) {
    // Framing rectangle depends on what is being scanned (documents are portrait, boxes squarer).
    final double w = size.width * (mode == VisionMode.medicineBox ? 0.62 : 0.74);
    final double h = size.height * (mode == VisionMode.paperRx ? 0.86 : 0.7);
    final Rect f = Rect.fromCenter(center: size.center(Offset.zero), width: w, height: h);

    // Dim outside the frame.
    canvas.drawPath(
      Path.combine(
        PathOperation.difference,
        Path()..addRect(Offset.zero & size),
        Path()..addRRect(RRect.fromRectAndRadius(f, const Radius.circular(14))),
      ),
      Paint()..color = Colors.black.withValues(alpha: 0.35),
    );

    // Corner brackets.
    final Paint b = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round
      ..color = color;
    const double len = 26;
    for (final Offset corner in <Offset>[f.topLeft, f.topRight, f.bottomLeft, f.bottomRight]) {
      final double sx = corner.dx == f.left ? 1 : -1;
      final double sy = corner.dy == f.top ? 1 : -1;
      canvas.drawLine(corner, corner + Offset(sx * len, 0), b);
      canvas.drawLine(corner, corner + Offset(0, sy * len), b);
    }

    // Laser sweep.
    final double y = f.top + 10 + (f.height - 20) * t;
    canvas.drawLine(
      Offset(f.left + 8, y),
      Offset(f.right - 8, y),
      Paint()
        ..strokeWidth = 2.5
        ..color = color
        ..maskFilter = const MaskFilter.blur(BlurStyle.solid, 3),
    );
    canvas.drawRect(
      Rect.fromLTRB(f.left + 8, y - 30 * math.sin(t * math.pi), f.right - 8, y),
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: <Color>[color.withValues(alpha: 0), color.withValues(alpha: 0.22)],
        ).createShader(Rect.fromLTRB(f.left, y - 30, f.right, y)),
    );
  }

  @override
  bool shouldRepaint(covariant _ViewfinderPainter old) =>
      old.t != t || old.color != color || old.mode != mode;
}
