import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../prefs/preferences.dart';

/// A button in the app bar. People who chose "a word next to every icon" see the word under it.
class ToolButton extends ConsumerWidget {
  const ToolButton({super.key, required this.icon, required this.label, required this.onPressed, this.tooltip});

  final Widget icon;
  final String label;
  final String? tooltip;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.watch(preferencesProvider.select((Preferences p) => p.labels))) {
      return IconButton(tooltip: tooltip ?? label, onPressed: onPressed, icon: icon);
    }
    return Semantics(
      button: true,
      label: tooltip ?? label,
      excludeSemantics: true,
      onTap: onPressed,
      child: InkResponse(
        onTap: onPressed,
        radius: 32,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minWidth: 52, maxWidth: 74, minHeight: 52),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            children: <Widget>[
              icon,
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  label,
                  textScaler: TextScaler.noScaling,
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, height: 1.3),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
