import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../guide/guide_sheet.dart';
import '../guide/guide_tour.dart';
import '../guide/guides.dart';
import '../prefs/preferences.dart';
import 'tool_button.dart';

/// "Guide" and "Settings", at the top of every screen. [guide] is the id in `assets/guides/pages.json`.
class PageTools extends ConsumerStatefulWidget {
  const PageTools({super.key, required this.guide, this.settings = true});

  final String guide;
  final bool settings;

  @override
  ConsumerState<PageTools> createState() => _PageToolsState();
}

class _PageToolsState extends ConsumerState<PageTools> {
  Timer? _later;

  @override
  void initState() {
    super.initState();
    // `…?guide=tour` opens a page with its walk already started: for links in help messages, and for the script
    // that takes the guide pictures.
    final GoRouter? router = GoRouter.maybeOf(context);
    final String? mode = router?.routeInformationProvider.value.uri.queryParameters['guide'];
    if (mode == null) return;
    _later = Timer(const Duration(milliseconds: 2500), () async {
      final Guide? g = (await ref.read(guidesProvider.future))[widget.guide];
      if (mounted && g != null) showTour(context, g, picture: mode == 'picture');
    });
  }

  @override
  void dispose() {
    _later?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final bool words = !ref.watch(preferencesProvider).labels && MediaQuery.sizeOf(context).width >= 600;
    void open() => unawaited(openGuide(context, ref, widget.guide));
    // The words under the icons are wider than the icons: keep them off the edge.
    return Padding(
      padding: const EdgeInsetsDirectional.only(end: 8),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          if (words)
            TextButton.icon(key: const Key('open-guide'), onPressed: open, icon: const Icon(Icons.help_outline), label: Text(l.guideOpen))
          else
            ToolButton(key: const Key('open-guide'), label: l.guideOpen, onPressed: open, icon: const Icon(Icons.help_outline)),
          if (widget.settings)
            ToolButton(
              key: const Key('open-settings'),
              label: l.setOpen,
              onPressed: () => context.push('/settings'),
              icon: const Icon(Icons.settings_outlined),
            ),
        ],
      ),
    );
  }
}
