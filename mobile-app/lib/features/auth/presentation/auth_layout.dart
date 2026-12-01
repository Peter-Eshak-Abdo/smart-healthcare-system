import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/motion_tokens.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/medical_id_card_3d.dart';
import '../../../core/widgets/sh_logo.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../l10n/app_localizations.dart';

/// Breakpoint where the auth screens switch from a centered glass card (mobile) to the flagship
/// split layout: form on the inline-start side, brand showcase with a live 3D Medical ID card on
/// the other (Stitch screens 02a/02b + UI-08).
const double kAuthSplitBreakpoint = 900;

/// Presentation-only shell shared by login and sign-up. Owns no state or data access.
class AuthLayout extends StatelessWidget {
  const AuthLayout({
    super.key,
    required this.title,
    required this.subtitle,
    required this.child,
    this.actions = const <Widget>[],
    this.formWidth = 460,
    this.dock,
  });

  final String title;
  final String subtitle;
  final Widget child;
  final List<Widget> actions;
  final double formWidth;

  /// Bottom area of the form card (emergency-card dock, APK pill).
  final Widget? dock;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final TextTheme text = Theme.of(context).textTheme;
    final ShColors colors = context.shColors;

    final Widget form = ShGlassCard(
      radius: ShRadii.xl,
      padding: const EdgeInsetsDirectional.all(28),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 12,
            runSpacing: 12,
            children: <Widget>[
              ShLogo(name: l10n.appName, size: 42),
              ShStatusPill(
                label: l10n.authSecureBadge,
                icon: Icons.verified_user_outlined,
                tone: ShPillTone.success,
              ),
            ],
          ),
          const SizedBox(height: 26),
          Text(title, style: text.headlineLarge),
          const SizedBox(height: 6),
          Text(
            subtitle,
            style: text.bodyMedium?.copyWith(color: colors.mutedForeground),
          ),
          const SizedBox(height: 22),
          child,
          if (dock != null) ...<Widget>[const SizedBox(height: 18), dock!],
        ],
      ),
    );

    return Scaffold(
      body: LayoutBuilder(
        builder: (BuildContext context, BoxConstraints box) {
          final bool split = box.maxWidth >= kAuthSplitBreakpoint;
          final Widget formColumn = SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: EdgeInsetsDirectional.symmetric(
                  horizontal: split ? 40 : 16,
                  vertical: 24,
                ),
                child: ConstrainedBox(
                  constraints: BoxConstraints(maxWidth: formWidth),
                  child: form,
                ),
              ),
            ),
          );
          return Stack(
            children: <Widget>[
              Positioned.fill(
                child: IgnorePointer(
                  child: CustomPaint(painter: LatticePainter(colors.primary)),
                ),
              ),
              if (split)
                Row(
                  children: <Widget>[
                    Expanded(flex: 5, child: formColumn),
                    const Expanded(flex: 6, child: _Showcase()),
                  ],
                )
              else
                formColumn,
              PositionedDirectional(
                top: 8,
                end: 12,
                child: SafeArea(child: Row(children: actions)),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// Brand showcase: big logo, value proposition, the live 3D holographic Medical ID card, trust badges.
class _Showcase extends StatelessWidget {
  const _Showcase();

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final TextTheme text = Theme.of(context).textTheme;
    final ShColors colors = context.shColors;
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';

    return DecoratedBox(
      decoration: BoxDecoration(
        color: colors.card.withValues(alpha: 0.45),
        border: BorderDirectional(start: BorderSide(color: colors.border)),
      ),
      child: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsetsDirectional.all(48),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 520),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  const LivingShield(),
                  const SizedBox(height: 20),
                  Text(
                    l10n.authShowcaseKicker,
                    style: text.labelMedium?.copyWith(color: colors.info),
                  ),
                  const SizedBox(height: 8),
                  Text(l10n.authShowcaseTitle, style: text.displaySmall),
                  const SizedBox(height: 12),
                  Text(
                    l10n.authShowcaseBody,
                    style: text.bodyLarge?.copyWith(
                      color: colors.mutedForeground,
                    ),
                  ),
                  const SizedBox(height: 32),
                  MedicalIdCard3D(
                    fullName: ar ? 'أحمد حسن' : 'Ahmed Hassan',
                    mrn: 'SH-EG-000102',
                    bloodType: 'O+',
                    allergies: <String>[ar ? 'بنسلين' : 'Penicillin'],
                    qrPayload: 'SHEC1.preview',
                  ),
                  const SizedBox(height: 28),
                  Wrap(
                    spacing: 10,
                    runSpacing: 10,
                    children: <Widget>[
                      ShStatusPill(
                        label: l10n.authTrustEncrypted,
                        icon: Icons.lock_outline,
                        tone: ShPillTone.success,
                      ),
                      ShStatusPill(
                        label: l10n.authTrustSigned,
                        icon: Icons.verified_outlined,
                        tone: ShPillTone.info,
                      ),
                      ShStatusPill(
                        label: l10n.authTrustAudit,
                        icon: Icons.fact_check_outlined,
                        tone: ShPillTone.warning,
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}


/// Faint interlaced eight-point-star lattice (the geometry of Egyptian mashrabiya screens and tile
/// work), drawn very softly so it adds depth without decoration noise.
class LatticePainter extends CustomPainter {
  const LatticePainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    const double cell = 96;
    final Paint line = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = color.withValues(alpha: 0.055);
    for (double y = -cell; y < size.height + cell; y += cell) {
      for (double x = -cell; x < size.width + cell; x += cell) {
        final Offset c = Offset(x + cell / 2, y + cell / 2);
        const double r = cell * 0.36;
        for (final double a in <double>[0, math.pi / 4]) {
          final Path sq = Path();
          for (int i = 0; i < 4; i++) {
            final double ang = a + i * math.pi / 2;
            final Offset o = c + Offset(math.cos(ang), math.sin(ang)) * r * 1.2;
            i == 0 ? sq.moveTo(o.dx, o.dy) : sq.lineTo(o.dx, o.dy);
          }
          sq.close();
          canvas.drawPath(sq, line);
        }
        canvas.drawCircle(c, r * 0.5, line);
      }
    }
  }

  @override
  bool shouldRepaint(covariant LatticePainter old) => old.color != color;
}

/// Brand shield with a slow heartbeat: a soft expanding ring and an ECG line that draws itself.
class LivingShield extends StatefulWidget {
  const LivingShield({super.key});

  @override
  State<LivingShield> createState() => LivingShieldState();
}

class LivingShieldState extends State<LivingShield>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2600),
  );

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    if (MotionTokens.shouldReduceMotion(context)) {
      _ctrl
        ..stop()
        ..value = 0.55;
    } else if (!_ctrl.isAnimating) {
      _ctrl.repeat();
    }
    return SizedBox(
      height: 84,
      child: Row(
        children: <Widget>[
          SizedBox(
            width: 84,
            height: 84,
            child: AnimatedBuilder(
              animation: _ctrl,
              builder: (BuildContext context, Widget? _) {
                final double t = _ctrl.value;
                final double beat = 1 + 0.06 * math.sin(t * math.pi * 2);
                return Stack(
                  alignment: Alignment.center,
                  children: <Widget>[
                    Container(
                      width: 56 + 36 * t,
                      height: 56 + 36 * t,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.all(
                          color: colors.info.withValues(alpha: (1 - t) * 0.5),
                          width: 2,
                        ),
                      ),
                    ),
                    Transform.scale(scale: beat, child: const ShLogoMark(size: 56)),
                  ],
                );
              },
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: AnimatedBuilder(
              animation: _ctrl,
              builder: (BuildContext context, Widget? _) => CustomPaint(
                size: const Size(double.infinity, 44),
                painter: _EcgPainter(_ctrl.value, colors.info),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _EcgPainter extends CustomPainter {
  const _EcgPainter(this.t, this.color);

  final double t;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final double mid = size.height / 2;
    final Path path = Path()..moveTo(0, mid);
    const int n = 120;
    for (int i = 1; i <= n; i++) {
      final double x = size.width * i / n;
      final double u = (i / n * 3) % 1; // three beats across the width
      double y = 0;
      if (u > 0.40 && u < 0.46) y = -0.25 * math.sin((u - 0.40) / 0.06 * math.pi);
      if (u >= 0.46 && u < 0.52) y = 1.0 * math.sin((u - 0.46) / 0.06 * math.pi);
      if (u >= 0.52 && u < 0.58) y = -0.45 * math.sin((u - 0.52) / 0.06 * math.pi);
      path.lineTo(x, mid - y * size.height * 0.45);
    }
    final Paint p = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2
      ..strokeCap = StrokeCap.round
      ..shader = LinearGradient(
        colors: <Color>[
          color.withValues(alpha: 0),
          color,
          color.withValues(alpha: 0),
        ],
        stops: <double>[(t - 0.35).clamp(0.0, 1.0), t, (t + 0.35).clamp(0.0, 1.0)],
      ).createShader(Offset.zero & size);
    canvas.drawPath(path, p);
  }

  @override
  bool shouldRepaint(covariant _EcgPainter old) => old.t != t;
}
