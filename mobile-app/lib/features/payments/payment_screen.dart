import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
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
import 'payment_labels.dart';

/// A picture as the API takes it, made small by the picker; null when it is too big or not a picture.
String? imageDataUrl(Uint8List bytes, {required int maxChars}) {
  final String? type = switch (bytes) {
    [0xFF, 0xD8, ...] => 'jpeg',
    [0x89, 0x50, 0x4E, 0x47, ...] => 'png',
    [0x52, 0x49, 0x46, 0x46, _, _, _, _, 0x57, 0x45, 0x42, 0x50, ...] => 'webp',
    _ => null,
  };
  if (type == null) return null;
  final String url = 'data:image/$type;base64,${base64Encode(bytes)}';
  return url.length > maxChars ? null : url;
}

/// One payment, from the first step to the receipt. Every amount on it comes from the server.
class PaymentScreen extends StatelessWidget {
  const PaymentScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) => CarePage(
        title: AppLocalizations.of(context).paysTitle,
        guide: const PageTools(guide: 'payment'),
        children: <Widget>[
          Live(
            path: '/v1/payments/$id',
            every: const Duration(seconds: 20),
            shape: HoloShape.form,
            builder: (BuildContext context, Json p, LiveState page) => _Payment(p: p, page: page),
          ),
        ],
      );
}

class _Payment extends ConsumerStatefulWidget {
  const _Payment({required this.p, required this.page});
  final Json p;
  final LiveState page;

  @override
  ConsumerState<_Payment> createState() => _PaymentState();
}

class _PaymentState extends ConsumerState<_Payment> with Sends {
  bool _switching = false;
  bool _disputing = false;
  Choice? _choice;

  Json get p => widget.p;
  String get status => '${p['status']}';

