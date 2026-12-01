import 'package:material_ui/material_ui.dart';

/// Semantic colors generated from packages/ui-tokens/tokens.json (Stitch design system) by
/// scripts/stitch-sync.mjs. Edit stitch.config.json tokenMap, not the values below.
@immutable
class ShColors extends ThemeExtension<ShColors> {
  const ShColors({
    required this.background,
    required this.foreground,
    required this.card,
    required this.primary,
    required this.primaryForeground,
    required this.danger,
    required this.warning,
    required this.caution,
    required this.success,
    required this.info,
    required this.ai,
    required this.border,
    required this.mutedForeground,
  });

  final Color background;
  final Color foreground;
  final Color card;
  final Color primary;
  final Color primaryForeground;
  final Color danger;
  final Color warning;
  final Color caution;
  final Color success;
  final Color info;
  final Color ai;
  final Color border;
  final Color mutedForeground;

  static const light = ShColors(
    background: Color(0xFFF8FAFC),
    foreground: Color(0xFF0F172A),
    card: Color(0xFFFFFFFF),
    primary: Color(0xFF2563EB),
    primaryForeground: Color(0xFFFFFFFF),
    danger: Color(0xFFB91A24),
    warning: Color(0xFFB45309),
    caution: Color(0xFFA16207),
    success: Color(0xFF006C49),
    info: Color(0xFF00687A),
    ai: Color(0xFF6D28D9),
    border: Color(0xFFCBD5E1),
    mutedForeground: Color(0xFF475569),
  );

  static const dark = ShColors(
    background: Color(0xFF0B1120),
    foreground: Color(0xFFF8FAFC),
    card: Color(0xFF111827),
    primary: Color(0xFF2563EB),
    primaryForeground: Color(0xFFFFFFFF),
    danger: Color(0xFFEF4444),
    warning: Color(0xFFF59E0B),
    caution: Color(0xFFF59E0B),
    success: Color(0xFF10B981),
    info: Color(0xFF06B6D4),
    ai: Color(0xFFA78BFA),
    border: Color(0xFF334155),
    mutedForeground: Color(0xFF94A3B8),
  );

  static const emergency = ShColors(
    background: Color(0xFF000000),
    foreground: Color(0xFFFFFFFF),
    card: Color(0xFF1C1C1E),
    primary: Color(0xFFFFFFFF),
    primaryForeground: Color(0xFF000000),
    danger: Color(0xFFFF1E42),
    warning: Color(0xFFFFD60A),
    caution: Color(0xFFFFD60A),
    success: Color(0xFF30D158),
    info: Color(0xFF0A84FF),
    ai: Color(0xFFFFFFFF),
    border: Color(0xFF3A3A3C),
    mutedForeground: Color(0xFFFFFFFF),
  );

  static const sunlight = ShColors(
    background: Color(0xFFFFFFFF),
    foreground: Color(0xFF000000),
    card: Color(0xFFFFFFFF),
    primary: Color(0xFF0040C1),
    primaryForeground: Color(0xFFFFFFFF),
    danger: Color(0xFFB00020),
    warning: Color(0xFF8A4500),
    caution: Color(0xFF000000),
    success: Color(0xFF005A2B),
    info: Color(0xFF0040C1),
    ai: Color(0xFF5B21B6),
    border: Color(0xFF000000),
    mutedForeground: Color(0xFF1F2937),
  );

  @override
  ShColors copyWith({
    Color? background,
    Color? foreground,
    Color? card,
    Color? primary,
    Color? primaryForeground,
    Color? danger,
    Color? warning,
    Color? caution,
    Color? success,
    Color? info,
    Color? ai,
    Color? border,
    Color? mutedForeground,
  }) {
    return ShColors(
      background: background ?? this.background,
      foreground: foreground ?? this.foreground,
      card: card ?? this.card,
      primary: primary ?? this.primary,
      primaryForeground: primaryForeground ?? this.primaryForeground,
      danger: danger ?? this.danger,
      warning: warning ?? this.warning,
      caution: caution ?? this.caution,
      success: success ?? this.success,
      info: info ?? this.info,
      ai: ai ?? this.ai,
      border: border ?? this.border,
      mutedForeground: mutedForeground ?? this.mutedForeground,
    );
  }

  @override
  ShColors lerp(covariant ThemeExtension<ShColors>? other, double t) {
    if (other is! ShColors) return this;
    return ShColors(
      background: Color.lerp(background, other.background, t)!,
      foreground: Color.lerp(foreground, other.foreground, t)!,
      card: Color.lerp(card, other.card, t)!,
      primary: Color.lerp(primary, other.primary, t)!,
      primaryForeground: Color.lerp(
        primaryForeground,
        other.primaryForeground,
        t,
      )!,
      danger: Color.lerp(danger, other.danger, t)!,
      warning: Color.lerp(warning, other.warning, t)!,
      caution: Color.lerp(caution, other.caution, t)!,
      success: Color.lerp(success, other.success, t)!,
      info: Color.lerp(info, other.info, t)!,
      ai: Color.lerp(ai, other.ai, t)!,
      border: Color.lerp(border, other.border, t)!,
      mutedForeground: Color.lerp(mutedForeground, other.mutedForeground, t)!,
    );
  }
}

extension ShColorsContext on BuildContext {
  ShColors get shColors =>
      Theme.of(this).extension<ShColors>() ?? ShColors.light;
}
