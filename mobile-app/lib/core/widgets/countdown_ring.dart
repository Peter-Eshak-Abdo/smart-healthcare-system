import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../theme/app_theme.dart';
import '../theme/sh_colors.dart';

/// Circular timer used by the patient pickup QR (10 min) and the pharmacist dispensing context
/// (15 min). The arc drains, the colour turns amber in the final minute and red at zero, and
/// `onExpired` fires once. Presentation only: it never contacts the backend.
class CountdownRing extends StatefulWidget {
  const CountdownRing({
    super.key,
    required this.total,
    this.remaining,
    this.onExpired,
    this.size = 96,
    this.label,
  });

  final Duration total;

  /// Start from here instead of [total] (e.g. the server-reported time left).
  final Duration? remaining;
  final VoidCallback? onExpired;
  final double size;
  final String? label;

  @override
  State<CountdownRing> createState() => _CountdownRingState();
}

class _CountdownRingState extends State<CountdownRing> {
  late Duration _left = widget.remaining ?? widget.total;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      if (_left <= Duration.zero) return;
      setState(() => _left -= const Duration(seconds: 1));
      if (_left <= Duration.zero) widget.onExpired?.call();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  String _fmt(Duration d) {
    final int s = d.inSeconds.clamp(0, 86400);
    return '${(s ~/ 60).toString().padLeft(2, '0')}:${(s % 60).toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    final bool expired = _left <= Duration.zero;
    final bool warning = !expired && _left <= const Duration(seconds: 60);
    final Color tint = expired
        ? colors.danger
        : warning
        ? colors.warning
        : colors.primary;
    final double progress = widget.total.inSeconds == 0
        ? 0
        : (_left.inSeconds / widget.total.inSeconds).clamp(0.0, 1.0);

    return Semantics(
      label: '${widget.label ?? ''} ${_fmt(_left)}',
      child: SizedBox(
        width: widget.size,
        height: widget.size,
        child: Stack(
          alignment: Alignment.center,
          children: <Widget>[
            SizedBox.expand(
              child: TweenAnimationBuilder<double>(
                tween: Tween<double>(end: progress),
                duration: const Duration(milliseconds: 900),
                builder: (BuildContext context, double p, Widget? _) =>
                    CircularProgressIndicator(
                      value: p,
                      strokeWidth: widget.size * 0.08,
                      strokeCap: StrokeCap.round,
                      backgroundColor: colors.border,
                      valueColor: AlwaysStoppedAnimation<Color>(tint),
                    ),
              ),
            ),
            Column(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Text(
                  _fmt(_left),
                  textDirection: TextDirection.ltr,
                  style: ShFonts.numberStyle(
                    color: tint,
                    size: widget.size * 0.24,
                    weight: FontWeight.w800,
                  ),
                ),
                if (widget.label != null)
                  Text(
                    widget.label!,
                    style: ShFonts.bodyStyle(
                      color: colors.mutedForeground,
                      size: widget.size * 0.11,
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
