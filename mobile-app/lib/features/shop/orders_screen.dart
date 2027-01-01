import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/theme/sh_colors.dart';
import '../../core/widgets/holo_skeleton.dart';
import '../../core/widgets/page_tools.dart';
import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';
import '../care/care_data.dart';
import '../care/care_widgets.dart';
import '../patient/presentation/patient_widgets.dart' show PatientSection, cairoFormat;
import '../payments/payment_labels.dart';
import 'shop_labels.dart';

class OrdersScreen extends StatelessWidget {
  const OrdersScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final String lang = langOf(context);
    return CarePage(
      title: l.ordsTitle,
      guide: const PageTools(guide: 'orders'),
      children: <Widget>[
        FilledButton.icon(key: const Key('go-shop'), onPressed: () => context.push('/p/pharmacies'), icon: const Icon(Icons.add_shopping_cart), label: Text(l.ordsOrder)),
        const SizedBox(height: 14),
        Live(
          path: '/v1/orders',
          every: const Duration(seconds: 30),
          shape: HoloShape.list,
          builder: (BuildContext context, Json d, _) {
            final List<Json> all = jsonList(d['data']);
            if (all.isEmpty) return ShEmptyState(icon: Icons.shopping_bag_outlined, title: l.ordsEmpty, subtitle: l.ordsHint);
            return Column(
              children: <Widget>[
                for (final Json o in all)
                  GoTile(
                    key: Key('order-${o['id']}'),
                    icon: Icons.medication_outlined,
                    title: '${jsonMap(o['pharmacy'])['name']} · ${money(o['total_egp'], lang)}',
                    subtitle: '${o['number']} · ${cairoFormat(context, o['created_at'], 'd MMMM، h:mm a')}',
                    trailing: OrderPill('${o['status']}'),
                    onTap: () => context.push('/p/orders/${o['id']}'),
                  ),
              ],
            );
          },
        ),
      ],
    );
  }
}

/// One order: where it is, what is in it, what it costs.
class OrderScreen extends StatelessWidget {
  const OrderScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) => CarePage(
        title: AppLocalizations.of(context).ordTrack,
        guide: const PageTools(guide: 'order'),
        children: <Widget>[
          Live(
            path: '/v1/orders/$id',
            every: const Duration(seconds: 20),
            shape: HoloShape.timeline,
            builder: (BuildContext context, Json o, LiveState page) => _Order(o: o, page: page),
          ),
        ],
      );
}

class _Order extends ConsumerStatefulWidget {
  const _Order({required this.o, required this.page});
  final Json o;
  final LiveState page;

  @override
  ConsumerState<_Order> createState() => _OrderState();
}

class _OrderState extends ConsumerState<_Order> with Sends {
  Map<String, int>? _packs;

  Json get o => widget.o;