  Future<void> _do(String action, [Json body = const <String, Object?>{}]) async {
    final Json? now = await send('/v1/payments/${p['id']}/$action', body: body);
    if (!mounted) return;
    if (now != null) {
      widget.page.show(now);
      setState(() {
        _switching = false;
        _disputing = false;
        _choice = null;
      });
    } else {
      await widget.page.reload();
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final String lang = langOf(context);
    final List<Json> transfers = jsonList(p['transfers']);
    final List<Json> refunds = jsonList(p['refunds']);
    final Json? payTo = p['pay_to'] == null ? null : jsonMap(p['pay_to']);
    final Json? gateway = p['gateway'] == null ? null : jsonMap(p['gateway']);
    final Json? dispute = p['dispute'] == null ? null : jsonMap(p['dispute']);
    final num remaining = p['remaining_egp']! as num;
    final num paid = p['paid_egp']! as num;
    final bool pending = transfers.any((Json t) => t['status'] == 'pending');
    final bool canProve = payTo != null && <String>['AWAITING_PROOF', 'PARTIALLY_PAID', 'EXPIRED', 'FAILED'].contains(status);
    final bool canSwitch = remaining > 0 && !pending && gateway?['unresolved'] != true &&
        !<String>['CANCELLED', 'REFUNDED', 'REFUND_PENDING', 'DISPUTED'].contains(status);
    final DateTime? until = DateTime.tryParse('${p['dispute_until']}');
    final bool canDispute = dispute?['status'] != 'open' && (until == null || until.isAfter(DateTime.now())) &&
        (paid > 0 || transfers.any((Json t) => t['status'] == 'rejected' || t['status'] == 'pending'));
    final Json? refused = transfers.where((Json t) => t['status'] == 'rejected').lastOrNull;

    return Column(
      key: Key('payment-$status'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        PatientSection(
          icon: Icons.receipt_long_outlined,
          title: '${l.payTo} ${jsonMap(p['payee'])['name']}',
          action: PayPill(status),
          children: <Widget>[
            Text('${l.payReference} ${p['reference']} · ${methodName(l, p)}', key: const Key('pay-reference')),
            if (p['is_test'] == true) Padding(padding: const EdgeInsets.only(top: 8), child: Align(alignment: AlignmentDirectional.centerStart, child: ShStatusPill(label: l.payLTest, icon: Icons.science_outlined, tone: ShPillTone.warning))),
            const Divider(height: 24),
            for (final Json b in jsonList(p['breakdown'])) AmountRow(label: '${jsonMap(b['label'])[lang]}', value: money(b['amount_egp'], lang)),
            AmountRow(label: l.payDue, value: money(p['due_egp'], lang), strong: true),
            if (paid > 0) AmountRow(label: l.payPaid, value: money(paid, lang)),
            if ((p['refunded_egp']! as num) > 0) AmountRow(label: l.payBack, value: money(p['refunded_egp'], lang)),
            if (remaining > 0 && paid > 0) AmountRow(valueKey: const Key('remaining'), label: l.payLeft, value: money(remaining, lang), strong: true),
            if (DateTime.tryParse('${p['expires_at']}') case final DateTime at) Countdown(key: ValueKey<DateTime>(at), until: at, onOver: widget.page.reload),
            if (p['receipt_no'] != null)
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: FilledButton.icon(
                  key: const Key('open-receipt'),
                  onPressed: () => context.push('/p/receipt/${p['id']}'),
                  icon: const Icon(Icons.qr_code_2),
                  label: Text(l.payReceipt),
                ),
              ),
          ],
        ),
        if (problem != null) ShProblemNote(problem!),
        if (refunds.any((Json r) => r['status'] == 'needs_destination')) _RefundChoice(busy: busy, onSend: (Json b) => _do('refund-choice', b)),
        if (canProve)
          PatientSection(
            key: const Key('instapay-steps'),
            icon: Icons.account_balance_outlined,
            title: l.payHow,
            children: <Widget>[
              if (status == 'EXPIRED') NoteBox(l.payLate),
              if (status == 'FAILED') NoteBox('${l.payRefused}${refused?['reason'] == null ? '' : ' ${l.payWhy}: ${refused!['reason']}'}', key: const Key('refused')),
              _Step(1, l.payS1, <Widget>[CopyValue('${remaining > 0 ? remaining : p['due_egp']}', key: const Key('pay-amount'))]),
              _Step(2, l.payS2, <Widget>[
                if (payTo['ipa'] != null) CopyValue('${payTo['ipa']}'),
                if (payTo['phone'] != null) ...<Widget>[Text(l.payOrPhone), CopyValue(localPhone(payTo['phone']))],
                if (payTo['link'] != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: FilledButton.icon(
                      key: const Key('instapay-link'),
                      onPressed: () => launchUrl(Uri.parse('${payTo['link']}'), mode: LaunchMode.externalApplication),
                      icon: const Icon(Icons.open_in_new),
                      label: Text(l.payInstapayLink),
                    ),
                  ),
              ]),
              _Step(3, l.payS3, <Widget>[CopyValue('${p['reference']}')]),
              _Step(4, l.payS4, const <Widget>[]),
              _ProofForm(key: ValueKey<num>(remaining), amount: remaining > 0 ? remaining : p['due_egp']! as num, busy: busy, onSend: (Json b) => _do('proof', b)),
            ],
          ),
        if (status == 'AWAITING_VERIFICATION' || status == 'PENDING_RECONCILIATION')
          PatientSection(
            key: const Key('verifying'),
            icon: Icons.manage_search,
            title: l.payTransfers,
            children: <Widget>[
              Text(status == 'PENDING_RECONCILIATION' ? l.payRecon : l.payChecking),
              if (status == 'AWAITING_VERIFICATION') ...<Widget>[
                const SizedBox(height: 10),
                Text(l.payAgain),
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: OutlinedButton(key: const Key('reconcile'), onPressed: busy ? null : () => _do('reconcile'), child: Text(l.payPush)),
                ),
              ],
            ],
          ),
        if (status == 'PENDING_AT_DESK') NoteBox(l.payCash, tone: ShPillTone.info, icon: Icons.payments_outlined),
        if (status == 'PROCESSING_GATEWAY' && gateway != null) _gateway(l, gateway),
        if (canSwitch) _switcher(l, canProve),
        if (transfers.isNotEmpty)
          PatientSection(
            icon: Icons.swap_horiz,
            title: l.payTransfers,
            children: <Widget>[
              for (final Json t in transfers)
                AmountRow(
                  label: <String>[
                    switch (t['kind']) { 'cash' => l.payTKindCash, 'gateway' => l.payTKindGateway, 'credit' => l.payTKindCredit, _ => l.payTKindInstapay },
                    if (t['reference'] != null) '${t['reference']}',
                    switch (t['status']) { 'accepted' => l.payTStateAccepted, 'rejected' => l.payTStateRejected, 'voided' => l.payTStateVoided, _ => l.payTStatePending },
                    cairoFormat(context, t['submitted_at'], 'd MMM h:mm a'),
                    if (t['reason'] != null) '${l.payWhy}: ${t['reason']}',
                  ].join(' · '),
                  value: money(t['received_egp'] ?? t['claimed_egp'], lang),
                ),
            ],
          ),
        if (refunds.isNotEmpty)
          PatientSection(
            key: const Key('refunds'),
            icon: Icons.undo,
            title: l.payRefund,
            children: <Widget>[
              for (final Json r in refunds)
                AmountRow(
                  label: <String>[
                    switch (r['destination']) { 'ipa' => '${r['ipa'] ?? l.payIpa}', 'credit' => l.payCredit, 'cash' => l.payCashBack, 'gateway' => methodName(l, p), _ => '—' },
                    switch (r['status']) { 'done' => l.payRefundStateDone, 'pending' => l.payRefundStatePending, _ => l.payRefundStateNeedsDestination },
                  ].join(' · '),
                  value: money(r['amount_egp'], lang),
                ),
            ],
          ),
        if (dispute != null)
          NoteBox(
            '${dispute['status'] == 'open' ? l.payDisputeOpen : l.payDisputeDone}\n${<String>['${dispute['reason']}', if (dispute['resolution'] != null) '${dispute['resolution']}'].join(' · ')}',
            key: const Key('dispute'),
            icon: Icons.gavel_outlined,
            tone: dispute['status'] == 'open' ? ShPillTone.warning : ShPillTone.success,
          ),
        if (canDispute && !_disputing)
          OutlinedButton.icon(key: const Key('open-dispute'), onPressed: () => setState(() => _disputing = true), icon: const Icon(Icons.gavel_outlined), label: Text(l.payDispute)),
        if (canDispute && _disputing)
          _DisputeForm(busy: busy, hint: until == null ? null : '${l.payUntil} ${cairoFormat(context, p['dispute_until'], 'd MMMM')}', onSend: (Json b) => _do('dispute', b)),
        if (paid == 0 && p['subject_type'] == 'appointment' && <String>['AWAITING_PROOF', 'PENDING_AT_DESK', 'FAILED'].contains(status))
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: TextButton(
              key: const Key('cancel-payment'),
              onPressed: busy
                  ? null
                  : () async {
                      if (await askFirst(context, title: l.payCancel, body: l.payCancelQ)) await _do('cancel');
                    },
              child: Text(l.payCancel, style: TextStyle(color: context.shColors.danger)),
            ),
          ),
      ],
    );
  }

  Widget _gateway(AppLocalizations l, Json g) => PatientSection(
        key: const Key('gateway'),
        icon: Icons.credit_card,
        title: g['is_test'] == true ? l.paySandbox : methodName(l, p),
        children: <Widget>[
          if (g['unresolved'] == true) ...<Widget>[
            NoteBox(l.payUnclear),
            OutlinedButton.icon(key: const Key('ask-gateway'), onPressed: busy ? null : () => _do('reconcile'), icon: const Icon(Icons.refresh), label: Text(l.payAsk)),
          ] else ...<Widget>[
            if (g['fawry_code'] != null) ...<Widget>[Text(l.payFawry), CopyValue('${g['fawry_code']}')],
            if (g['checkout_url'] != null) FilledButton(onPressed: () => launchUrl(Uri.parse('${g['checkout_url']}'), mode: LaunchMode.externalApplication), child: Text(l.payOpen)),
            if (g['is_test'] == true) ...<Widget>[
              Text(l.paySandboxNote),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: <Widget>[
                  for (final (String id, String label) in <(String, String)>[('approve', l.payApprove), ('decline', l.payDecline), ('timeout_paid', l.payTimeoutPaid), ('timeout_failed', l.payTimeoutFailed)])
                    OutlinedButton(key: Key('sandbox-$id'), onPressed: busy ? null : () => _do('sandbox', <String, Object?>{'outcome': id}), child: Text(label)),
                ],
              ),
            ],
          ],
        ],
      );

  Widget _switcher(AppLocalizations l, bool canProve) {
    if (!_switching) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          if (status == 'FAILED' && !canProve) NoteBox(l.payFailed),
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: OutlinedButton(key: const Key('switch-method'), onPressed: () => setState(() => _switching = true), child: Text(l.payOther)),
          ),
        ],
      );
    }
    return PatientSection(
      icon: Icons.swap_horiz,
      title: l.payOther,
      children: <Widget>[
        Live(
          path: '/v1/payments/options',
          query: <String, Object?>{'subject_type': p['subject_type'], 'subject_id': p['subject_id']},
          shape: HoloShape.list,
          builder: (BuildContext context, Json o, _) => MethodPicker(
            methods: jsonList(o['methods']),
            value: _choice,
            except: status == 'FAILED' || status == 'EXPIRED' ? null : (method: '${p['method']}', channel: p['channel'] as String?),
            onChanged: (Choice c) => setState(() => _choice = c),
          ),
        ),
        FilledButton(
          key: const Key('switch-send'),
          onPressed: _choice == null || busy ? null : () => _do('method', <String, Object?>{'method': _choice!.method, 'channel': ?_choice!.channel}),
          child: Text(l.paySwitch),
        ),
      ],
    );
  }
}

