import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/sh_colors.dart';
import '../../core/widgets/home_or_back_button.dart';
import '../../core/widgets/problem_card.dart';
import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';

/// Title bar, guide and a scrolling column; the frame of every page of payments, orders and the profile.
class CarePage extends StatelessWidget {
  const CarePage({super.key, required this.title, required this.guide, required this.children, this.home = '/p/home'});

  final String title;
  final Widget guide;
  final List<Widget> children;
  final String home;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(leading: HomeOrBackButton(home: home), title: Text(title), actions: <Widget>[guide]),
        body: ShAdaptiveBody(
          maxWidth: 720,
          child: ListView(
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            padding: const EdgeInsetsDirectional.all(16),
            children: children,
          ),
        ),
      );
}

class AmountRow extends StatelessWidget {
  const AmountRow({super.key, required this.label, required this.value, this.strong = false, this.valueKey});

  final String label;
  final String value;
  final bool strong;
  final Key? valueKey;

  @override
  Widget build(BuildContext context) {
    final TextStyle style = TextStyle(fontSize: strong ? 17 : 14, fontWeight: strong ? FontWeight.w800 : FontWeight.w500);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Expanded(child: Text(label, style: strong ? style : style.copyWith(color: context.shColors.mutedForeground))),
          const SizedBox(width: 12),
          Flexible(child: Text(value, key: valueKey, style: style, textAlign: TextAlign.end)),
        ],
      ),
    );
  }
}

/// A value that has to be typed somewhere else, with a button that copies it.
class CopyValue extends StatefulWidget {
  const CopyValue(this.value, {super.key});
  final String value;

  @override
  State<CopyValue> createState() => _CopyValueState();
}

class _CopyValueState extends State<CopyValue> {
  bool _done = false;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    return Row(
      children: <Widget>[
        Flexible(
          child: Text(widget.value, textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
        ),
        IconButton(
          tooltip: '${_done ? l.payCopied : l.payCopy} ${widget.value}',
          onPressed: () async {
            await Clipboard.setData(ClipboardData(text: widget.value));
            if (mounted) setState(() => _done = true);
          },
          icon: Icon(_done ? Icons.check_rounded : Icons.copy_rounded, size: 20, color: _done ? context.shColors.success : null),
        ),
      ],
    );
  }
}

/// A short message in its own box: a warning, a hint, an answer.
class NoteBox extends StatelessWidget {
  const NoteBox(this.text, {super.key, this.tone = ShPillTone.warning, this.icon});

  final String text;
  final ShPillTone tone;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    final Color tint = switch (tone) {
      ShPillTone.warning => c.warning,
      ShPillTone.danger => c.danger,
      ShPillTone.success => c.success,
      ShPillTone.info => c.info,
    };
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: tint.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(14), border: Border.all(color: tint.withValues(alpha: 0.35))),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(icon ?? (tone == ShPillTone.success ? Icons.check_circle_outline : Icons.info_outline), color: tint, size: 20),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: const TextStyle(fontWeight: FontWeight.w600, height: 1.5))),
        ],
      ),
    );
  }
}

/// Asks before something that cannot be taken back.
Future<bool> askFirst(BuildContext context, {required String title, required String body}) async {
  final AppLocalizations l = AppLocalizations.of(context);
  return await showDialog<bool>(
        context: context,
        builder: (BuildContext ctx) => AlertDialog(
          title: Text(title),
          content: Text(body),
          actions: <Widget>[
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(l.payNo)),
            FilledButton(key: const Key('ask-yes'), onPressed: () => Navigator.pop(ctx, true), child: Text(l.payYes)),
          ],
        ),
      ) ??
      false;
}

/// Buttons − n +, each big enough for a thumb.
class Amount extends StatelessWidget {
  const Amount({super.key, required this.value, required this.name, required this.onChanged, this.min = 0, this.max = 50});

  final int value;
  final int min;
  final int max;
  final String name;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        IconButton.outlined(tooltip: '${l.lineLess} $name', onPressed: value > min ? () => onChanged(value - 1) : null, icon: const Icon(Icons.remove)),
        ConstrainedBox(
          constraints: const BoxConstraints(minWidth: 36),
          child: Text('$value', textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
        ),
        IconButton.outlined(key: const Key('more'), tooltip: '${l.lineMore} $name', onPressed: value < max ? () => onChanged(value + 1) : null, icon: const Icon(Icons.add)),
      ],
    );
  }
}

/// A line in a list that opens a page.
class GoTile extends ConsumerWidget {
  const GoTile({super.key, required this.icon, required this.title, this.subtitle, this.trailing, required this.onTap});

  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? trailing;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ShColors c = context.shColors;
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: <Widget>[
              CircleAvatar(backgroundColor: c.primary.withValues(alpha: 0.14), child: Icon(icon, color: c.primary)),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
                    if (subtitle != null) Text(subtitle!, style: TextStyle(color: c.mutedForeground, fontSize: 13)),
                    if (trailing != null) Padding(padding: const EdgeInsets.only(top: 6), child: trailing),
                  ],
                ),
              ),
              Icon(Icons.arrow_forward, size: 18, color: c.mutedForeground),
            ],
          ),
        ),
      ),
    );
  }
}

/// What went wrong with the last change, under the button that was pressed.
class ShProblemNote extends StatelessWidget {
  const ShProblemNote(this.error, {super.key, this.onRetry});

  final Object error;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 12),
        child: ShProblemCard(error: error, onRetry: onRetry),
      );
}
