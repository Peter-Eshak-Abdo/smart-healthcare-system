import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../l10n/app_localizations.dart';
import '../theme/sh_colors.dart';

/// The Egyptian ambulance: free, day and night.
const String ambulance = '123';

/// Test seam: answers whether the number was handed to a phone app.
@visibleForTesting
Future<bool> Function(Uri uri)? dialler;

/// Computers often have nothing that dials, and do not say so.
bool get _computer => switch (defaultTargetPlatform) {
      TargetPlatform.android || TargetPlatform.iOS => false,
      _ => true,
    };

Future<bool> _dial(Uri uri) async {
  try {
    final Future<bool> Function(Uri)? seam = dialler;
    if (seam != null) return await seam(uri);
    // In a browser the same tab: a new one would be blocked or stay empty.
    return await launchUrl(uri, mode: LaunchMode.externalApplication, webOnlyWindowName: '_self');
  } catch (_) {
    return false;
  }
}

/// Opens the phone app with [number] ready to dial. Without a phone app it shows the number, with a button to copy it:
/// an emergency button must never do nothing.
Future<void> callNumber(BuildContext context, String number) async {
  final AppLocalizations l = AppLocalizations.of(context);
  final ScaffoldMessengerState? bar = ScaffoldMessenger.maybeOf(context);
  final bool dialled = await _dial(Uri(scheme: 'tel', path: number));
  if (dialled && !_computer) return;
  if (!_computer) {
    bar?.showSnackBar(
      SnackBar(
        key: const Key('call-fallback'),
        content: Text(l.callNone(number)),
        duration: const Duration(seconds: 12),
        action: SnackBarAction(label: l.callCopy, onPressed: () => Clipboard.setData(ClipboardData(text: number))),
      ),
    );
    return;
  }
  if (!context.mounted) return;
  await showDialog<void>(
    context: context,
    builder: (BuildContext ctx) => AlertDialog(
      key: const Key('call-helper'),
      icon: Icon(Icons.call, color: ctx.shColors.danger, size: 36),
      title: Text(number, textDirection: TextDirection.ltr, style: TextStyle(fontSize: 44, fontWeight: FontWeight.w900, color: ctx.shColors.danger)),
      content: Text('${number == ambulance ? '${l.callAmbulance}\n\n' : ''}${l.callBody}', textAlign: TextAlign.center),
      actions: <Widget>[
        TextButton(onPressed: () => Navigator.pop(ctx), child: Text(l.callClose)),
        FilledButton.icon(
          key: const Key('call-copy'),
          onPressed: () async {
            await Clipboard.setData(ClipboardData(text: number));
            if (ctx.mounted) Navigator.pop(ctx);
            bar?.showSnackBar(SnackBar(content: Text(l.callCopied)));
          },
          icon: const Icon(Icons.copy),
          label: Text(l.callCopy),
        ),
      ],
    ),
  );
}
