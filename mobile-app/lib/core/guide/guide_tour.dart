import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../theme/motion_tokens.dart';
import '../theme/sh_colors.dart';
import '../voice/voice.dart';
import 'guides.dart';

OverlayEntry? _open;

/// Walks over the page step by step. [picture] shows all numbers at once (used to make the guide pictures).
void showTour(BuildContext context, Guide guide, {bool picture = false}) {
  _open?.remove();
  final OverlayState overlay = Overlay.of(context, rootOverlay: true);
  void close() {
    _open?.remove();
    _open = null;
  }

  overlay.insert(
    _open = OverlayEntry(
      builder: (_) => picture ? _Numbers(guide: guide) : GuideTour(guide: guide, onClose: close),
    ),
  );
}

Rect? _placeOf(String target) {
  final RenderObject? box = findTarget(target)?.findRenderObject();
  return box is RenderBox ? box.localToGlobal(Offset.zero) & box.size : null;
}

/// Darkens the page except for the thing that is being explained.
class GuideTour extends ConsumerStatefulWidget {
  const GuideTour({super.key, required this.guide, required this.onClose});

  final Guide guide;
  final VoidCallback onClose;

  @override
  ConsumerState<GuideTour> createState() => _GuideTourState();
}

class _GuideTourState extends ConsumerState<GuideTour> {
  int _at = 0;
  Rect? _spot;
  Timer? _follow;
  late final Voice _voice = ref.read(voiceProvider);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _go(0));
  }

  @override
  void dispose() {
    _follow?.cancel();
    unawaited(_voice.stop());
    super.dispose();
  }

  Future<void> _go(int step) async {
    if (!mounted) return;
    if (step >= widget.guide.steps.length) return widget.onClose();
    _follow?.cancel();
    setState(() => _at = step);
    final GuideStep s = widget.guide.steps[step];
    _voice.alert(s.text[Localizations.localeOf(context).languageCode]!);
    final BuildContext? target = await _reveal(s.target);
    if (!mounted || _at != step) return;
    if (target != null && target.mounted && Scrollable.maybeOf(target) != null) {
      await Scrollable.ensureVisible(
        target,
        alignment: 0.35,
        duration: MotionTokens.shouldReduceMotion(context) ? Duration.zero : MotionTokens.normal,
      );
    }
    if (!mounted || _at != step) return;
    void place() {
      final Rect? now = _placeOf(s.target);
      if (mounted && now != _spot) setState(() => _spot = now);
    }

    place();
    _follow = Timer.periodic(const Duration(milliseconds: 250), (_) => place());
  }

  /// Long lists build only what is near the screen, so the page is scrolled until the thing exists.
  Future<BuildContext?> _reveal(String target) async {
    BuildContext? found = findTarget(target);
    final ScrollableState? list = found == null ? _mainList() : null;
    if (list == null) return found;
    final ScrollPosition p = list.position;
    for (double at = p.minScrollExtent; found == null; at += p.viewportDimension * 0.8) {
      p.jumpTo(math.min(at, p.maxScrollExtent));
      await WidgetsBinding.instance.endOfFrame;
      if (!mounted || !list.mounted) return null;
      found = findTarget(target);
      if (at >= p.maxScrollExtent) break;
    }
    return found;
  }

  static ScrollableState? _mainList() {
    ScrollableState? list;
    void visit(Element e) {
      if (list != null) return;
      if (e is StatefulElement && e.state is ScrollableState) {
        final ScrollableState s = e.state as ScrollableState;
        final bool usable = s.axisDirection == AxisDirection.down && s.position.hasContentDimensions;
        if (usable && s.position.maxScrollExtent > 0 && (ModalRoute.of(e)?.isCurrent ?? false)) {
          list = s;
          return;
        }
      }
      e.visitChildren(visit);
    }

    WidgetsBinding.instance.rootElement?.visitChildren(visit);
    return list;
  }

  KeyEventResult _onKey(FocusNode _, KeyEvent e) {
    if (e is! KeyDownEvent) return KeyEventResult.ignored;
    if (e.logicalKey == LogicalKeyboardKey.escape) {
      widget.onClose();
    } else if (e.logicalKey == LogicalKeyboardKey.pageDown) {
      unawaited(_go(_at + 1));
    } else {
      return KeyEventResult.ignored;
    }
    return KeyEventResult.handled;
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final Size screen = MediaQuery.sizeOf(context);
    final int all = widget.guide.steps.length;
    final bool last = _at == all - 1;
    final bool below = _spot == null || _spot!.center.dy < screen.height / 2;
    return Focus(
      autofocus: true,
      onKeyEvent: _onKey,
      child: Material(
        key: const Key('guide-tour-layer'),
        type: MaterialType.transparency,
        child: Stack(
          children: <Widget>[
            Positioned.fill(
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => _go(_at + 1),
                child: CustomPaint(painter: _SpotPainter(_spot, Colors.black.withValues(alpha: 0.66), c.info)),
              ),
            ),
            if (_spot != null) _Number.at(_spot!, _at + 1, screen),
            PositionedDirectional(
              start: 14,
              end: 14,
              top: below ? null : 14,
              bottom: below ? 14 : null,
              child: SafeArea(
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 460),
                    child: Semantics(
                      liveRegion: true,
                      child: Card(
                        elevation: 12,
                        child: Padding(
                          padding: const EdgeInsets.all(18),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: <Widget>[
                              Text(l.guideOf(all, _at + 1), style: TextStyle(color: c.primary, fontWeight: FontWeight.w800)),
                              const SizedBox(height: 6),
                              Text(
                                widget.guide.steps[_at].text[l.localeName]!,
                                key: const Key('tour-text'),
                                style: Theme.of(context).textTheme.titleMedium,
                              ),
                              const SizedBox(height: 14),
                              OverflowBar(
                                alignment: MainAxisAlignment.end,
                                overflowAlignment: OverflowBarAlignment.end,
                                spacing: 8,
                                overflowSpacing: 8,
                                children: <Widget>[
                                  TextButton(key: const Key('tour-close'), onPressed: widget.onClose, child: Text(l.guideClose)),
                                  if (_at > 0) TextButton(onPressed: () => _go(_at - 1), child: Text(l.guideBack)),
                                  FilledButton(
                                    key: const Key('tour-next'),
                                    style: FilledButton.styleFrom(minimumSize: const Size(96, 48)),
                                    onPressed: () => _go(_at + 1),
                                    child: Text(last ? l.guideDone : l.guideNext),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Numbers extends StatefulWidget {
  const _Numbers({required this.guide});

  final Guide guide;

  @override
  State<_Numbers> createState() => _NumbersState();
}

class _NumbersState extends State<_Numbers> {
  /// Things move while the page is still loading.
  late final Timer _follow = Timer.periodic(const Duration(milliseconds: 400), (_) => setState(() {}));

  @override
  void initState() {
    super.initState();
    _follow;
  }

  @override
  void dispose() {
    _follow.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final Size screen = MediaQuery.sizeOf(context);
    final List<Rect?> places = widget.guide.steps.map((GuideStep s) => _placeOf(s.target)).toList();
    return IgnorePointer(
      child: Material(
        type: MaterialType.transparency,
        child: Stack(
          children: <Widget>[
            for (final (int i, Rect? r) in places.indexed)
              if (r != null) ...<Widget>[
                Positioned.fill(child: CustomPaint(painter: _SpotPainter(r, null, const Color(0xFFF59E0B)))),
                _Number.at(r, i + 1, screen),
              ],
          ],
        ),
      ),
    );
  }
}

class _Number extends StatelessWidget {
  const _Number(this.n);

  final int n;

  static Widget at(Rect spot, int n, Size screen) => Positioned(
        left: (spot.right - 14).clamp(4, screen.width - 38),
        top: (spot.top - 18).clamp(4, screen.height - 38),
        child: _Number(n),
      );

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: Container(
          width: 34,
          height: 34,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: const Color(0xFFF59E0B),
            shape: BoxShape.circle,
            border: Border.all(color: Colors.white, width: 3),
          ),
          child: Text(
            '$n',
            textScaler: TextScaler.noScaling,
            style: const TextStyle(color: Color(0xFF111827), fontWeight: FontWeight.w900, fontSize: 16, height: 1),
          ),
        ),
      );
}

class _SpotPainter extends CustomPainter {
  const _SpotPainter(this.spot, this.shade, this.ring);

  final Rect? spot;
  final Color? shade;
  final Color ring;

  @override
  void paint(Canvas canvas, Size size) {
    final RRect? hole = spot == null
        ? null
        : RRect.fromRectAndRadius(
            spot!.inflate(7).intersect((Offset.zero & size).deflate(2)),
            const Radius.circular(16),
          );
    if (shade != null) {
      final Path dark = Path()
        ..fillType = PathFillType.evenOdd
        ..addRect(Offset.zero & size);
      if (hole != null) dark.addRRect(hole);
      canvas.drawPath(dark, Paint()..color = shade!);
    }
    if (hole != null) {
      canvas.drawRRect(
        hole,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 4
          ..color = ring,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _SpotPainter old) => old.spot != spot || old.shade != shade || old.ring != ring;
}
