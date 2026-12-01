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
        label: ar ? 'جرعات النهارده' : "Today's doses",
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

/// Morning / noon / night dose tiles per medication with a satisfying check animation.
/// Local-only (a personal checklist on this device); it never writes to the backend.
class DoseTrackerSheet extends StatefulWidget {
  const DoseTrackerSheet({super.key, required this.medications});

  final List<String> medications;

  @override
  State<DoseTrackerSheet> createState() => _DoseTrackerSheetState();
}

class _DoseTrackerSheetState extends State<DoseTrackerSheet> {
  final Set<String> _taken = <String>{};

  @override
  Widget build(BuildContext context) {
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final ShColors c = context.shColors;
    final List<(String, IconData)> slots = <(String, IconData)>[
      (ar ? 'الصبح' : 'Morning', Icons.wb_twilight),
      (ar ? 'الضهر' : 'Noon', Icons.wb_sunny_outlined),
      (ar ? 'بالليل' : 'Night', Icons.nightlight_outlined),
    ];
    return SafeArea(
      child: Padding(
        padding: const EdgeInsetsDirectional.fromSTEB(20, 0, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text(
              ar ? 'جرعات النهارده' : "Today's doses",
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 4),
            Text(
              ar ? 'قايمة شخصية على جهازك بس.' : 'A personal checklist kept on this device only.',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(height: 16),
            if (widget.medications.isEmpty)
              Text(ar ? 'مفيش أدوية مسجلة دلوقتي.' : 'No medications on file.'),
            for (final String med in widget.medications)
              Padding(
                padding: const EdgeInsetsDirectional.only(bottom: 14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      med,
                      textDirection: TextDirection.ltr,
                      style: ShFonts.numberStyle(color: c.foreground, size: 16, weight: FontWeight.w700),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: <Widget>[
                        for (final (int i, (String, IconData) slot) in slots.indexed)
                          Expanded(
                            child: Padding(
                              padding: EdgeInsetsDirectional.only(end: i == 2 ? 0 : 8),
                              child: _DoseTile(
                                label: slot.$1,
                                icon: slot.$2,
                                done: _taken.contains('$med|$i'),
                                onTap: () => setState(() {
                                  final String k = '$med|$i';
                                  _taken.contains(k) ? _taken.remove(k) : _taken.add(k);
                                }),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _DoseTile extends StatelessWidget {
  const _DoseTile({
    required this.label,
    required this.icon,
    required this.done,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final bool done;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    return ShPressable(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 260),
        curve: Curves.easeOutCubic,
        padding: const EdgeInsetsDirectional.symmetric(vertical: 12),
        decoration: BoxDecoration(
          color: done ? c.successSurface : c.raised,
          borderRadius: BorderRadius.circular(ShRadii.md),
          border: Border.all(color: done ? c.success : c.border, width: done ? 2 : 1),
        ),
        child: Column(
          children: <Widget>[
            AnimatedSwitcher(
              duration: const Duration(milliseconds: 280),
              transitionBuilder: (Widget w, Animation<double> a) =>
                  ScaleTransition(scale: CurvedAnimation(parent: a, curve: Curves.elasticOut), child: w),
              child: Icon(
                done ? Icons.check_circle : icon,
                key: ValueKey<bool>(done),
                color: done ? c.success : c.mutedForeground,
                size: 26,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              label,
              style: ShFonts.bodyStyle(
                color: done ? c.success : c.foreground,
                size: 13,
                weight: FontWeight.w700,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
