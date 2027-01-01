import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/network/uuid.dart';
import '../../core/offline/snapshots.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/sh_colors.dart';
import '../../core/widgets/holo_skeleton.dart';
import '../../core/widgets/page_tools.dart';
import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';
import '../care/care_data.dart';
import '../care/care_widgets.dart';
import '../patient/presentation/patient_widgets.dart' show PatientSection;
import '../payments/payment_labels.dart';
import '../profile/address_form.dart';
import 'shop_labels.dart';

/// What is in the cart: a medicine, how many packs, and the prescription line it belongs to.
typedef CartLine = ({String drug, int packs, String? rx});

List<CartLine> withPacks(List<CartLine> cart, String drug, String? rx, int packs) {
  final List<CartLine> out = <CartLine>[
    for (final CartLine c in cart)
      if (c.drug != drug || c.rx != rx) c else if (packs > 0) (drug: drug, packs: packs.clamp(1, 50), rx: rx),
  ];
  return out.length < cart.length || cart.any((CartLine c) => c.drug == drug && c.rx == rx) || packs < 1
      ? out
      : <CartLine>[...out, (drug: drug, packs: packs.clamp(1, 50), rx: rx)];
}

/// From the prescriptions to a placed order, on one page. Prices, fees and limits always come from the server; the
/// cart itself stays on the phone, encrypted, so that a lost connection costs nothing.
class CheckoutScreen extends ConsumerStatefulWidget {
  const CheckoutScreen({super.key, required this.pharmacyId});
  final String pharmacyId;