class _Step extends StatelessWidget {
  const _Step(this.n, this.text, this.values);
  final int n;
  final String text;
  final List<Widget> values;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            CircleAvatar(radius: 14, child: Text('$n', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800))),
            const SizedBox(width: 10),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: <Widget>[Text(text), ...values])),
          ],
        ),
      );
}

/// Minutes and seconds until the payment closes. The server decides; this only shows it.
class Countdown extends StatefulWidget {
  const Countdown({super.key, required this.until, required this.onOver});
  final DateTime until;
  final VoidCallback onOver;

  @override
  State<Countdown> createState() => _CountdownState();
}

class _CountdownState extends State<Countdown> {
  late final Timer _timer = Timer.periodic(const Duration(seconds: 1), (Timer t) {
    if (_left <= Duration.zero) {
      t.cancel();
      widget.onOver();
    }
    setState(() {});
  });

  Duration get _left => widget.until.difference(DateTime.now());

  @override
  void initState() {
    super.initState();
    _timer.isActive;
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final Duration left = _left.isNegative ? Duration.zero : _left;
    final String clock = '${left.inHours > 0 ? '${left.inHours}:' : ''}${'${left.inMinutes % 60}'.padLeft(2, '0')}:${'${left.inSeconds % 60}'.padLeft(2, '0')}';
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: Align(
        alignment: AlignmentDirectional.centerStart,
        child: ShStatusPill(
          key: const Key('countdown'),
          label: '${AppLocalizations.of(context).payLeftTime} $clock',
          icon: Icons.timer_outlined,
          tone: left.inMinutes < 5 ? ShPillTone.danger : ShPillTone.warning,
        ),
      ),
    );
  }
}

