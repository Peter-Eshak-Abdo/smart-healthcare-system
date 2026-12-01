import 'dart:ui' show ImageFilter;

import 'package:material_ui/material_ui.dart';

import '../theme/app_theme.dart';
import '../theme/sh_colors.dart';

/// Stitch "tactile clinical glassmorphism" surface: translucent card, hairline border, soft blur.
/// Presentation only — wraps any child, owns no state or data access.
class ShGlassCard extends StatelessWidget {
  const ShGlassCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsetsDirectional.all(16),
    this.radius = ShRadii.lg,
    this.holographic = false,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final double radius;

  /// Holographic gradient used by the Medical ID card, showcase panels and verified seals.
  final bool holographic;

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    final BorderRadius shape = BorderRadius.circular(radius);
    return ClipRRect(
      borderRadius: shape,
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 12, sigmaY: 12),
        child: Container(
          padding: padding,
          decoration: BoxDecoration(
            borderRadius: shape,
            color: holographic ? null : colors.card.withValues(alpha: 0.8),
            gradient: holographic
                ? LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: <Color>[
                      colors.primary.withValues(alpha: 0.28),
                      colors.card,
                      colors.info.withValues(alpha: 0.22),
                    ],
                  )
                : null,
            border: Border.all(
              color: holographic
                  ? colors.info.withValues(alpha: 0.4)
                  : colors.foreground.withValues(alpha: 0.1),
            ),
          ),
          child: child,
        ),
      ),
    );
  }
}

enum ShPillTone { info, success, warning, danger }

/// Status pill: semantic color + icon + explicit label (never color alone, per the design system).
class ShStatusPill extends StatelessWidget {
  const ShStatusPill({
    super.key,
    required this.label,
    required this.icon,
    this.tone = ShPillTone.info,
  });

  final String label;
  final IconData icon;
  final ShPillTone tone;

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    final Color tint = switch (tone) {
      ShPillTone.info => colors.info,
      ShPillTone.success => colors.success,
      ShPillTone.warning => colors.warning,
      ShPillTone.danger => colors.danger,
    };
    return Container(
      padding: const EdgeInsetsDirectional.symmetric(
        horizontal: 12,
        vertical: 4,
      ),
      decoration: BoxDecoration(
        color: tint.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Icon(icon, size: 16, color: tint),
          const SizedBox(width: 6),
          Text(
            label,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: tint,
            ),
          ),
        ],
      ),
    );
  }
}

/// Centers content and caps its width so phone layouts stay readable on tablet / desktop / web.
class ShAdaptiveBody extends StatelessWidget {
  const ShAdaptiveBody({super.key, required this.child, this.maxWidth = 520});

  final Widget child;
  final double maxWidth;

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.topCenter,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: maxWidth),
        child: child,
      ),
    );
  }
}

/// Soft radial "canvas glow" behind the whole app (UI-08 `.canvasglow`). High-contrast themes
/// (Emergency / Sunlight) stay flat. Placed under the Navigator by the MaterialApp builder.
class ShCanvas extends StatelessWidget {
  const ShCanvas({super.key, required this.mode, required this.child});

  final ShThemeMode mode;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final ShColors p = AppTheme.paletteOf(mode);
    if (AppTheme.isHighContrast(mode)) {
      return ColoredBox(color: p.background, child: child);
    }
    return Stack(
      fit: StackFit.expand,
      children: <Widget>[
        ColoredBox(color: p.background),
        DecoratedBox(
          decoration: BoxDecoration(
            gradient: RadialGradient(
              center: const AlignmentDirectional(0.85, -1.05),
              radius: 0.9,
              colors: <Color>[
                p.primary.withValues(alpha: 0.12),
                Colors.transparent,
              ],
            ),
          ),
        ),
        DecoratedBox(
          decoration: BoxDecoration(
            gradient: RadialGradient(
              center: const AlignmentDirectional(-0.9, 1.1),
              radius: 0.8,
              colors: <Color>[
                p.accentForeground.withValues(alpha: 0.10),
                Colors.transparent,
              ],
            ),
          ),
        ),
        child,
      ],
    );
  }
}