  @override
  ConsumerState<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends ConsumerState<CheckoutScreen> with Sends {
  final TextEditingController _phone = TextEditingController();
  final TextEditingController _backup = TextEditingController();
  final TextEditingController _note = TextEditingController();
  final TextEditingController _find = TextEditingController();
  List<CartLine>? _cart;
  List<Json> _prescribed = const <Json>[];
  List<Json> _found = const <Json>[];
  bool _searched = false;
  Json? _quote;
  Object? _quoteError;
  Object? _loadError;
  bool _asking = false;
  bool _delivery = true;
  bool _editAddress = false;
  Json? _address;
  Choice? _choice;
  Timer? _wait;
  Timer? _searchWait;
  int _ticket = 0;

  ApiClient get _api => ref.read(apiClientProvider);
  SnapshotStore get _store => ref.read(snapshotStoreProvider);
  String get _slot => 'cart ${widget.pharmacyId}';

  @override
  void initState() {
    super.initState();
    _begin();
  }

  @override
  void dispose() {
    _wait?.cancel();
    _searchWait?.cancel();
    for (final TextEditingController c in <TextEditingController>[_phone, _backup, _note, _find]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _begin() async {
    setState(() => _loadError = null);
    final Json? kept = await _store.kept(_slot);
    final List<CartLine>? saved = kept == null
        ? null
        : <CartLine>[for (final Json i in jsonList(kept['items'])) (drug: '${i['drug_id']}', packs: i['quantity']! as int, rx: i['prescription_item_id'] as String?)];
    try {
      final Json prefill = await _api.getJson('/v1/orders/prefill', query: <String, Object?>{'pharmacy_id': widget.pharmacyId});
      _prescribed = jsonList(prefill['items']);
      try {
        final Json p = await _api.getJson('/v1/me/profile');
        _address = p['address'] == null ? null : jsonMap(p['address']);
        _phone.text = localPhone(p['phone']);
        _backup.text = localPhone(p['phone_secondary']);
      } catch (_) {
        // The address can be written here as well.
      }
      _editAddress = _address == null;
      if (mounted) _put(saved ?? _fromRx(), now: true);
    } catch (e) {
      if (!mounted) return;
      if (saved != null) {
        _put(saved, now: true);
      } else {
        setState(() => _loadError = e);
      }
    }
  }

  List<CartLine> _fromRx() => <CartLine>[
        for (final Json i in _prescribed) (drug: '${i['drug_id']}', packs: (i['packs']! as num).toInt().clamp(1, 50), rx: '${i['prescription_item_id']}'),
      ];

  List<Json> _items(List<CartLine> cart) =>
      <Json>[for (final CartLine c in cart) <String, Object?>{'drug_id': c.drug, 'quantity': c.packs, 'prescription_item_id': c.rx}];

  void _put(List<CartLine> cart, {bool now = false}) {
    setState(() => _cart = cart);
    unawaited(_store.keep(_slot, <String, Object?>{'items': _items(cart)}));
    _ask(now: now);
  }

  Json _order() => <String, Object?>{
        'pharmacy_id': widget.pharmacyId,
        'fulfilment': _delivery ? 'delivery' : 'pickup',
        'district': _delivery && '${_address?['district'] ?? ''}'.isNotEmpty ? _address!['district'] : null,
        'items': _items(_cart ?? const <CartLine>[]),
      };

  /// Prices for what is on the screen; quick changes are asked about once.
  void _ask({bool now = false}) {
    _wait?.cancel();
    final int ticket = ++_ticket;
    if (_cart?.isEmpty ?? true) {
      setState(() {
        _quote = null;
        _asking = false;
      });
      return;
    }
    setState(() => _asking = true);
    _wait = Timer(Duration(milliseconds: now ? 0 : 300), () async {
      try {
        final Json q = await _api.postJson('/v1/orders/quote', body: _order(), idempotencyKey: uuidV4());
        if (mounted && ticket == _ticket) {
          setState(() {
            _quote = q;
            _quoteError = null;
            _asking = false;
          });
        }
      } catch (e) {
        if (mounted && ticket == _ticket) {
          setState(() {
            _quoteError = e;
            _asking = false;
          });
        }
      }
    });
  }

  void _search(String text) {
    _searchWait?.cancel();
    _searchWait = Timer(const Duration(milliseconds: 350), () async {
      if (text.trim().length < 2) {
        setState(() {
          _found = const <Json>[];
          _searched = false;
        });
        return;
      }
      try {
        final Json d = await _api.getJson('/v1/pharmacies/${widget.pharmacyId}/catalog', query: <String, Object?>{'query': text.trim(), 'limit': 12});
        if (mounted) {
          setState(() {
            _found = jsonList(d['data']);
            _searched = true;
          });
        }
      } catch (e) {
        if (mounted) setState(() => problem = e);
      }
    });
  }

  bool get _ready =>
      _quote?['can_order'] == true && !_asking && _choice != null &&
      (!_delivery || (isCompleteAddress(_address) && egyptMobile(_phone.text) != null && (_backup.text.trim().isEmpty || egyptMobile(_backup.text) != null)));

  Future<void> _place() async {
    final Json? done = await send('/v1/orders', body: <String, Object?>{
      ..._order(), 'method': _choice!.method, 'channel': ?_choice!.channel, 'expected_total_egp': _quote!['total_egp'],
      'delivery': _delivery
          ? <String, Object?>{
              'address': _address, 'phone': egyptMobile(_phone.text), 'note': _note.text.trim(),
              'backup_phone': _backup.text.trim().isEmpty ? null : egyptMobile(_backup.text),
            }
          : null,
    });
    if (!mounted) return;
    if (done == null) return _ask(now: true); // the price or the stock may have changed
    await _store.keep(_slot, null);
    final Json pay = jsonMap(done['payment']);
    if (mounted) {
      context.go(pay['method'] == 'CASH' || pay['status'] == 'CONFIRMED' ? '/p/orders/${jsonMap(done['order'])['id']}' : '/p/payments/${pay['id']}');
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final String lang = langOf(context);
    final List<CartLine>? cart = _cart;
    final Json? q = _quote;
    final String? off = switch (problem) {
      final ApiException e when e.code == 'PAY_METHOD_UNAVAILABLE' => e.message,
      _ => null,
    };
    Json method(String name, List<String> channels) {
      final bool gone = name == 'FALLBACK_GATEWAY' ? off == 'gateway_off' : name == 'INSTAPAY' && (off == 'instapay_outage' || off == 'payee_has_no_ipa');
      return <String, Object?>{'method': name, 'channels': channels, 'available': !gone, 'note': gone ? off : null};
    }

    final String? trouble = q?['problem'] as String?;
    return CarePage(
      title: q == null ? l.shopCart : '${jsonMap(q['pharmacy'])['name']}',
      guide: const PageTools(guide: 'cart'),
      children: <Widget>[
        if (_loadError != null) ShProblemNote(_loadError!, onRetry: _begin),
        if (cart == null && _loadError == null) const HoloLoader(shape: HoloShape.rx),
        if (cart != null) ...<Widget>[
          PatientSection(
            key: const Key('cart'),
            icon: Icons.shopping_cart_outlined,
            title: l.shopCart,
            children: <Widget>[
              if (cart.isNotEmpty && _prescribed.isNotEmpty) Text(l.shopFromRx),
              if (cart.isEmpty)
                ShEmptyState(
                  compact: true,
                  icon: Icons.shopping_cart_outlined,
                  title: l.shopEmpty,
                  subtitle: l.shopEmptyHint,
                  action: _prescribed.isEmpty ? null : FilledButton(onPressed: () => _put(_fromRx()), child: Text(l.shopRefill)),
                ),
              if (_quoteError != null && cart.isNotEmpty) ShProblemNote(_quoteError!, onRetry: () => _ask(now: true)),
              if (cart.isNotEmpty && q == null && _quoteError == null) const HoloLoader(shape: HoloShape.rx, rows: 2),
              if (q != null)
                for (final Json line in jsonList(q['lines']))
                  if (cart.where((CartLine c) => c.drug == line['drug_id'] && c.rx == line['prescription_item_id']).firstOrNull case final CartLine mine)
                    _Line(line: line, packs: mine.packs, onPacks: (int n) => _put(withPacks(cart, mine.drug, mine.rx, n))),
              const SizedBox(height: 12),
              TextField(
                key: const Key('otc-search'),
                controller: _find,
                onChanged: _search,
                decoration: InputDecoration(labelText: l.shopAdd, hintText: l.shopSearch, prefixIcon: const Icon(Icons.search)),
              ),
              if (_searched && _found.isEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(l.shopNone)),
              for (final Json d in _found)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(_drugName(d, lang)),
                  subtitle: Text(money(d['price_egp'], lang)),
                  trailing: OutlinedButton.icon(
                    key: Key('add-${d['drug_id']}'),
                    onPressed: () {
                      final int had = cart.where((CartLine c) => c.drug == d['drug_id'] && c.rx == null).firstOrNull?.packs ?? 0;
                      _put(withPacks(cart, '${d['drug_id']}', null, had + 1));
                    },
                    icon: const Icon(Icons.add),
                    label: Text(l.shopAddOne),
                  ),
                ),
            ],
          ),
          PatientSection(
            icon: Icons.delivery_dining_outlined,
            title: l.shopHow,
            children: <Widget>[
              Wrap(
                key: const Key('fulfilment'),
                spacing: 8,
                runSpacing: 8,
                children: <Widget>[
                  for (final (bool v, String label, IconData icon) in <(bool, String, IconData)>[(true, l.shopDelivery, Icons.delivery_dining_outlined), (false, l.shopPickup, Icons.storefront_outlined)])
                    ChoiceChip(
                      showCheckmark: false,
                      key: Key(v ? 'by-delivery' : 'by-pickup'),
                      avatar: Icon(icon),
                      label: Text(label),
                      selected: _delivery == v,
                      onSelected: (_) {
                        setState(() => _delivery = v);
                        _ask();
                      },
                    ),
                ],
              ),
              if (_delivery) ...<Widget>[
                const SizedBox(height: 12),
                if (!_editAddress && _address != null) ...<Widget>[
                  Text(l.shopAddress, style: TextStyle(color: context.shColors.mutedForeground, fontSize: 13)),
                  Text(addressLine(_address, ref.watch(countryProvider).value ?? const <Governorate>[], lang), key: const Key('delivery-address'), style: const TextStyle(fontWeight: FontWeight.w700)),
                  Align(alignment: AlignmentDirectional.centerStart, child: TextButton(key: const Key('change-address'), onPressed: () => setState(() => _editAddress = true), child: Text(l.shopChange))),
                ] else
                  AddressForm(
                    value: _address ?? emptyAddress,
                    locateAtStart: _address == null,
                    onChanged: (Json a) {
                      final bool moved = a['district'] != _address?['district'];
                      setState(() => _address = a);
                      if (moved) _ask();
                    },
                  ),
                const SizedBox(height: 12),
                for (final (String id, TextEditingController c, String label) in <(String, TextEditingController, String)>[('delivery-phone', _phone, l.shopPhone), ('delivery-backup', _backup, l.shopBackup)])
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: TextField(
                      key: Key(id),
                      controller: c,
                      keyboardType: TextInputType.phone,
                      textDirection: TextDirection.ltr,
                      onChanged: (_) => setState(() {}),
                      decoration: InputDecoration(labelText: label, errorText: c.text.trim().isEmpty || egyptMobile(c.text) != null ? null : l.profPhoneHint),
                    ),
                  ),
                TextField(controller: _note, maxLength: 200, decoration: InputDecoration(labelText: l.shopNote)),
              ],
            ],
          ),
          PatientSection(
            key: const Key('totals'),
            icon: Icons.receipt_long_outlined,
            title: l.shopTotal,
            children: <Widget>[
              AmountRow(label: l.shopSubtotal, value: money(q?['subtotal_egp'] ?? 0, lang)),
              if (_delivery) AmountRow(label: l.shopFee, value: _order()['district'] == null ? '—' : money(q?['delivery_fee_egp'] ?? 0, lang)),
              AmountRow(valueKey: const Key('order-total'), label: l.shopTotal, value: money(q?['total_egp'] ?? 0, lang), strong: true),
              if (q?['eta_minutes'] != null) Text('${_delivery ? l.shopEta : l.shopReady} ${q!['eta_minutes']} ${l.shopMin}'),
              if (trouble != null && !(trouble == 'area_not_covered' && _order()['district'] == null))
                Padding(padding: const EdgeInsets.only(top: 10), child: NoteBox(cartProblem(l, trouble), key: const Key('order-problem'))),
              const SizedBox(height: 12),
              MethodPicker(
                methods: <Json>[method('INSTAPAY', const <String>[]), method('CASH', const <String>[]), method('FALLBACK_GATEWAY', const <String>['card', 'wallet', 'fawry'])],
                value: _choice,
                cashBlocked: q?['cod_allowed'] == false,
                onChanged: (Choice c) => setState(() => _choice = c),
              ),
              if (problem != null) ShProblemNote(problem!),
              const SizedBox(height: 8),
              FilledButton(
                key: const Key('place-order'),
                onPressed: _ready && !busy ? _place : null,
                child: Text(q == null ? l.shopGo : '${l.shopGo} · ${money(q['total_egp'], lang)}'),
              ),
              if (_choice == null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(l.shopPick, textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall)),
            ],
          ),
        ],
      ],
    );
  }
}

String _drugName(Json d, String lang) => '${lang == 'en' || '${d['name_ar']}'.isEmpty ? d['name'] : d['name_ar']} ${d['strength'] ?? ''}'.trim();

class _Line extends StatelessWidget {
  const _Line({required this.line, required this.packs, required this.onPacks});
  final Json line;
  final int packs;
  final ValueChanged<int> onPacks;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final String lang = langOf(context);
    final String name = _drugName(line, lang);
    final String? blocked = line['blocked'] as String?;
    return Container(
      key: Key('line-${line['drug_id']}'),
      margin: const EdgeInsets.only(top: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(border: Border.all(color: blocked == null ? c.border : c.danger), borderRadius: BorderRadius.circular(16)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(name, style: const TextStyle(fontWeight: FontWeight.w700)),
          Text('${money(line['unit_price_egp'], lang)} ${l.lineEach}', style: TextStyle(color: c.mutedForeground, fontSize: 13)),
          if (line['prescribed_packs'] != null) Text('${l.linePrescribed}: ${line['prescribed_packs']} ${l.linePack}', style: TextStyle(color: c.mutedForeground, fontSize: 13)),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: <Widget>[
              if (line['requires_prescription'] == true) ShStatusPill(label: l.lineRx, icon: Icons.description_outlined),
              if (line['is_controlled'] == true) ShStatusPill(label: l.lineControlled, icon: Icons.gpp_maybe_outlined, tone: ShPillTone.danger),
              if (line['needs_approval'] == true) Tooltip(message: l.lineApprovalWhy, child: ShStatusPill(key: const Key('needs-approval'), label: l.lineApproval, icon: Icons.fact_check_outlined, tone: ShPillTone.warning)),
            ],
          ),
          if (blocked != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(blockedWord(l, blocked), style: TextStyle(color: c.danger, fontWeight: FontWeight.w700))),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: <Widget>[
              Amount(value: packs, min: 1, name: name, onChanged: onPacks),
              Text(money((line['unit_price_egp']! as num) * packs, lang), style: const TextStyle(fontWeight: FontWeight.w800)),
              TextButton.icon(onPressed: () => onPacks(0), icon: Icon(Icons.delete_outline, color: c.danger), label: Text(l.lineRemove, style: TextStyle(color: c.danger))),
            ],
          ),
        ],
      ),
    );
  }
}
