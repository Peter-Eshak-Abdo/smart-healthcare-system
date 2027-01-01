import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';

import '../widgets/sh_motion.dart' show shPageTransitions;
import 'sh_colors.dart';
import 'vision.dart';

enum ShThemeMode { light, dark, emergency, sunlight }

/// Design-system type families: Cairo (headings), IBM Plex Sans Arabic (body), Inter (tabular
/// numbers, dosages), JetBrains Mono (MRN / Rx codes).
///
/// Flutter Web renders with CanvasKit, so CSS @font-face is ignored; the fonts must be registered
/// with the engine. `google_fonts` downloads and registers them at runtime (cached afterwards), with
/// the platform Arabic font as the fallback while they load. `enabled` stays false in unit tests so
/// they never touch the network; `main()` switches it on.
class ShFonts {
  const ShFonts._();

  static bool enabled = false;

  static const String display = 'Cairo';
  static const String body = 'IBM Plex Sans Arabic';
  static const String number = 'Inter';
  static const String mono = 'JetBrains Mono';
  static const List<String> fallback = <String>[
    'Cairo',
    'IBM Plex Sans Arabic',
    'Noto Sans Arabic',
    'Noto Naskh Arabic',
    'Tajawal',
  ];

  static TextStyle _style(
    TextStyle Function({
      Color? color,
      double? fontSize,
      FontWeight? fontWeight,
      double? height,
    })
    google,
    String family, {
    Color? color,
    double? size,
    FontWeight? weight,
    double? height,
  }) {
    if (enabled) {
      return google(
        color: color,
        fontSize: size,
        fontWeight: weight,
        height: height,
      ).copyWith(fontFamilyFallback: fallback);
    }
    return TextStyle(
      fontFamily: family,
      fontFamilyFallback: fallback,
      color: color,
      fontSize: size,
      fontWeight: weight,
      height: height,
    );
  }

  static TextStyle displayStyle({
    Color? color,
    double? size,
    FontWeight? weight,
    double? height,
  }) => _style(
    ({color, fontSize, fontWeight, height}) => GoogleFonts.cairo(
      color: color,
      fontSize: fontSize,
      fontWeight: fontWeight,
      height: height,
    ),
    display,
    color: color,
    size: size,
    weight: weight ?? FontWeight.w700,
    height: height,
  );

  static TextStyle bodyStyle({
    Color? color,
    double? size,
    FontWeight? weight,
    double? height,
  }) => _style(
    ({color, fontSize, fontWeight, height}) => GoogleFonts.ibmPlexSansArabic(
      color: color,
      fontSize: fontSize,
      fontWeight: fontWeight,
      height: height,
    ),
    body,
    color: color,
    size: size,
    weight: weight,
    height: height,
  );

  /// Tabular numerals: dosages, timestamps, counters.
  static TextStyle numberStyle({
    Color? color,
    double? size,
    FontWeight? weight,
    double? height,
  }) => _style(
    ({color, fontSize, fontWeight, height}) => GoogleFonts.inter(
      color: color,
      fontSize: fontSize,
      fontWeight: fontWeight,
      height: height,
    ),
    number,
    color: color,
    size: size,
    weight: weight,
    height: height,
  ).copyWith(fontFeatures: const <FontFeature>[FontFeature.tabularFigures()]);

  static TextStyle monoStyle({
    Color? color,
    double? size,
    FontWeight? weight,
    double? height,
  }) => _style(
    ({color, fontSize, fontWeight, height}) => GoogleFonts.jetBrainsMono(
      color: color,
      fontSize: fontSize,
      fontWeight: fontWeight,
      height: height,
    ),
    mono,
    color: color,
    size: size,
    weight: weight ?? FontWeight.w500,
    height: height,
  );
}

/// Stitch / UI-08 radii: sm 8 / base 12 / md 16 / lg 20 (cards, tiles) / xl 24.
class ShRadii {
  const ShRadii._();

  static const double sm = 8;
  static const double base = 12;
  static const double md = 16;
  static const double lg = 20;
  static const double xl = 24;
}

WidgetStateProperty<IconThemeData> _tabIcons(ShColors p) => WidgetStateProperty.resolveWith(
      (Set<WidgetState> s) =>
          IconThemeData(color: s.contains(WidgetState.selected) ? p.onPrimarySubtle : p.mutedForeground),
    );

class AppTheme {
  const AppTheme._();