class _ProofForm extends StatefulWidget {
  const _ProofForm({super.key, required this.amount, required this.busy, required this.onSend});
  final num amount;
  final bool busy;
  final ValueChanged<Json> onSend;

  @override
  State<_ProofForm> createState() => _ProofFormState();
}

class _ProofFormState extends State<_ProofForm> {
  final GlobalKey<FormState> _form = GlobalKey<FormState>();
  final TextEditingController _ref = TextEditingController();
  late final TextEditingController _amount = TextEditingController(text: '${widget.amount}');
  String? _image;
  bool _bad = false;

  @override
  void dispose() {
    _ref.dispose();
    _amount.dispose();
    super.dispose();
  }

  Future<void> _pick() async {
    final XFile? f = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1100, maxHeight: 1600, imageQuality: 70);
    if (f == null) return;
    final String? url = imageDataUrl(await f.readAsBytes(), maxChars: 420000);
    if (mounted) {
      setState(() {
        _image = url;
        _bad = url == null;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    String clean(String? s) => westernDigits(s ?? '').trim();
    return Form(
      key: _form,
      child: Column(
        key: const Key('proof-form'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          TextFormField(
            key: const Key('proof-ref'),
            controller: _ref,
            textDirection: TextDirection.ltr,
            autocorrect: false,
            textCapitalization: TextCapitalization.characters,
            decoration: InputDecoration(labelText: l.payRef, helperText: l.payRefHint, helperMaxLines: 2),
            validator: (String? v) => RegExp(r'^[A-Za-z0-9-]{6,40}$').hasMatch(clean(v)) ? null : l.payRefHint,
          ),
          const SizedBox(height: 12),
          TextFormField(
            key: const Key('proof-amount'),
            controller: _amount,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: InputDecoration(labelText: l.payAmount),
            validator: (String? v) => (num.tryParse(clean(v)) ?? 0) > 0 ? null : l.payAmount,
          ),
          const SizedBox(height: 12),
          OutlinedButton.icon(onPressed: _pick, icon: Icon(_image == null ? Icons.add_photo_alternate_outlined : Icons.check), label: Text(_image == null ? l.payShot : l.payShotOk)),
          if (_bad) NoteBox(l.payBadShot, tone: ShPillTone.danger),
          const SizedBox(height: 8),
          FilledButton(
            key: const Key('proof-send'),
            onPressed: widget.busy
                ? null
                : () {
                    if (!_form.currentState!.validate()) return;
                    widget.onSend(<String, Object?>{'reference': clean(_ref.text).toUpperCase(), 'amount_egp': num.parse(clean(_amount.text)), 'image': ?_image});
                  },
            child: Text(l.paySend),
          ),
        ],
      ),
    );
  }
}

class _RefundChoice extends StatefulWidget {
  const _RefundChoice({required this.busy, required this.onSend});
  final bool busy;
  final ValueChanged<Json> onSend;

  @override
  State<_RefundChoice> createState() => _RefundChoiceState();
}

class _RefundChoiceState extends State<_RefundChoice> {
  final TextEditingController _ipa = TextEditingController();
  String _to = 'ipa';
  bool _bad = false;

  @override
  void dispose() {
    _ipa.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    return PatientSection(
      key: const Key('refund-choice'),
      icon: Icons.undo,
      title: l.payRefundWhere,
      children: <Widget>[
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: <Widget>[
            for (final (String id, String label) in <(String, String)>[('ipa', l.payIpa), ('credit', l.payCredit), ('cash', l.payCashBack)])
              ChoiceChip(key: Key('refund-$id'), label: Text(label), selected: _to == id, onSelected: (_) => setState(() => _to = id)),
          ],
        ),
        if (_to == 'ipa')
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: TextField(
              key: const Key('refund-ipa'),
              controller: _ipa,
              textDirection: TextDirection.ltr,
              autocorrect: false,
              decoration: InputDecoration(labelText: l.payYourIpa, hintText: 'name@instapay', errorText: _bad ? 'name@instapay' : null),
            ),
          ),
        const SizedBox(height: 12),
        FilledButton(
          key: const Key('refund-send'),
          onPressed: widget.busy
              ? null
              : () {
                  final String ipa = _ipa.text.trim().toLowerCase();
                  final bool bad = _to == 'ipa' && !isIpa(ipa);
                  setState(() => _bad = bad);
                  if (!bad) widget.onSend(<String, Object?>{'destination': _to, if (_to == 'ipa') 'ipa': ipa});
                },
          child: Text(l.payConfirm),
        ),
      ],
    );
  }
}

