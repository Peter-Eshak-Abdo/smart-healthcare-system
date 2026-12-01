import 'package:material_ui/material_ui.dart';

import '../theme/app_theme.dart';
import '../theme/motion_tokens.dart';
import '../theme/sh_colors.dart';

/// Route transition: the incoming page fades in while it slides up 24 px and settles from 98 % scale;
/// the outgoing page dims slightly. Reduced motion gets a plain quick fade.
class ShPageTransitionsBuilder extends PageTransitionsBuilder {
  const ShPageTransitionsBuilder();

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    final bool reduced = MotionTokens.shouldReduceMotion(context);
    final Animation<double> curved = CurvedAnimation(
      parent: animation,
      curve: const Cubic(0.05, 0.7, 0.1, 1),
      reverseCurve: Curves.easeInCubic,
    );
    if (reduced) {
      return FadeTransition(opacity: curved, child: child);
    }
    return FadeTransition(
      opacity: curved,
      child: SlideTransition(
        position: Tween<Offset>(
          begin: const Offset(0, 0.04),
          end: Offset.zero,
        ).animate(curved),
        child: ScaleTransition(
          scale: Tween<double>(begin: 0.98, end: 1).animate(curved),
          child: FadeTransition(
            opacity: Tween<double>(begin: 1, end: 0.6).animate(secondaryAnimation),
            child: child,
          ),
        ),
      ),
    );
  }
}

const PageTransitionsTheme shPageTransitions = PageTransitionsTheme(
  builders: <TargetPlatform, PageTransitionsBuilder>{
    TargetPlatform.android: ShPageTransitionsBuilder(),
    TargetPlatform.iOS: ShPageTransitionsBuilder(),
    TargetPlatform.linux: ShPageTransitionsBuilder(),
    TargetPlatform.macOS: ShPageTransitionsBuilder(),
    TargetPlatform.windows: ShPageTransitionsBuilder(),
    TargetPlatform.fuchsia: ShPageTransitionsBuilder(),
  },
);

/// Staggered entrance for bento tiles and list rows: fade + rise, delayed by [index].
class ShStaggerIn extends StatelessWidget {
  const ShStaggerIn({super.key, required this.index, required this.child});

  final int index;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (MotionTokens.shouldReduceMotion(context)) return child;
    final int delay = (index.clamp(0, 10)) * 60;
    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: 1),
      duration: Duration(milliseconds: 380 + delay),
      curve: Interval(delay / (380 + delay), 1, curve: Curves.easeOutCubic),
      builder: (BuildContext context, double v, Widget? _) => Opacity(
        opacity: v,
        child: Transform.translate(offset: Offset(0, (1 - v) * 18), child: child),
      ),
    );
  }
}

/// Tactile press physics: scales to 97 % while pressed and springs back.
class ShPressable extends StatefulWidget {
  const ShPressable({super.key, required this.child, this.onTap});

  final Widget child;
  final VoidCallback? onTap;

  @override
  State<ShPressable> createState() => _ShPressableState();
}

class _ShPressableState extends State<ShPressable> {
  bool _down = false;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTapDown: (_) => setState(() => _down = true),
      onTapCancel: () => setState(() => _down = false),
      onTapUp: (_) => setState(() => _down = false),
      onTap: widget.onTap,
      child: AnimatedScale(
        scale: _down ? 0.97 : 1,
        duration: const Duration(milliseconds: 110),
        curve: Curves.easeOut,
        child: widget.child,
      ),
    );
  }
}

/// Prescription lifecycle shown by [ShMorphBadge].
enum RxBadgeStatus { pending, partial, done, cancelled, expired }

/// Status pill whose colour, icon and label morph smoothly when the status changes
/// (قيد الصرف → اتصرف جزء → اتصرفت بالكامل). Colour is never the only signal: icon + label always show.
class ShMorphBadge extends StatelessWidget {
  const ShMorphBadge({super.key, required this.status});

  final RxBadgeStatus status;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final (String, IconData, Color, Color) v = switch (status) {
      RxBadgeStatus.pending => (ar ? 'قيد الصرف' : 'Pending', Icons.schedule, c.primarySubtle, c.onPrimarySubtle),
      RxBadgeStatus.partial => (ar ? 'اتصرف جزء' : 'Partly dispensed', Icons.timelapse, c.warningSurface, c.warning),
      RxBadgeStatus.done => (ar ? 'اتصرفت بالكامل' : 'Fully dispensed', Icons.check_circle_outline, c.successSurface, c.success),
      RxBadgeStatus.cancelled => (ar ? 'ملغية' : 'Cancelled', Icons.cancel_outlined, c.muted, c.mutedForeground),
      RxBadgeStatus.expired => (ar ? 'منتهية' : 'Expired', Icons.hourglass_disabled_outlined, c.muted, c.mutedForeground),
    };
    return AnimatedContainer(
      duration: const Duration(milliseconds: 280),
      curve: const Cubic(0.2, 0, 0, 1),
      padding: const EdgeInsetsDirectional.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: v.$3,
        borderRadius: BorderRadius.circular(8),
      ),
      child: AnimatedSwitcher(
        duration: const Duration(milliseconds: 250),
        transitionBuilder: (Widget w, Animation<double> a) => FadeTransition(
          opacity: a,
          child: SlideTransition(
            position: Tween<Offset>(begin: const Offset(0, 0.4), end: Offset.zero).animate(a),
            child: w,
          ),
        ),
        child: Row(
          key: ValueKey<RxBadgeStatus>(status),
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Icon(v.$2, size: 16, color: v.$4),
            const SizedBox(width: 6),
            Text(v.$1, style: ShFonts.bodyStyle(color: v.$4, size: 13, weight: FontWeight.w600)),
          ],
        ),
      ),
    );
  }
}

/// Bottom sheet with a gentle spring settle (overshoot) instead of the stock linear slide.
Future<T?> showShSheet<T>(
  BuildContext context, {
  required WidgetBuilder builder,
  bool scrollControlled = true,
}) {
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: scrollControlled,
    showDragHandle: true,
    useSafeArea: true,
    sheetAnimationStyle: MotionTokens.shouldReduceMotion(context)
        ? const AnimationStyle(duration: Duration(milliseconds: 120))
        : const AnimationStyle(
            duration: Duration(milliseconds: 460),
            reverseDuration: Duration(milliseconds: 220),
            curve: Curves.easeOutBack,
            reverseCurve: Curves.easeInCubic,
          ),
    builder: builder,
  );
}