  static ShColors paletteOf(ShThemeMode mode) => switch (mode) {
    ShThemeMode.light => ShColors.light,
    ShThemeMode.dark => ShColors.dark,
    ShThemeMode.emergency => ShColors.emergency,
    ShThemeMode.sunlight => ShColors.sunlight,
  };

  static bool isHighContrast(ShThemeMode mode) =>
      mode == ShThemeMode.emergency || mode == ShThemeMode.sunlight;

  /// [vision] picks status colours for colour blindness, [simple] makes everything that is tapped bigger.
  static ThemeData build(ShThemeMode mode, {String vision = 'none', bool simple = false}) {
    final Brightness brightness = switch (mode) {
      ShThemeMode.light || ShThemeMode.sunlight => Brightness.light,
      ShThemeMode.dark || ShThemeMode.emergency => Brightness.dark,
    };
    final ShColors p = forVision(paletteOf(mode), vision, light: brightness == Brightness.light);
    final bool highContrast = isHighContrast(mode);
    final double target = simple ? 58 : 48;
    final BorderSide hairline = BorderSide(
      color: p.border,
      width: highContrast ? 2 : 1,
    );
    OutlineInputBorder fieldBorder(Color c, [double w = 1.5]) =>
        OutlineInputBorder(
          borderRadius: BorderRadius.circular(ShRadii.base),
          borderSide: BorderSide(color: c, width: w),
        );

    OutlineInputBorder softBorder(Color c) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(ShRadii.md),
      borderSide: BorderSide(color: c, width: 0),
    );

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      // Transparent so the canvas glow behind the Navigator (see ShCanvas) shows through.
      scaffoldBackgroundColor: Colors.transparent,
      canvasColor: p.card,
      fontFamily: ShFonts.body,
      fontFamilyFallback: ShFonts.fallback,
      splashFactory: highContrast ? NoSplash.splashFactory : null,
      colorScheme: ColorScheme(
        brightness: brightness,
        primary: p.primary,
        onPrimary: p.primaryForeground,
        primaryContainer: p.primarySubtle,
        onPrimaryContainer: p.onPrimarySubtle,
        secondary: p.info,
        onSecondary: p.primaryForeground,
        secondaryContainer: p.primarySubtle,
        onSecondaryContainer: p.onPrimarySubtle,
        error: p.danger,
        onError: p.primaryForeground,
        errorContainer: p.dangerSurface,
        surface: p.card,
        onSurface: p.foreground,
        onSurfaceVariant: p.mutedForeground,
        outline: p.input,
        outlineVariant: p.border,
        surfaceContainerHighest: p.muted,
      ),
      pageTransitionsTheme: shPageTransitions,
      dividerColor: p.border,
      dividerTheme: DividerThemeData(color: p.border, space: 1),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        foregroundColor: p.foreground,
        centerTitle: false,
        titleTextStyle: ShFonts.displayStyle(
          color: p.foreground,
          size: 20,
        ),
      ),
      cardTheme: CardThemeData(
        color: p.card,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(ShRadii.lg),
          side: mode == ShThemeMode.dark ? BorderSide.none : hairline,
        ),
      ),
      textTheme: TextTheme(
        displaySmall: ShFonts.displayStyle(
          color: p.foreground,
          size: 36,
          height: 1.2,
        ),
        headlineLarge: ShFonts.displayStyle(
          color: p.foreground,
          size: 28,
          height: 1.35,
        ),
        headlineMedium: ShFonts.displayStyle(
          color: p.foreground,
          size: 22,
          height: 1.4,
        ),
        headlineSmall: ShFonts.displayStyle(
          color: p.foreground,
          size: 20,
          height: 1.4,
        ),
        titleLarge: ShFonts.displayStyle(
          color: p.foreground,
          size: 20,
          height: 1.4,
        ),
        titleMedium: ShFonts.displayStyle(
          color: p.foreground,
          size: 18,
          weight: FontWeight.w600,
          height: 1.45,
        ),
        titleSmall: ShFonts.bodyStyle(
          color: p.foreground,
          size: 15,
          weight: FontWeight.w600,
          height: 1.5,
        ),
        bodyLarge: ShFonts.bodyStyle(
          color: p.foreground,
          size: 17,
          height: 1.65,
        ),
        bodyMedium: ShFonts.bodyStyle(
          color: p.foreground,
          size: 15,
          height: 1.6,
        ),
        bodySmall: ShFonts.bodyStyle(
          color: p.mutedForeground,
          size: 13,
          height: 1.5,
        ),
        labelLarge: ShFonts.bodyStyle(
          color: p.foreground,
          size: 15,
          weight: FontWeight.w600,
          height: 1.4,
        ),
        labelMedium: ShFonts.bodyStyle(
          color: p.foreground,
          size: 13,
          weight: FontWeight.w600,
        ),
        labelSmall: ShFonts.bodyStyle(
          color: p.mutedForeground,
          size: 12,
          weight: FontWeight.w500,
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: Size.fromHeight(target),
          backgroundColor: p.primary,
          foregroundColor: p.primaryForeground,
          textStyle: ShFonts.bodyStyle(
            size: 15,
            weight: FontWeight.w600,
          ),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ShRadii.base),
          ),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          minimumSize: Size.fromHeight(target),
          backgroundColor: p.card,
          foregroundColor: p.foreground,
          elevation: 0,
          side: BorderSide(color: p.input, width: 1.5),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ShRadii.base),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: Size.fromHeight(target),
          foregroundColor: p.foreground,
          side: BorderSide(color: p.input, width: 1.5),
          textStyle: ShFonts.bodyStyle(
            size: 15,
            weight: FontWeight.w600,
          ),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ShRadii.base),
          ),
        ),
      ),
      iconButtonTheme: IconButtonThemeData(
        style: simple ? IconButton.styleFrom(minimumSize: const Size.square(52), iconSize: 28) : null,
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: p.primary,
          minimumSize: simple ? const Size(58, 54) : null,
          textStyle: ShFonts.bodyStyle(
            size: 14,
            weight: FontWeight.w600,
          ),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(ShRadii.base),
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        // Soft-filled "floating" fields: a tonal fill and no resting outline (high-contrast themes
        // keep a real border because the fill alone is not enough contrast there).
        fillColor: highContrast ? p.card : p.raised.withValues(alpha: 0.85),
        contentPadding: const EdgeInsetsDirectional.symmetric(
          horizontal: 16,
          vertical: 16,
        ),
        labelStyle: ShFonts.bodyStyle(color: p.mutedForeground),
        hintStyle: ShFonts.bodyStyle(color: p.mutedForeground),
        prefixIconColor: p.mutedForeground,
        border: highContrast ? fieldBorder(p.input) : softBorder(Colors.transparent),
        enabledBorder: highContrast ? fieldBorder(p.input) : softBorder(Colors.transparent),
        focusedBorder: fieldBorder(p.ring, 2),
        errorBorder: fieldBorder(p.danger),
        focusedErrorBorder: fieldBorder(p.danger, 2),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: p.card.withValues(alpha: highContrast ? 1 : 0.78),
        indicatorColor: p.primarySubtle,
        iconTheme: _tabIcons(p),
        surfaceTintColor: Colors.transparent,
        labelTextStyle: WidgetStatePropertyAll<TextStyle>(
          ShFonts.bodyStyle(size: 12, weight: FontWeight.w600),
        ),
      ),
      navigationRailTheme: NavigationRailThemeData(
        backgroundColor: p.card.withValues(alpha: highContrast ? 1 : 0.7),
        indicatorColor: p.primarySubtle,
        selectedIconTheme: IconThemeData(color: p.onPrimarySubtle),
        unselectedIconTheme: IconThemeData(color: p.mutedForeground),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: p.card,
        surfaceTintColor: Colors.transparent,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: p.card,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(ShRadii.md),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: ShColors.dark.card,
        contentTextStyle: ShFonts.bodyStyle(
          color: ShColors.dark.foreground,
          weight: FontWeight.w600,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(ShRadii.base),
        ),
      ),
      chipTheme: ChipThemeData(
        shape: const StadiumBorder(),
        side: BorderSide(color: p.input),
        backgroundColor: p.card,
        selectedColor: p.primarySubtle,
        checkmarkColor: p.onPrimarySubtle,
        iconTheme: IconThemeData(color: p.foreground, size: 18),
        labelStyle: ShFonts.bodyStyle(
          color: p.foreground,
          size: 13,
          weight: FontWeight.w600,
          height: 1.4, // a chip cuts off the taller natural lines of the Arabic letters
        ),
        secondaryLabelStyle: ShFonts.bodyStyle(
          color: p.onPrimarySubtle,
          size: 13,
          weight: FontWeight.w700,
        ),
      ),
      extensions: <ThemeExtension<Object?>>[p],
    );
  }
}
