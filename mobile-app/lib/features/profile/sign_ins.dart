import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/sh_colors.dart';
import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';
import '../auth/presentation/sign_out_button.dart' show signOutAndReturnToLogin;
import '../care/care_data.dart';
import '../care/care_widgets.dart';
import '../health/health_screen.dart' show askSure;
import '../patient/presentation/patient_widgets.dart' show PatientSection, cairoFormat;

const String _path = '/v1/auth/sessions';

/// Every place where the account is signed in, and a way to end it there.
class SignIns extends StatelessWidget {
  const SignIns({super.key});

  @override
  Widget build(BuildContext context) => Live(path: _path, quiet: true, builder: (_, Json d, LiveState page) => _List(rows: jsonList(d['data']), page: page));
}

class _List extends ConsumerStatefulWidget {
  const _List({required this.rows, required this.page});
  final List<Json> rows;
  final LiveState page;

  @override
  ConsumerState<_List> createState() => _ListState();
}

class _ListState extends ConsumerState<_List> with Sends {
  static const int _first = 5;
  bool _all = false;

  Future<void> _end(String question, Future<Json?> Function() work) async {
    if (await askSure(context, question) && await work() != null) await widget.page.reload();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    String when(Object? iso) => cairoFormat(context, iso, 'd MMM، h:mm a');
    return PatientSection(
      key: const Key('sign-ins'),
      icon: Icons.devices_outlined,
      title: l.devTitle,
      children: <Widget>[
        Text(l.devHint, style: const TextStyle(height: 1.6)),
        for (final (int i, Json s) in widget.rows.indexed)
          if (_all || s['current'] == true || i < _first) ListTile(
            key: Key('sign-in-${s['id']}'),
            contentPadding: EdgeInsets.zero,
            leading: Icon(s['client'] == 'app' ? Icons.smartphone : Icons.computer, color: context.shColors.primary),
            title: Text(s['device'] == 'Unknown device' ? l.devUnknown : '${s['device']}'),
            subtitle: Text('${l.devSeen} ${when(s['last_seen_at'])}'),
            trailing: s['current'] == true
                ? ShStatusPill(label: l.devHere, icon: Icons.check_circle_outline, tone: ShPillTone.success)
                : IconButton(tooltip: l.devEnd, icon: const Icon(Icons.logout), onPressed: busy ? null : () => _end(l.devEndAsk, () => send('$_path/${s['id']}', method: 'DELETE'))),
          ),
        if (!_all && widget.rows.length > _first) TextButton(key: const Key('all-sign-ins'), onPressed: () => setState(() => _all = true), child: Text(l.devMore)),
        if (problem != null) ShProblemNote(problem!),
        const SizedBox(height: 8),
        if (widget.rows.any((Json s) => s['current'] != true))
          OutlinedButton(key: const Key('end-others'), onPressed: busy ? null : () => _end(l.devOthersAsk, () => send('$_path/end-others')), child: Text(l.devOthers)),
        TextButton(
          key: const Key('sign-out-everywhere'),
          onPressed: busy
              ? null
              : () async {
                  if (!await askSure(context, l.devAllAsk)) return;
                  // Ends every session, also this one, and clears what the app keeps.
                  if (context.mounted) await signOutAndReturnToLogin(context, ref);
                },
          child: Text(l.devAll, style: TextStyle(color: context.shColors.danger)),
        ),
      ],
    );
  }
}