  Future<void> _do(String path, {String method = 'POST', Json body = const <String, Object?>{}}) async {
    final Json? now = await send('/v1/orders/${o['id']}$path', method: method, body: body);
    if (!mounted) return;
    if (now == null) return widget.page.reload(); // somebody else may have moved the order on
    widget.page.show(now);
    setState(() => _packs = null);
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final String lang = langOf(context);
    final String status = '${o['status']}';
    final List<Json> items = jsonList(o['items']);
    final Json pharmacy = jsonMap(o['pharmacy']);
    final Json? courier = o['courier'] == null ? null : jsonMap(o['courier']);
    final Json? delivery = o['delivery'] == null ? null : jsonMap(o['delivery']);
    final Json? pay = o['payment'] == null ? null : jsonMap(o['payment']);
    final Map<String, int>? packs = _packs;
    int packsOf(Json i) => packs?['${i['key']}'] ?? (i['quantity']! as num).toInt();
    final List<Json> left = items.where((Json i) => packsOf(i) > 0).toList();
    Widget call(Object? phone, String who) => OutlinedButton.icon(
          onPressed: () => launchUrl(Uri(scheme: 'tel', path: '$phone')),
          icon: const Icon(Icons.call_outlined),
          label: Text('${l.ordCall} $who'),
        );

    return Column(
      key: Key('order-$status'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        if (problem != null) ShProblemNote(problem!),
        PatientSection(
          icon: Icons.delivery_dining_outlined,
          title: '${l.ordOrder} ${o['number']} · ${pharmacy['name']}',
          action: OrderPill(status),
          children: <Widget>[
            _Timeline(o: o),
            const Divider(height: 24),
            if (o['eta'] != null && !<String>['delivered', 'cancelled', 'cod_refused'].contains(status)) AmountRow(label: l.ordEta, value: cairoFormat(context, o['eta'], 'd MMMM، h:mm a')),
            if (status == 'delivery_failed' && o['next_attempt_at'] != null) AmountRow(label: l.ordRetry, value: cairoFormat(context, o['next_attempt_at'], 'd MMMM، h:mm a')),
            if (courier != null) AmountRow(label: l.ordCourier, value: '${courier['name']}'),
            AmountRow(
              label: l.ordAddress,
              value: delivery == null ? l.ordPickup : addressLine(jsonMap(delivery['address']), ref.watch(countryProvider).value ?? const <Governorate>[], lang),
            ),
            const SizedBox(height: 8),
            if (courier?['phone'] != null) call(courier!['phone'], '${courier['name']}'),
            if (pharmacy['phone'] != null) call(pharmacy['phone'], '${pharmacy['name']}'),
          ],
        ),
        PatientSection(
          key: const Key('order-items'),
          icon: Icons.medication_outlined,
          title: l.ordItems,
          action: status == 'placed' && packs == null
              ? TextButton.icon(key: const Key('edit-order'), onPressed: () => setState(() => _packs = <String, int>{}), icon: const Icon(Icons.edit_outlined), label: Text(l.ordEdit))
              : null,
          children: <Widget>[
            if (packs != null) Text(l.ordEditNote),
            if (o['partial_dispensed'] == true) NoteBox(l.ordPartial, key: const Key('partial')),
            for (final Json i in items) ...<Widget>[
              const SizedBox(height: 8),
              Text('${lang == 'en' || '${i['name_ar']}'.isEmpty ? i['name'] : i['name_ar']} ${i['strength']}', style: const TextStyle(fontWeight: FontWeight.w700)),
              if (packs != null)
                Amount(value: packsOf(i), name: '${i['name']}', onChanged: (int n) => setState(() => _packs = <String, int>{...packs, '${i['key']}': n}))
              else
                AmountRow(
                  label: '× ${i['quantity']}${i['packed'] != null && i['packed'] != i['quantity'] ? ' · ${l.ordPacked} ${i['packed']}' : ''}',
                  value: money((i['unit_price_egp']! as num) * packsOf(i), lang),
                ),
              if (i['needs_approval'] == true && status == 'placed') Align(alignment: AlignmentDirectional.centerStart, child: ShStatusPill(label: l.ordApproval, icon: Icons.fact_check_outlined, tone: ShPillTone.warning)),
              if (i['substitute'] != null && jsonMap(i['substitute'])['approved'] == null)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Column(
                    key: const Key('substitute-offer'),
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      NoteBox('${l.ordSub} ${jsonMap(i['substitute'])['name']} · ${money(jsonMap(i['substitute'])['unit_price_egp'], lang)}', tone: ShPillTone.info, icon: Icons.swap_horiz),
                      FilledButton(key: const Key('substitute-yes'), onPressed: busy ? null : () => _do('/substitute', body: <String, Object?>{'key': i['key'], 'approve': true}), child: Text(l.ordYes)),
                      OutlinedButton(key: const Key('substitute-no'), onPressed: busy ? null : () => _do('/substitute', body: <String, Object?>{'key': i['key'], 'approve': false}), child: Text(l.ordNo)),
                    ],
                  ),
                ),
            ],
            const Divider(height: 24),
            if (packs != null)
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: <Widget>[
                  FilledButton(
                    key: const Key('save-order'),
                    onPressed: busy || left.isEmpty
                        ? null
                        : () => _do('', method: 'PUT', body: <String, Object?>{
                              'version': o['version'],
                              'items': <Json>[for (final Json i in left) <String, Object?>{'drug_id': i['drug_id'], 'quantity': packsOf(i), 'prescription_item_id': i['prescription_item_id']}],
                            }),
                    child: Text(l.ordSave),
                  ),
                  OutlinedButton(onPressed: () => setState(() => _packs = null), child: Text(l.ordBack)),
                ],
              )
            else ...<Widget>[
              AmountRow(label: l.ordSubtotal, value: money(o['subtotal_egp'], lang)),
              if ((o['delivery_fee_egp']! as num) > 0) AmountRow(label: l.ordFee, value: money(o['delivery_fee_egp'], lang)),
              AmountRow(label: l.ordTotal, value: money(o['total_egp'], lang), strong: true),
            ],
          ],
        ),
        if (pay != null)
          GoTile(key: const Key('order-payment'), icon: Icons.payments_outlined, title: l.ordPay, trailing: PayPill('${pay['status']}'), onTap: () => context.push('/p/payments/${pay['id']}')),
        if (status == 'placed' || status == 'pharmacist_verified')
          TextButton(
            key: const Key('cancel-order'),
            onPressed: busy
                ? null
                : () async {
                    if (await askFirst(context, title: l.ordCancel, body: l.ordCancelQ)) await _do('/cancel');
                  },
            child: Text(l.ordCancel, style: TextStyle(color: c.danger)),
          ),
      ],
    );
  }
}

/// The steps of an order with a tick and a time; what went wrong is shown in its place.
class _Timeline extends StatelessWidget {
  const _Timeline({required this.o});
  final Json o;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final List<Json> done = jsonList(o['timeline']);
    final String status = '${o['status']}';
    final List<String> plan = <String>['placed', 'pharmacist_verified', 'preparing', if (o['fulfilment'] == 'pickup') 'ready_for_pickup' else 'out_for_delivery', 'delivered'];
    final bool stopped = <String>['cancelled', 'cod_refused'].contains(status);
    final Set<String> reached = <String>{for (final Json e in done) '${e['status']}'};
    final List<String> ahead = stopped ? const <String>[] : plan.where((String s) => !reached.contains(s)).toList();
    Widget step(String s, {Json? event}) {
      final bool bad = <String>['cancelled', 'cod_refused', 'delivery_failed'].contains(s);
      final Color tone = event == null ? c.mutedForeground : bad ? c.danger : c.success;
      return Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Icon(event == null ? Icons.radio_button_unchecked : bad ? Icons.cancel : Icons.check_circle, color: tone, size: 24),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(orderWord(l, s), style: TextStyle(fontWeight: FontWeight.w700, color: event == null ? c.mutedForeground : null)),
                  if (event != null) Text(<String>[cairoFormat(context, event['at'], 'd MMMM، h:mm a'), if (event['note'] != null) '${event['note']}'].join(' · '), style: TextStyle(color: c.mutedForeground, fontSize: 13)),
                ],
              ),
            ),
          ],
        ),
      );
    }

    return Column(
      key: const Key('order-timeline'),
      children: <Widget>[for (final Json e in done) step('${e['status']}', event: e), for (final String s in ahead) step(s)],
    );
  }
}
