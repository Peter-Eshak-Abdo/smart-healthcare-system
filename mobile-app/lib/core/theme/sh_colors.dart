import 'package:material_ui/material_ui.dart';

/// Semantic colors generated from packages/ui-tokens/tokens.json (UI-08 prototype palette) by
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
    required this.raised,
    required this.sunk,
    required this.primarySubtle,
    required this.onPrimarySubtle,
    required this.dangerSurface,
    required this.warningSurface,
    required this.successSurface,
    required this.infoSurface,
    required this.aiSurface,
    required this.accent,
    required this.accentForeground,
    required this.input,
    required this.ring,
    required this.muted,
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
  final Color raised;
  final Color sunk;
  final Color primarySubtle;
  final Color onPrimarySubtle;
  final Color dangerSurface;
  final Color warningSurface;
  final Color successSurface;
  final Color infoSurface;
  final Color aiSurface;
  final Color accent;
  final Color accentForeground;
  final Color input;
  final Color ring;
  final Color muted;

  static const light = ShColors(
    background: Color(0xFFF3F4F6),
    foreground: Color(0xFF111827),
    card: Color(0xFFFFFFFF),
    primary: Color(0xFF2563EB),
    primaryForeground: Color(0xFFFFFFFF),
    danger: Color(0xFFDC2626),
    warning: Color(0xFFB45309),
    caution: Color(0xFFA16207),
    success: Color(0xFF15803D),
    info: Color(0xFF0369A1),
    ai: Color(0xFF6D28D9),
    border: Color(0xFFE5E7EB),
    mutedForeground: Color(0xFF4B5563),
    raised: Color(0xFFFFFFFF),
    sunk: Color(0xFFF9FAFB),
    primarySubtle: Color(0xFFEFF6FF),
    onPrimarySubtle: Color(0xFF1D4ED8),
    dangerSurface: Color(0xFFFEF2F2),
    warningSurface: Color(0xFFFFFBEB),
    successSurface: Color(0xFFF0FDF4),
    infoSurface: Color(0xFFF0F9FF),
    aiSurface: Color(0xFFF5F3FF),
    accent: Color(0xFFF0FDFA),
    accentForeground: Color(0xFF0F766E),
    input: Color(0xFF7B8494),
    ring: Color(0xFF2563EB),
    muted: Color(0xFFF3F4F6),
  );

  static const dark = ShColors(
    background: Color(0xFF0B1220),
    foreground: Color(0xFFF9FAFB),
    card: Color(0xFF111827),
    primary: Color(0xFF60A5FA),
    primaryForeground: Color(0xFF0B1220),
    danger: Color(0xFFF87171),
    warning: Color(0xFFFBBF24),
    caution: Color(0xFFFACC15),
    success: Color(0xFF4ADE80),
    info: Color(0xFF38BDF8),
    ai: Color(0xFFA78BFA),
    border: Color(0xFF243044),
    mutedForeground: Color(0xFF9CA3AF),
    raised: Color(0xFF1A2333),
    sunk: Color(0xFF0F172A),
    primarySubtle: Color(0xFF172554),
    onPrimarySubtle: Color(0xFFBFDBFE),
    dangerSurface: Color(0xFF450A0A),
    warningSurface: Color(0xFF451A03),
    successSurface: Color(0xFF052E16),
    infoSurface: Color(0xFF082F49),
    aiSurface: Color(0xFF2E1065),
    accent: Color(0xFF042F2E),
    accentForeground: Color(0xFF2DD4BF),
    input: Color(0xFF6B7280),
    ring: Color(0xFF93C5FD),
    muted: Color(0xFF1F2937),
  );

  static const emergency = ShColors(
    background: Color(0xFF000000),
    foreground: Color(0xFFFFFFFF),
    card: Color(0xFF1C1C1E),
    primary: Color(0xFFFFFFFF),
    primaryForeground: Color(0xFF000000),
    danger: Color(0xFFFF3B30),
    warning: Color(0xFFFFD60A),
    caution: Color(0xFFFFD60A),
    success: Color(0xFF30D158),
    info: Color(0xFF0A84FF),
    ai: Color(0xFFFFFFFF),
    border: Color(0xFF3A3A3C),
    mutedForeground: Color(0xFFFFFFFF),
    raised: Color(0xFF1C1C1E),
    sunk: Color(0xFF000000),
    primarySubtle: Color(0xFF1C1C1E),
    onPrimarySubtle: Color(0xFFFFFFFF),
    dangerSurface: Color(0xFF7F1D1D),
    warningSurface: Color(0xFF332B00),
    successSurface: Color(0xFF032B0E),
    infoSurface: Color(0xFF1C1C1E),
    aiSurface: Color(0xFF1C1C1E),
    accent: Color(0xFF1C1C1E),
    accentForeground: Color(0xFFFFD60A),
    input: Color(0xFFFFFFFF),
    ring: Color(0xFFFFD60A),
    muted: Color(0xFF1C1C1E),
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
    raised: Color(0xFFFFFFFF),
    sunk: Color(0xFFF3F4F6),
    primarySubtle: Color(0xFFE6EEFF),
    onPrimarySubtle: Color(0xFF0040C1),
    dangerSurface: Color(0xFFFEE2E2),
    warningSurface: Color(0xFFFEF3C7),
    successSurface: Color(0xFFDCFCE7),
    infoSurface: Color(0xFFFFFFFF),
    aiSurface: Color(0xFFFFFFFF),
    accent: Color(0xFFFFFFFF),
    accentForeground: Color(0xFF000000),
    input: Color(0xFF000000),
    ring: Color(0xFF0040C1),
    muted: Color(0xFFF3F4F6),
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
    Color? raised,
    Color? sunk,
    Color? primarySubtle,
    Color? onPrimarySubtle,
    Color? dangerSurface,
    Color? warningSurface,
    Color? successSurface,
    Color? infoSurface,
    Color? aiSurface,
    Color? accent,
    Color? accentForeground,
    Color? input,
    Color? ring,
    Color? muted,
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
      raised: raised ?? this.raised,
      sunk: sunk ?? this.sunk,
      primarySubtle: primarySubtle ?? this.primarySubtle,
      onPrimarySubtle: onPrimarySubtle ?? this.onPrimarySubtle,
      dangerSurface: dangerSurface ?? this.dangerSurface,
      warningSurface: warningSurface ?? this.warningSurface,
      successSurface: successSurface ?? this.successSurface,
      infoSurface: infoSurface ?? this.infoSurface,
      aiSurface: aiSurface ?? this.aiSurface,
      accent: accent ?? this.accent,
      accentForeground: accentForeground ?? this.accentForeground,
      input: input ?? this.input,
      ring: ring ?? this.ring,
      muted: muted ?? this.muted,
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
      raised: Color.lerp(raised, other.raised, t)!,
      sunk: Color.lerp(sunk, other.sunk, t)!,
      primarySubtle: Color.lerp(primarySubtle, other.primarySubtle, t)!,
      onPrimarySubtle: Color.lerp(onPrimarySubtle, other.onPrimarySubtle, t)!,
      dangerSurface: Color.lerp(dangerSurface, other.dangerSurface, t)!,
      warningSurface: Color.lerp(warningSurface, other.warningSurface, t)!,
      successSurface: Color.lerp(successSurface, other.successSurface, t)!,
      infoSurface: Color.lerp(infoSurface, other.infoSurface, t)!,
      aiSurface: Color.lerp(aiSurface, other.aiSurface, t)!,
      accent: Color.lerp(accent, other.accent, t)!,
      accentForeground: Color.lerp(
        accentForeground,
        other.accentForeground,
        t,
      )!,
      input: Color.lerp(input, other.input, t)!,
      ring: Color.lerp(ring, other.ring, t)!,
      muted: Color.lerp(muted, other.muted, t)!,
    );
  }
}

extension ShColorsContext on BuildContext {
  ShColors get shColors =>
      Theme.of(this).extension<ShColors>() ?? ShColors.light;
}
