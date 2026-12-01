import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../providers/app_providers.dart';
import '../theme/app_theme.dart';

/// One menu for everything the user can change about how the app looks: the four themes
/// (Dark default, Light, Emergency, Sunlight), the font scale and Reduced Motion.
/// Presentation only: it just writes the display providers.
class ShDisplaySettingsButton extends ConsumerWidget {
  const ShDisplaySettingsButton({super.key});

  static const List<double> scales = <double>[1.0, 1.15, 1.3];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final ShThemeMode mode = ref.watch(themeModeProvider);
    final double scale = ref.watch(fontScaleProvider);
    final bool reduced = ref.watch(reducedMotionProvider);

    final Map<ShThemeMode, (String, IconData)> themes =
        <ShThemeMode, (String, IconData)>{
          ShThemeMode.dark: (ar ? 'داكن' : 'Dark', Icons.dark_mode_outlined),
          ShThemeMode.light: (ar ? 'فاتح' : 'Light', Icons.light_mode_outlined),
          ShThemeMode.emergency: (
            ar ? 'طوارئ' : 'Emergency',
            Icons.emergency_outlined,
          ),
          ShThemeMode.sunlight: (
            ar ? 'تحت الشمس' : 'Sunlight',
            Icons.wb_sunny_outlined,
          ),
        };

    return PopupMenuButton<void>(
      tooltip: ar ? 'المظهر وحجم الخط' : 'Appearance & text size',
      icon: Icon(themes[mode]!.$2),
      itemBuilder: (BuildContext context) => <PopupMenuEntry<void>>[
        PopupMenuItem<void>(
          enabled: false,
          child: Text(ar ? 'المظهر' : 'Theme'),
        ),
        for (final MapEntry<ShThemeMode, (String, IconData)> e
            in themes.entries)
          PopupMenuItem<void>(
            onTap: () => ref.read(themeModeProvider.notifier).state = e.key,
            child: Row(
              children: <Widget>[
                Icon(e.value.$2, size: 20),
                const SizedBox(width: 10),
                Expanded(child: Text(e.value.$1)),
                if (e.key == mode) const Icon(Icons.check, size: 18),
              ],
            ),
          ),
        const PopupMenuDivider(),
        PopupMenuItem<void>(
          enabled: false,
          child: Text(ar ? 'حجم الخط' : 'Text size'),
        ),
        for (final double s in scales)
          PopupMenuItem<void>(
            onTap: () => ref.read(fontScaleProvider.notifier).state = s,
            child: Row(
              children: <Widget>[
                Expanded(
                  child: Text(
                    '${s.toStringAsFixed(s == 1.0 ? 0 : 2)}x',
                    style: ShFonts.numberStyle(),
                  ),
                ),
                if (s == scale) const Icon(Icons.check, size: 18),
              ],
            ),
          ),
        const PopupMenuDivider(),
        PopupMenuItem<void>(
          onTap: () =>
              ref.read(reducedMotionProvider.notifier).state = !reduced,
          child: Row(
            children: <Widget>[
              const Icon(Icons.motion_photos_off_outlined, size: 20),
              const SizedBox(width: 10),
              Expanded(child: Text(ar ? 'تقليل الحركة' : 'Reduce motion')),
              if (reduced) const Icon(Icons.check, size: 18),
            ],
          ),
        ),
      ],
    );
  }
}
