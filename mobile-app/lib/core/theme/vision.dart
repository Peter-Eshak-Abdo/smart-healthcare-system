import 'package:material_ui/material_ui.dart';

import 'sh_colors.dart';

/// Status colours that people with colour blindness can tell apart; the same values as the web portal
/// (`web-admin/app/accessibility.css`). Icons and words always repeat what the colour says.
ShColors forVision(ShColors c, String vision, {required bool light}) {
  ShColors set(int success, int successBack, int danger, int dangerBack, int warning, int warningBack) => c.copyWith(
        success: Color(success),
        successSurface: Color(successBack),
        danger: Color(danger),
        dangerSurface: Color(dangerBack),
        warning: Color(warning),
        caution: Color(warning),
        warningSurface: Color(warningBack),
      );
  return switch (vision) {
    'deuteranopia' || 'protanopia' => light
        ? set(0xFF005A8F, 0xFFEAF5FC, 0xFF9C4100, 0xFFFFF2E6, 0xFF5F5600, 0xFFFFFCE0)
        : set(0xFF7CC7F2, 0xFF0B2A40, 0xFFF7A35C, 0xFF3B2106, 0xFFF5E663, 0xFF38340A),
    'tritanopia' => light
        ? set(0xFF0F665C, 0xFFE9FBF8, 0xFFB3002D, 0xFFFFF0F3, 0xFF86198F, 0xFFFDF2FF)
        : set(0xFF5EEAD4, 0xFF06302C, 0xFFFF8FA3, 0xFF43101B, 0xFFF0ABFC, 0xFF3B0B45),
    _ => c,
  };
}
