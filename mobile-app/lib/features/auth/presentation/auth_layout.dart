import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/sh_logo.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../l10n/app_localizations.dart';
import 'medical_scene.dart';

/// Breakpoint where the auth screens switch from a centered glass card (mobile) to the flagship
/// split layout: form on the inline-start side, brand showcase with the 3D medical scene on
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
    this.role = 'patient',
  });

  /// Whose light the scene has.
  final String role;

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

    Widget formOf({required bool split}) => ShGlassCard(
      radius: ShRadii.xl,
      padding: EdgeInsetsDirectional.all(split ? 28 : 18),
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
          if (!split) ...<Widget>[
            const SizedBox(height: 10),
            MedicalScene(role: role, height: 168),
            const SizedBox(height: 10),
          ] else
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
                  horizontal: split ? 40 : 14,
                  vertical: split ? 24 : 60,
                ),
                child: ConstrainedBox(
                  constraints: BoxConstraints(maxWidth: formWidth),
                  child: formOf(split: split),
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
                    Expanded(flex: 6, child: _Showcase(role: role)),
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

/// Brand showcase: the medical scene, value proposition, trust badges.
class _Showcase extends StatelessWidget {
  const _Showcase({required this.role});

  final String role;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final TextTheme text = Theme.of(context).textTheme;
    final ShColors colors = context.shColors;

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
                  MedicalScene(role: role, height: 300),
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
