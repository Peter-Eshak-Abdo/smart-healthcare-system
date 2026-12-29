import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/ai_orb.dart';
import '../../../core/widgets/sh_motion.dart';

/// Warm greeting + 2x2 bento tiles on the patient home (Personal Care Companion).
/// Presentation only: every number comes from data the home screen already loaded.
class HomeBento extends StatelessWidget {
  const HomeBento({
    super.key,
    required this.firstName,
    required this.medCount,
    required this.rxCount,
    required this.viewerCount,
    required this.onDoses,
    required this.onAppointments,
    required this.onRx,
    required this.onAssistant,
    required this.onViewers,
    required this.onVision,
  });

  final String firstName;
  final int medCount;
  final int rxCount;
  final int viewerCount;
  final VoidCallback onDoses;
  final VoidCallback onAppointments;
  final VoidCallback onRx;
  final VoidCallback onAssistant;
  final VoidCallback onViewers;
  final VoidCallback onVision;

  @override
  Widget build(BuildContext context) {
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final TextTheme text = Theme.of(context).textTheme;
    final ShColors c = context.shColors;
    final List<_Tile> tiles = <_Tile>[
      _Tile(
        icon: Icons.alarm_on_outlined,
        tint: c.success,
        surface: c.successSurface,
        value: '$medCount',
        label: ar ? 'أدويتي وجرعاتي' : 'My medicines and doses',
        onTap: onDoses,
      ),
      _Tile(
        icon: Icons.description_outlined,
        tint: c.primary,
        surface: c.primarySubtle,
        value: '$rxCount',
        label: ar ? 'روشتاتي' : 'My prescriptions',
        onTap: onRx,
      ),
      _Tile(
        orb: true,
        tint: c.ai,
        surface: c.aiSurface,
        value: ar ? 'اسأل' : 'Ask',
        label: ar ? 'المساعد الذكي' : 'AI assistant',
        onTap: onAssistant,
      ),
      _Tile(
        icon: Icons.visibility_outlined,
        tint: c.warning,
        surface: c.warningSurface,
        value: '$viewerCount',
        label: ar ? 'مين شايف ملفك' : 'Who viewed your file',
        onTap: onViewers,
      ),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        ShStaggerIn(
          index: 0,
          child: Text(
            ar ? 'أهلاً يا $firstName، طمّنا عليك النهارده' : 'Hi $firstName, how are you today?',
            style: text.headlineMedium,
          ),
        ),
        const SizedBox(height: 14),
        LayoutBuilder(
          builder: (BuildContext context, BoxConstraints box) {
            final int cols = box.maxWidth >= 520 ? 4 : 2;
            const double gap = 12;
            final double w = (box.maxWidth - gap * (cols - 1)) / cols;
            return Wrap(
              spacing: gap,
              runSpacing: gap,
              children: <Widget>[
                for (final (int i, _Tile t) in tiles.indexed)
                  ShStaggerIn(index: i + 1, child: SizedBox(width: w, child: t)),
              ],
            );
          },
        ),
        const SizedBox(height: 12),
        ShStaggerIn(
          index: 5,
          child: FilledButton.icon(
            key: const Key('home-appointments'),
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
            onPressed: onAppointments,
            icon: const Icon(Icons.calendar_month_outlined),
            label: Text(ar ? 'احجز عند دكتور أو شوف حجوزاتك' : 'Book a doctor or see your appointments'),
          ),
        ),
        const SizedBox(height: 10),
        ShStaggerIn(
          index: 6,
          child: FilledButton.tonalIcon(
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
            onPressed: onVision,
            icon: const Icon(Icons.document_scanner_outlined),
            label: Text(ar ? 'امسح تحليل أو روشتة أو علبة دواء' : 'Scan a lab report, prescription or medicine box'),
          ),
        ),
        const SizedBox(height: 16),
      ],
    );
  }
}

class _Tile extends StatelessWidget {
  const _Tile({
    this.icon,
    this.orb = false,
    required this.tint,
    required this.surface,
    required this.value,
    required this.label,
    required this.onTap,
  });

  final IconData? icon;
  final bool orb;
  final Color tint;
  final Color surface;
  final String value;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    return ShPressable(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsetsDirectional.all(14),
        decoration: BoxDecoration(
          color: c.card,
          borderRadius: BorderRadius.circular(ShRadii.lg),
          border: Border.all(color: c.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                color: surface,
                borderRadius: BorderRadius.circular(14),
              ),
              child: orb
                  ? const OverflowBox(
                      maxWidth: 60,
                      maxHeight: 60,
                      child: AiOrb(size: 26),
                    )
                  : Icon(icon, color: tint, size: 22),
            ),
            const SizedBox(height: 12),
            Text(
              value,
              style: ShFonts.numberStyle(
                color: c.foreground,
                size: 28,
                weight: FontWeight.w800,
                height: 1.1,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              label,
              style: ShFonts.bodyStyle(
                color: c.mutedForeground,
                size: 13,
                weight: FontWeight.w600,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
