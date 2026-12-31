import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../../l10n/app_localizations.dart';
import '../theme/sh_colors.dart';

/// The camera view that reads QR codes. On the web the reading engine comes from our own site
/// (`web/vendor/zxing`), because the security policy refuses scripts from other servers.
class ShQrScanner extends StatefulWidget {
  const ShQrScanner({super.key, required this.onCode});

  final void Function(String code) onCode;

  @override
  State<ShQrScanner> createState() => _ShQrScannerState();
}

class _ShQrScannerState extends State<ShQrScanner> {
  @override
  void initState() {
    super.initState();
    if (kIsWeb) MobileScannerPlatform.instance.setBarcodeLibraryScriptUrl('/vendor/zxing/reader.js');
  }

  @override
  Widget build(BuildContext context) {
    return MobileScanner(
      onDetect: (BarcodeCapture capture) {
        final String? value = capture.barcodes.firstOrNull?.rawValue;
        if (value != null) widget.onCode(value);
      },
      errorBuilder: (BuildContext context, MobileScannerException _) {
        final ShColors colors = context.shColors;
        return ColoredBox(
          color: colors.sunk,
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Icon(Icons.no_photography_outlined, size: 36, color: colors.mutedForeground),
                  const SizedBox(height: 12),
                  Text(
                    AppLocalizations.of(context).scannerNoCamera,
                    textAlign: TextAlign.center,
                    style: TextStyle(color: colors.foreground),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}