bool isIpa(String v) => RegExp(r'^[a-z0-9][a-z0-9._-]{2,48}@instapay$').hasMatch(v);

class _DisputeForm extends StatefulWidget {
  const _DisputeForm({required this.busy, required this.onSend, this.hint});
  final bool busy;
  final String? hint;
  final ValueChanged<Json> onSend;

  @override
  State<_DisputeForm> createState() => _DisputeFormState();
}

class _DisputeFormState extends State<_DisputeForm> {
  final TextEditingController _reason = TextEditingController();
  String _about = 'not_received';

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    return PatientSection(
      icon: Icons.gavel_outlined,
      title: l.payDispute,
      children: <Widget>[
        DropdownButtonFormField<String>(
          isExpanded: true,
          initialValue: _about,
          decoration: InputDecoration(labelText: l.payDisputeAbout),
          items: <DropdownMenuItem<String>>[
            for (final (String id, String label) in <(String, String)>[
              ('not_received', l.payCatsNotReceived), ('wrong_amount', l.payCatsWrongAmount), ('double_charge', l.payCatsDoubleCharge), ('rejected_proof', l.payCatsRejectedProof),
              ('item_problem', l.payCatsItemProblem), ('service_not_given', l.payCatsServiceNotGiven), ('other', l.payCatsOther),
            ])
              DropdownMenuItem<String>(value: id, child: Text(label)),
          ],
          onChanged: (String? v) => _about = v ?? _about,
        ),
        const SizedBox(height: 12),
        TextField(
          key: const Key('dispute-reason'),
          controller: _reason,
          maxLength: 300,
          minLines: 2,
          maxLines: 4,
          decoration: InputDecoration(labelText: l.payTell, helperText: widget.hint),
          onChanged: (_) => setState(() {}),
        ),
        FilledButton(
          key: const Key('dispute-send'),
          onPressed: widget.busy || _reason.text.trim().length < 5 ? null : () => widget.onSend(<String, Object?>{'category': _about, 'reason': _reason.text.trim()}),
          child: Text(l.payDispute),
        ),
      ],
    );
  }
}
