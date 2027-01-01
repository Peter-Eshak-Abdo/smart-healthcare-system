import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../l10n/app_localizations.dart';
import '../prefs/preferences.dart';
import '../theme/app_theme.dart';
import '../theme/sh_colors.dart';
import '../widgets/sh_logo.dart';
import 'bridge_stub.dart' if (dart.library.js_interop) 'bridge_web.dart';

/// Offers to put the site on the home screen. With [later] it can be sent away for two weeks.
class InstallCard extends ConsumerStatefulWidget {
  const InstallCard({super.key, this.later = false});

  final bool later;

  @override
  ConsumerState<InstallCard> createState() => _InstallCardState();
}

class _InstallCardState extends ConsumerState<InstallCard> {
  static const String _slot = 'sh-install-later';
  late String _state = installState();
  late bool _hidden = widget.later && _sentAway();

  SharedPreferences? get _store => ref.read(sharedPreferencesProvider);

  bool _sentAway() {
    final int at = _store?.getInt(_slot) ?? 0;
    return DateTime.now().millisecondsSinceEpoch - at < const Duration(days: 14).inMilliseconds;
  }

  @override
  Widget build(BuildContext context) {
    if (_hidden || _state == 'none') return const SizedBox.shrink();
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    return Container(
      key: const Key('install-card'),
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: c.infoSurface,
        borderRadius: BorderRadius.circular(ShRadii.md),
        border: Border.all(color: c.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Row(
            children: <Widget>[
              const ShLogoMark(size: 40),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(l.pwaTitle, style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text(_state == 'ios' ? l.pwaIos : l.pwaBody, style: Theme.of(context).textTheme.bodySmall),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            alignment: WrapAlignment.end,
            children: <Widget>[
              if (widget.later)
                TextButton(
                  onPressed: () {
                    _store?.setInt(_slot, DateTime.now().millisecondsSinceEpoch);
                    setState(() => _hidden = true);
                  },
                  child: Text(l.pwaLater),
                ),
              if (_state == 'ready')
                FilledButton.icon(
                  key: const Key('install-app'),
                  style: FilledButton.styleFrom(minimumSize: const Size(140, 48)),
                  onPressed: () async {
                    await askInstall();
                    if (mounted) setState(() => _state = installState());
                  },
                  icon: const Icon(Icons.install_mobile),
                  label: Text(l.pwaInstall),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
