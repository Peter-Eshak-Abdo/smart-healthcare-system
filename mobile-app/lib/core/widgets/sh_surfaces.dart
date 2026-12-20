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

/// Polished empty state with glassy icon halo, Egyptian Arabic / English guidance, and optional CTA.
class ShEmptyState extends StatelessWidget {
  const ShEmptyState({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
    this.action,
    this.compact = false,
  });

  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? action;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    final double iconSize = compact ? 22 : 30;
    final double haloSize = compact ? 44 : 68;
    final Widget body = Column(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Container(
          width: haloSize,
          height: haloSize,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: colors.primary.withValues(alpha: 0.12),
            border: Border.all(color: colors.primary.withValues(alpha: 0.25)),
          ),
          child: Icon(icon, size: iconSize, color: colors.primary),
        ),
        SizedBox(height: compact ? 10 : 14),
        Text(
          title,
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: compact ? 13.5 : 15,
            fontWeight: FontWeight.w700,
            color: colors.foreground,
          ),
        ),
        if (subtitle != null && subtitle!.isNotEmpty) ...<Widget>[
          const SizedBox(height: 6),
          Text(
            subtitle!,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: compact ? 12 : 13,
              height: 1.5,
              color: colors.mutedForeground,
            ),
          ),
        ],
        if (action != null) ...<Widget>[
          SizedBox(height: compact ? 12 : 16),
          action!,
        ],
      ],
    );
    return ShGlassCard(
      padding: EdgeInsetsDirectional.symmetric(
        horizontal: compact ? 14 : 20,
        vertical: compact ? 16 : 26,
      ),
      child: Center(child: body),
    );
  }
}

/// Subtle loading placeholder card matching ShGlassCard dimensions.
class ShSkeletonCard extends StatelessWidget {
  const ShSkeletonCard({super.key, this.height = 104});

  final double height;

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    final Color bar = colors.foreground.withValues(alpha: 0.08);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: ShGlassCard(
        padding: const EdgeInsetsDirectional.all(16),
        child: SizedBox(
          height: height - 32,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.center,
            children: <Widget>[
              Row(
                children: <Widget>[
                  Container(
                    width: 34,
                    height: 34,
                    decoration: BoxDecoration(color: bar, shape: BoxShape.circle),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        FractionallySizedBox(
                          widthFactor: 0.58,
                          child: Container(
                            height: 12,
                            decoration: BoxDecoration(color: bar, borderRadius: BorderRadius.circular(6)),
                          ),
                        ),
                        const SizedBox(height: 8),
                        FractionallySizedBox(
                          widthFactor: 0.36,
                          child: Container(
                            height: 10,
                            decoration: BoxDecoration(color: bar, borderRadius: BorderRadius.circular(6)),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              FractionallySizedBox(
                widthFactor: 0.85,
                child: Container(
                  height: 10,
                  decoration: BoxDecoration(color: bar, borderRadius: BorderRadius.circular(6)),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
