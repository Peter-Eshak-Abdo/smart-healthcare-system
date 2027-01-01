import 'package:material_ui/material_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config/firebase_config.dart';
import '../../core/widgets/page_tools.dart';
import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';
import '../care/care_data.dart';
import '../care/care_widgets.dart';
import '../patient/presentation/patient_widgets.dart' show PatientSection, cairoFormat;
import 'payment_labels.dart';

/// The digital receipt. Its QR code opens a public page that says whether it is genuine.
class ReceiptScreen extends StatelessWidget {
  const ReceiptScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final String lang = langOf(context);
    return CarePage(
      title: l.rcpTitle,
      guide: const PageTools(guide: 'receipt'),
      children: <Widget>[
        Live(
          path: '/v1/payments/$id/receipt',
          builder: (BuildContext context, Json d, _) {
            final Json r = jsonMap(d['receipt']);
            final List<Object?> refs = r['transfer_references'] as List<Object?>? ?? const <Object?>[];
            return PatientSection(
              key: const Key('receipt'),
              icon: Icons.verified_outlined,
              title: '${l.rcpNo} ${r['receipt_no']}',
              action: PayPill('${r['status']}'),
              children: <Widget>[
                if (d['from_snapshot'] == true) NoteBox(l.rcpSaved, tone: ShPillTone.info),
                if (r['is_test'] == true) NoteBox(l.payLTest, icon: Icons.science_outlined),
                AmountRow(label: l.rcpPayee, value: '${r['payee_name']}'),
                AmountRow(label: l.rcpPayer, value: '${r['payer_name']}'),
                AmountRow(label: l.rcpAt, value: cairoFormat(context, r['issued_at'], 'd MMMM y، h:mm a')),
                AmountRow(label: l.rcpMethod, value: methodName(l, r)),
                AmountRow(label: l.payReference, value: '${r['payment_reference']}'),
                if (refs.isNotEmpty) AmountRow(label: l.payRef, value: refs.join(' · ')),
                const Divider(height: 24),
                for (final Json b in jsonList(r['lines'])) AmountRow(label: '${jsonMap(b['label'])[lang]}', value: money(b['amount_egp'], lang)),
                AmountRow(label: l.payPaid, value: money(r['paid_egp'], lang), strong: true),
                if ((r['refunded_egp']! as num) > 0) AmountRow(label: l.payBack, value: money(r['refunded_egp'], lang)),
                const SizedBox(height: 16),
                Center(
                  child: Semantics(
                    label: l.rcpScan,
                    child: Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)),
                      child: QrImageView(key: const Key('receipt-qr'), data: '${r['verify_url']}', size: 170, backgroundColor: Colors.white),
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                Text(l.rcpScan, textAlign: TextAlign.center),
                const SizedBox(height: 12),
                FilledButton.icon(
                  key: const Key('receipt-print'),
                  onPressed: () => launchUrl(Uri.parse('${FirebaseConfig.webPortalUrl}${lang == 'en' ? '/en' : ''}/print/receipts/$id'), mode: LaunchMode.externalApplication),
                  icon: const Icon(Icons.picture_as_pdf_outlined),
                  label: Text(l.rcpPrint),
                ),
                TextButton(onPressed: () => launchUrl(Uri.parse('${r['verify_url']}'), mode: LaunchMode.externalApplication), child: Text(l.rcpVerify)),
              ],
            );
          },
        ),
      ],
    );
  }
}
