import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/widgets/holo_skeleton.dart';
import '../../core/widgets/page_tools.dart';
import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';
import '../care/care_data.dart';
import '../care/care_widgets.dart';
import '../patient/presentation/patient_widgets.dart' show PatientSection, cairoFormat;
import 'payment_labels.dart';

/// Everything that was paid and everything that came back.
class PaymentsScreen extends StatelessWidget {
  const PaymentsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final String lang = langOf(context);
    return CarePage(
      title: l.paysTitle,
      guide: const PageTools(guide: 'payments'),
      children: <Widget>[
        Live(
          path: '/v1/payments',
          every: const Duration(seconds: 30),
          shape: HoloShape.list,
          builder: (BuildContext context, Json d, _) {
            final List<Json> all = jsonList(d['data']);
            if (all.isEmpty) return ShEmptyState(icon: Icons.receipt_long_outlined, title: l.paysEmpty, subtitle: l.paysHint);
            return Column(
              key: const Key('payments'),
              children: <Widget>[
                for (final Json p in all)
                  GoTile(
                    key: Key('payment-${p['id']}'),
                    icon: p['subject_type'] == 'pharmacy_order' ? Icons.medication_outlined : Icons.medical_services_outlined,
                    title: '${jsonMap(p['payee'])['name']} · ${money(p['due_egp'], lang)}',
                    subtitle: '${p['subject_type'] == 'pharmacy_order' ? l.paysOrder : l.paysVisit} · ${cairoFormat(context, p['created_at'], 'd MMMM، h:mm a')}',
                    trailing: PayPill('${p['status']}'),
                    onTap: () => context.push('/p/payments/${p['id']}'),
                  ),
              ],
            );
          },
        ),
        Live(
          path: '/v1/payments/credits',
          shape: HoloShape.list,
          builder: (BuildContext context, Json d, _) {
            final List<Json> all = jsonList(d['data']);
            if (all.isEmpty) return const SizedBox.shrink();
            return PatientSection(
              icon: Icons.savings_outlined,
              title: l.paysCredit,
              children: <Widget>[
                Text(l.paysCreditHint),
                for (final Json c in all) AmountRow(label: '${c['payee_name']}', value: money(c['balance_egp'], lang)),
              ],
            );
          },
        ),
      ],
    );
  }
}

/// Chooses how to pay for a visit. A payment that is under way is continued instead.
class StartPaymentScreen extends ConsumerStatefulWidget {
  const StartPaymentScreen({super.key, required this.type, required this.id});

  final String type;
  final String id;

  @override
  ConsumerState<StartPaymentScreen> createState() => _StartPaymentScreenState();
}

class _StartPaymentScreenState extends ConsumerState<StartPaymentScreen> with Sends {
  Choice? _choice;
  bool _useCredit = true;
  bool _leaving = false;

  void _open(Object? id) {
    if (_leaving) return;
    _leaving = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.replace('/p/payments/$id');
    });
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final String lang = langOf(context);
    return CarePage(
      title: l.payMTitle,
      guide: const PageTools(guide: 'pay-new'),
      children: <Widget>[
        Live(
          path: '/v1/payments/options',
          query: <String, Object?>{'subject_type': widget.type, 'subject_id': widget.id},
          shape: HoloShape.form,
          builder: (BuildContext context, Json o, _) {
            final Json? now = o['current'] == null ? null : jsonMap(o['current']);
            if (now != null && !<String>['CANCELLED', 'REFUNDED'].contains(now['status'])) {
              _open(now['id']);
              return const HoloLoader(shape: HoloShape.form);
            }
            final num due = o['due_egp']! as num;
            final num credit = o['credit_egp']! as num;
            final num used = _useCredit ? (credit < due ? credit : due) : 0;
            return PatientSection(
              icon: Icons.payments_outlined,
              title: '${l.payNTitle} ${o['payee_name']}',
              children: <Widget>[
                AmountRow(label: l.payNDue, value: money(due, lang), strong: true),
                if (credit > 0)
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    value: _useCredit,
                    onChanged: (bool v) => setState(() => _useCredit = v),
                    title: Text('${l.payNCredit} (${money(credit, lang)})'),
                    subtitle: Text(l.payNCreditHint),
                  ),
                if (used > 0) AmountRow(label: l.payNLeft, value: money(due - used, lang), strong: true),
                const SizedBox(height: 8),
                if (due == 0)
                  Text(l.payNFree)
                else ...<Widget>[
                  MethodPicker(methods: jsonList(o['methods']), value: _choice, onChanged: (Choice c) => setState(() => _choice = c)),
                  if (problem != null) ShProblemNote(problem!),
                  const SizedBox(height: 8),
                  FilledButton(
                    key: const Key('pay-go'),
                    onPressed: _choice == null || busy
                        ? null
                        : () async {
                            final Json? p = await send('/v1/payments', body: <String, Object?>{
                              'subject_type': widget.type, 'subject_id': widget.id, 'method': _choice!.method, 'channel': ?_choice!.channel,
                              'use_credit': used > 0, 'expected_amount_egp': due,
                            });
                            if (p != null) _open(p['id']);
                          },
                    child: Text(l.payNGo),
                  ),
                ],
              ],
            );
          },
        ),
      ],
    );
  }
}
