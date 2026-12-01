import 'package:material_ui/material_ui.dart';

import 'sh_colors.dart';

enum ShThemeMode { light, dark, emergency, sunlight }

/// Stitch design-system type families (Cairo headings, IBM Plex Sans Arabic body, Inter numerals).
/// Font files are not bundled yet; Flutter falls back to the platform Arabic font until they are.
class ShFonts {
  const ShFonts._();

  static const String display = 'Cairo';
  static const String body = 'IBM Plex Sans Arabic';
  static const String mono = 'Inter';
  static const List<String> fallback = <String>[
    'Cairo',
    'IBM Plex Sans Arabic',
    'Inter',
  ];
}

/// Stitch radii: sm 8 / DEFAULT 12 / md 16 / lg 20 / xl 24.
class ShRadii {
  const ShRadii._();

  static const double sm = 8;
  static const double base = 12;
  static const double md = 16;
  static const double lg = 20;
  static const double xl = 24;
}

class AppTheme {
  const AppTheme._();

  static ThemeData build(ShThemeMode mode, {bool largeFont = false}) {
    final ShColors palette = switch (mode) {
      ShThemeMode.light => ShColors.light,
      ShThemeMode.dark => ShColors.dark,
      ShThemeMode.emergency => ShColors.emergency,
      ShThemeMode.sunlight => ShColors.sunlight,
    };

    final Brightness brightness = switch (mode) {
      ShThemeMode.light || ShThemeMode.sunlight => Brightness.light,
      ShThemeMode.dark || ShThemeMode.emergency => Brightness.dark,
    };

    final double bodySize = largeFont ? 18 : 15;
    final double titleSize = largeFont ? 24 : 20;
    final bool highContrast =
        mode == ShThemeMode.emergency || mode == ShThemeMode.sunlight;

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      scaffoldBackgroundColor: palette.background,
      fontFamily: ShFonts.body,
      fontFamilyFallback: ShFonts.fallback,
      colorScheme: ColorScheme(
        brightness: brightness,
        primary: palette.primary,
        onPrimary: palette.primaryForeground,
        secondary: palette.info,
        onSecondary: palette.primaryForeground,
        error: palette.danger,
        onError: palette.primaryForeground,
        surface: palette.card,
        onSurface: palette.foreground,
      ),
      cardTheme: CardThemeData(
        color: palette.card,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(ShRadii.lg),
          side: BorderSide(color: palette.border, width: highContrast ? 2 : 1),
        ),
      ),
      textTheme: TextTheme(
        titleLarge: TextStyle(
          fontFamily: ShFonts.display,
          fontSize: titleSize,
          fontWeight: FontWeight.w700,
          height: 1.3,
          color: palette.foreground,
        ),
        titleMedium: TextStyle(
          fontFamily: ShFonts.display,
          fontSize: largeFont ? 20 : 18,
          fontWeight: FontWeight.w600,
          height: 1.45,
          color: palette.foreground,
        ),
        bodyMedium: TextStyle(
          fontSize: bodySize,
          height: 1.55,
          color: palette.foreground,
        ),
        labelLarge: TextStyle(
          fontSize: largeFont ? 16 : 14,
          fontWeight: FontWeight.w600,
          height: 1.4,
          color: palette.foreground,
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size.fromHeight(52),
          backgroundColor: palette.primary,
          foregroundColor: palette.primaryForeground,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ShRadii.base),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: const Size.fromHeight(52),
          foregroundColor: palette.foreground,
          side: BorderSide(color: palette.info.withValues(alpha: 0.6)),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ShRadii.base),
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: palette.card,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(ShRadii.base),
          borderSide: BorderSide(color: palette.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(ShRadii.base),
          borderSide: BorderSide(color: palette.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(ShRadii.base),
          borderSide: BorderSide(color: palette.info, width: 2),
        ),
      ),
      extensions: <ThemeExtension<Object?>>[palette],
    );
  }
}
