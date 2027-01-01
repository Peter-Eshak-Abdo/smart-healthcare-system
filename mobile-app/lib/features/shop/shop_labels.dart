import 'package:material_ui/material_ui.dart';

import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';

String orderWord(AppLocalizations l, String s) => switch (s) {
      'placed' => l.ordSPlaced,
      'pharmacist_verified' => l.ordSPharmacistVerified,
      'preparing' => l.ordSPreparing,
      'ready_for_pickup' => l.ordSReadyForPickup,
      'out_for_delivery' => l.ordSOutForDelivery,
      'delivery_failed' => l.ordSDeliveryFailed,
      'delivered' => l.ordSDelivered,
      'cod_refused' => l.ordSCodRefused,
      'cancelled' => l.ordSCancelled,
      'edited' => l.ordSEventsEdited,
      'substitute_offered' => l.ordSEventsSubstituteOffered,
      'substitute_approved' => l.ordSEventsSubstituteApproved,
      'substitute_refused' => l.ordSEventsSubstituteRefused,
      'partial' => l.ordSEventsPartial,
      _ => s.replaceAll('_', ' '),
    };

class OrderPill extends StatelessWidget {
  const OrderPill(this.status, {super.key});
  final String status;

  @override
  Widget build(BuildContext context) {
    final (IconData icon, ShPillTone tone) = switch (status) {
      'placed' => (Icons.shopping_bag_outlined, ShPillTone.warning),
      'pharmacist_verified' => (Icons.verified_outlined, ShPillTone.info),
      'preparing' => (Icons.inventory_2_outlined, ShPillTone.info),
      'ready_for_pickup' => (Icons.storefront_outlined, ShPillTone.success),
      'out_for_delivery' => (Icons.delivery_dining_outlined, ShPillTone.info),
      'delivered' => (Icons.check_circle_outline, ShPillTone.success),
      'cancelled' => (Icons.cancel_outlined, ShPillTone.info),
      _ => (Icons.error_outline, ShPillTone.danger),
    };
    return ShStatusPill(key: Key('order-status-$status'), label: orderWord(AppLocalizations.of(context), status), icon: icon, tone: tone);
  }
}

String blockedWord(AppLocalizations l, String b) => switch (b) {
      'out_of_stock' => l.lineBlockedOutOfStock,
      'rx_required' => l.lineBlockedRxRequired,
      'rx_expired' => l.lineBlockedRxExpired,
      'rx_cancelled' => l.lineBlockedRxCancelled,
      'rx_dispensed' => l.lineBlockedRxDispensed,
      'rx_in_other_order' => l.lineBlockedRxInOtherOrder,
      'controlled_over_limit' => l.lineBlockedControlledOverLimit,
      _ => l.lineBlockedNotSoldHere,
    };

String cartProblem(AppLocalizations l, String p) => switch (p) {
      'area_not_covered' => l.shopProblemAreaNotCovered,
      'pharmacy_closed' => l.shopProblemPharmacyClosed,
      'blocked_lines' => l.shopProblemBlockedLines,
      _ => l.shopProblemNotAccepting,
    };
