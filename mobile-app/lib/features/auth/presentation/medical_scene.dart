import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/motion_tokens.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/holo_skeleton.dart';
import '../../../core/widgets/sh_logo.dart';

const Map<String, IconData> roleIcons = <String, IconData>{
  'patient': Icons.person_outline,
  'doctor': Icons.medical_services_outlined,
  'pharmacist': Icons.medication_outlined,
  'paramedic': Icons.emergency_outlined,
  'admin': Icons.apartment_outlined,
};

/// The light of the scene follows the chosen role.
Color roleLight(ShColors c, String role) => switch (role) {
      'doctor' => c.ai,
      'pharmacist' => c.success,
      'paramedic' => c.danger,
      'admin' => c.warning,
      _ => c.primary,
    };

/// Shield, health card, double helix and pulse floating at different depths, drawn with plain 3D transforms. It leans
/// towards the finger or the mouse. It floats for a while and then rests, to spare the battery; with reduced motion it
/// is a still picture.
class MedicalScene extends StatefulWidget {
  const MedicalScene({super.key, required this.role, this.height = 190});

  final String role;
  final double height;

  @override
  State<MedicalScene> createState() => _MedicalSceneState();
}

class _MedicalSceneState extends State<MedicalScene> with SingleTickerProviderStateMixin {
  static const int _turns = 3;
  late final AnimationController _float = AnimationController(vsync: this, duration: const Duration(seconds: 6 * _turns));
  Offset _lean = Offset.zero;
  bool _still = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _still = !MotionTokens.is3D(context);
    if (_still) {
      _float
        ..stop()
        ..value = 0;
    } else if (_float.value == 0) {
      _float.forward();
    }
  }

  @override
  void didUpdateWidget(MedicalScene old) {
    super.didUpdateWidget(old);
    if (old.role != widget.role && !_still) _float.forward(from: 0);
  }

  @override
  void dispose() {
    _float.dispose();
    super.dispose();
  }

  void _follow(Offset at, Size size) {
    if (_still) return;
    setState(() => _lean = Offset((at.dx / size.width * 2 - 1).clamp(-1, 1), (at.dy / size.height * 2 - 1).clamp(-1, 1)));
    if (!_float.isAnimating) _float.forward(from: 0);
  }

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    return ExcludeSemantics(
      child: TweenAnimationBuilder<Color?>(
        tween: ColorTween(end: roleLight(c, widget.role)),
        duration: MotionTokens.slow,
        builder: (BuildContext context, Color? light, _) => LayoutBuilder(
          builder: (BuildContext context, BoxConstraints box) {
            final Size size = Size(box.maxWidth, widget.height);
            return MouseRegion(
              onHover: (e) => _follow(e.localPosition, size),
              child: Listener(
                onPointerMove: (PointerMoveEvent e) => _follow(e.localPosition, size),
                child: SizedBox(
                  key: const Key('medical-scene'),
                  height: widget.height,
                  child: ClipRect(
                    child: RepaintBoundary(
                      child: AnimatedBuilder(
                        animation: _float,
                        builder: (BuildContext context, _) => _world(c, light!),
                      ),
                    ),
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _world(ShColors c, Color light) {
    final double turn = _float.value * _turns * 2 * math.pi;
    final double u = widget.height / 190;
    // Nearer things move more: that is what makes the depth.
    Widget at(double x, double y, double depth, double phase, Widget child) => Align(
          alignment: Alignment(x, y),
          child: Transform(
            alignment: Alignment.center,
            transform: Matrix4.identity()
              ..setEntry(3, 2, 0.0016)
              ..translateByDouble(_lean.dx * 14 * depth, _lean.dy * 10 * depth + math.sin(turn + phase) * 5 * depth, 0, 1)
              ..rotateY(_lean.dx * 0.30 + 0.10 * math.sin(turn + phase))
              ..rotateX(-_lean.dy * 0.22),
            child: child,
          ),
        );
    Widget glass(Widget child, {double w = 0, double pad = 10}) => Container(
          width: w == 0 ? null : w * u,
          padding: EdgeInsets.all(pad * u),
          decoration: BoxDecoration(
            color: c.card.withValues(alpha: 0.82),
            borderRadius: BorderRadius.circular(ShRadii.md),
            border: Border.all(color: light.withValues(alpha: 0.55)),
            boxShadow: <BoxShadow>[BoxShadow(color: light.withValues(alpha: 0.25), blurRadius: 22)],
          ),
          child: child,
        );
    Widget line(double width, double alpha) => Container(
          width: width * u,
          height: 5 * u,
          decoration: BoxDecoration(color: c.foreground.withValues(alpha: alpha), borderRadius: BorderRadius.circular(9)),
        );
    return Stack(
      fit: StackFit.expand,
      children: <Widget>[
        DecoratedBox(
          decoration: BoxDecoration(
            gradient: RadialGradient(colors: <Color>[light.withValues(alpha: 0.30), light.withValues(alpha: 0)], radius: 0.75),
          ),
        ),
        at(-0.86, 0, 0.5, 0, CustomPaint(size: Size(46 * u, 150 * u), painter: _HelixPainter(turn / 2, light, c.info))),
        at(
          0,
          0,
          1,
          1,
          Stack(
            alignment: Alignment.center,
            children: <Widget>[
              for (final double k in const <double>[0, 0.5])
                Builder(builder: (_) {
                  final double r = _still ? k : (_float.value * _turns * 2 + k) % 1;
                  return Container(
                    width: (96 + 58 * r) * u,
                    height: (96 + 58 * r) * u,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(color: light.withValues(alpha: (1 - r) * 0.6), width: 1.6),
                    ),
                  );
                }),
              ShLogoMark(size: 92 * u),
            ],
          ),
        ),
        at(
          0.84,
          -0.62,
          1.5,
          2.1,
          glass(
            w: 92,
            Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: <Widget>[
                    Icon(roleIcons[widget.role], size: 20 * u, color: light),
                    Text(
                      'O+',
                      textDirection: TextDirection.ltr,
                      textScaler: TextScaler.noScaling,
                      style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14 * u, color: light),
                    ),
                  ],
                ),
                SizedBox(height: 9 * u),
                line(60, 0.5),
                SizedBox(height: 5 * u),
                line(38, 0.25),
              ],
            ),
          ),
        ),
        at(
          0.78,
          0.72,
          1.8,
          3.4,
          glass(
            SizedBox(
              width: 76 * u,
              height: 24 * u,
              child: CustomPaint(painter: EcgPainter(_still ? 0.5 : (_float.value * _turns * 3) % 1, light, width: 2.2)),
            ),
          ),
        ),
      ],
    );
  }
}

class _HelixPainter extends CustomPainter {
  const _HelixPainter(this.turn, this.a, this.b);

  final double turn;
  final Color a;
  final Color b;

  @override
  void paint(Canvas canvas, Size size) {
    const int rungs = 11;
    for (int i = 0; i < rungs; i++) {
      final double angle = turn + i * 0.55;
      final double y = size.height * (i + 0.5) / rungs;
      final double dx = math.cos(angle) * size.width / 2;
      final double near = (math.sin(angle) + 1) / 2;
      final Offset p = Offset(size.width / 2 + dx, y);
      final Offset q = Offset(size.width / 2 - dx, y);
      canvas.drawLine(
        p,
        q,
        Paint()
          ..color = a.withValues(alpha: 0.30)
          ..strokeWidth = 1.5,
      );
      canvas.drawCircle(p, 2.4 + 2 * near, Paint()..color = a.withValues(alpha: 0.5 + 0.5 * near));
      canvas.drawCircle(q, 4.4 - 2 * near, Paint()..color = b.withValues(alpha: 1 - 0.5 * near));
    }
  }

  @override
  bool shouldRepaint(covariant _HelixPainter old) => old.turn != turn || old.a != a || old.b != b;
}
