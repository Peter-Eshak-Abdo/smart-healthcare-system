import 'package:material_ui/material_ui.dart';

import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';
import '../care/care_data.dart';

(String, IconData, ShPillTone) payStatus(AppLocalizations l, String s) => switch (s) {
      'AWAITING_PROOF' => (l.payLStatusAwaitingProof, Icons.hourglass_top, ShPillTone.warning),
      'PENDING_AT_DESK' => (l.payLStatusPendingAtDesk, Icons.payments_outlined, ShPillTone.info),
      'PROCESSING_GATEWAY' => (l.payLStatusProcessingGateway, Icons.sync, ShPillTone.info),
      'AWAITING_VERIFICATION' => (l.payLStatusAwaitingVerification, Icons.manage_search, ShPillTone.info),
      'PENDING_RECONCILIATION' => (l.payLStatusPendingReconciliation, Icons.balance, ShPillTone.warning),
      'CONFIRMED' => (l.payLStatusConfirmed, Icons.check_circle_outline, ShPillTone.success),
      'PARTIALLY_PAID' => (l.payLStatusPartiallyPaid, Icons.timelapse, ShPillTone.warning),
      'FAILED' => (l.payLStatusFailed, Icons.error_outline, ShPillTone.danger),
      'EXPIRED' => (l.payLStatusExpired, Icons.timer_off_outlined, ShPillTone.danger),
      'CANCELLED' => (l.payLStatusCancelled, Icons.cancel_outlined, ShPillTone.info),
      'REFUND_PENDING' => (l.payLStatusRefundPending, Icons.undo, ShPillTone.warning),
      'REFUNDED' => (l.payLStatusRefunded, Icons.undo, ShPillTone.info),
      'PARTIALLY_REFUNDED' => (l.payLStatusPartiallyRefunded, Icons.undo, ShPillTone.info),
      'DISPUTED' => (l.payLStatusDisputed, Icons.gavel_outlined, ShPillTone.danger),
      _ => (l.payLStatusInitiated, Icons.radio_button_unchecked, ShPillTone.info),
    };

class PayPill extends StatelessWidget {
  const PayPill(this.status, {super.key});
  final String status;

  @override
  Widget build(BuildContext context) {
    final (String label, IconData icon, ShPillTone tone) = payStatus(AppLocalizations.of(context), status);
    return ShStatusPill(key: Key('pay-status-$status'), label: label, icon: icon, tone: tone);
  }
}

String channelName(AppLocalizations l, String? c) => switch (c) {
      'wallet' => l.payLChannelWallet,
      'fawry' => l.payLChannelFawry,
      _ => l.payLChannelCard,
    };

String methodName(AppLocalizations l, Json p) => switch (p['method']) {
      'INSTAPAY' => l.payLMethodInstapay,
      'CASH' => l.payLMethodCash,
      _ => p['channel'] == null ? l.payLMethodFallbackGateway : channelName(l, '${p['channel']}'),
    };

typedef Choice = ({String method, String? channel});

/// The ways to pay. One that cannot be used now stays visible and says why.
class MethodPicker extends StatelessWidget {
  const MethodPicker({super.key, required this.methods, required this.value, required this.onChanged, this.cashBlocked = false, this.except});

  final List<Json> methods;
  final Choice? value;
  final ValueChanged<Choice> onChanged;
  final bool cashBlocked;
  final Choice? except;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    String? why(Object? note) => switch (note) {
          'instapay_outage' => l.payMInstapayOutage,
          'payee_has_no_ipa' => l.payMPayeeHasNoIpa,
          'gateway_off' => l.payMGatewayOff,
          'test_mode' => l.payMTestMode,
          _ => null,
        };
    final List<(Choice, IconData, String, String, bool)> rows = <(Choice, IconData, String, String, bool)>[
      for (final Json m in methods)
        if (m['method'] == 'FALLBACK_GATEWAY')
          for (final Object? c in (m['channels'] as List<Object?>?)?.isNotEmpty ?? false ? m['channels']! as List<Object?> : <Object?>['card'])
            (
              (method: 'FALLBACK_GATEWAY', channel: '$c'),
              c == 'wallet' ? Icons.smartphone : c == 'fawry' ? Icons.storefront_outlined : Icons.credit_card,
              channelName(l, '$c'), why(m['note']) ?? l.payMGateway, m['available'] == true,
            )
        else
          (
            (method: '${m['method']}', channel: null),
            m['method'] == 'CASH' ? Icons.payments_outlined : Icons.account_balance_outlined,
            m['method'] == 'CASH' ? l.payLMethodCash : l.payLMethodInstapay,
            m['method'] == 'CASH' ? (cashBlocked ? l.payMCod : l.payMCash) : why(m['note']) ?? l.payMInstapay,
            m['available'] == true && !(m['method'] == 'CASH' && cashBlocked),
          ),
    ];
    return Column(
      key: const Key('pay-methods'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Text(l.payMTitle, style: Theme.of(context).textTheme.titleSmall),
        const SizedBox(height: 8),
        for (final (Choice choice, IconData icon, String name, String info, bool ok) in rows)
          if (choice != except)
            Card(
              margin: const EdgeInsets.only(bottom: 8),
              clipBehavior: Clip.antiAlias,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
                side: BorderSide(color: choice == value ? Theme.of(context).colorScheme.primary : Theme.of(context).dividerColor, width: choice == value ? 2 : 1),
              ),
              child: ListTile(
                key: Key('method-${choice.channel ?? choice.method}'),
                enabled: ok,
                selected: choice == value,
                leading: Icon(icon),
                title: Text(name, style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text(info),
                trailing: Icon(choice == value ? Icons.radio_button_checked : Icons.radio_button_off),
                onTap: () => onChanged(choice),
              ),
            ),
      ],
    );
  }
}
