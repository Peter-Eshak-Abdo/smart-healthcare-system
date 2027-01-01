import 'package:material_ui/material_ui.dart';

import '../brand/role_icon.dart';
import '../theme/sh_colors.dart';

enum ShLogoVariant { dark, light, emergency }

/// Official SmartHealth shield mark (Stitch 00. Brand Logo & Component Kit), painted natively so
/// it needs no SVG dependency and renders identically on Android, iOS, Web and Desktop.
class ShLogoMark extends StatelessWidget {
  const ShLogoMark({
    super.key,
    this.variant = ShLogoVariant.dark,
    this.size = 40,
  });

  final ShLogoVariant variant;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'SmartHealth',
      // Somebody who is signed in sees the emblem of the role; an emergency always looks the same.
      child: ValueListenableBuilder<String?>(
        valueListenable: activeRole,
        builder: (BuildContext context, String? role, Widget? plain) => role == null || variant == ShLogoVariant.emergency
            ? plain!
            : Image.asset('assets/roles/$role.png', key: Key('emblem-$role'), width: size, height: size, excludeFromSemantics: true, errorBuilder: (_, _, _) => plain!),
        child: CustomPaint(size: Size.square(size), painter: _ShLogoPainter(variant)),
      ),
    );
  }
}

/// Mark + bilingual wordmark lockup, following the active theme colors.
class ShLogo extends StatelessWidget {
  const ShLogo({
    super.key,
    this.variant = ShLogoVariant.dark,
    this.size = 40,
    this.compact = false,
    this.name = 'سمارت هيلث',
    this.tagline,
  });

  final ShLogoVariant variant;
  final double size;
  final bool compact;
  final String name;
  final String? tagline;

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    final String sub =
        tagline ??
        (variant == ShLogoVariant.emergency ? 'EMERGENCY' : 'SmartHealth');
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        ShLogoMark(variant: variant, size: size),
        if (!compact) ...<Widget>[
          const SizedBox(width: 12),
          Flexible(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  variant == ShLogoVariant.emergency ? '$name ER' : name,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                Text(
                  sub,
                  textDirection: TextDirection.ltr,
                  style: TextStyle(fontSize: 12, color: colors.mutedForeground),
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }
}

class _ShLogoPainter extends CustomPainter {
  const _ShLogoPainter(this.variant);

  final ShLogoVariant variant;

  @override
  void paint(Canvas canvas, Size size) {
    final double s = size.width / 48;
    canvas.save();
    canvas.scale(s);

    final Path shield = Path()
      ..moveTo(24, 4)
      ..lineTo(40, 10)
      ..lineTo(40, 22)
      ..cubicTo(40, 32.5, 33, 41, 24, 44)
      ..cubicTo(15, 41, 8, 32.5, 8, 22)
      ..lineTo(8, 10)
      ..close();

    final Paint fill = Paint()..style = PaintingStyle.fill;
    switch (variant) {
      case ShLogoVariant.dark:
        fill.shader = LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: <Color>[ShColors.dark.primary, ShColors.dark.info],
        ).createShader(const Rect.fromLTWH(0, 0, 48, 48));
      case ShLogoVariant.light:
        fill.color = ShColors.light.primary;
      case ShLogoVariant.emergency:
        fill.color = ShColors.emergency.danger;
    }
    canvas.drawPath(shield, fill);

    final bool emergency = variant == ShLogoVariant.emergency;
    final Paint stroke = Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    if (!emergency) {
      stroke
        ..color = Colors.white.withValues(
          alpha: variant == ShLogoVariant.dark ? 0.9 : 1,
        )
        ..strokeWidth = 2;
      canvas.drawCircle(const Offset(24, 23), 8, stroke);
    }

    final Path pulse = Path()
      ..moveTo(15, 23)
      ..lineTo(20, 23)
      ..lineTo(22.5, 17.5)
      ..lineTo(25.5, 28.5)
      ..lineTo(28, 23)
      ..lineTo(33, 23);
    stroke
      ..color = emergency ? ShColors.emergency.background : Colors.white
      ..strokeWidth = emergency ? 2.5 : 2.2;
    canvas.drawPath(pulse, stroke);
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _ShLogoPainter oldDelegate) =>
      oldDelegate.variant != variant;
}
