import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart' hide TextDirection;
import 'package:material_ui/material_ui.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/time/cairo_time.dart';
import '../../../core/widgets/problem_card.dart';
import '../../../core/widgets/sh_motion.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../l10n/app_localizations.dart';
import '../data/patient_repository.dart';
import 'patient_widgets.dart';
import '../../../core/widgets/home_or_back_button.dart';

/// Today's doses, the reminders behind them, and official medicine prices with alternatives.
class MedicinesScreen extends ConsumerStatefulWidget {
  const MedicinesScreen({super.key});

  @override
  ConsumerState<MedicinesScreen> createState() => _MedicinesScreenState();
}

class _MedicinesScreenState extends ConsumerState<MedicinesScreen> {
  List<Json>? _doses;
  List<Json>? _schedules;
  Object? _error;
  final Set<String> _busy = <String>{};

  PatientRepository get _repo => ref.read(patientRepositoryProvider);

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final List<Json> res = await Future.wait(<Future<Json>>[_repo.listDoses(), _repo.listMedicationSchedules()]);
      if (!mounted) return;
      setState(() {
        _doses = jsonList(res[0]['data']);
        _schedules = jsonList(res[1]['data']);
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _run(String key, Future<Object?> Function() call) async {
    setState(() => _busy.add(key));
    try {
      await call();
    } catch (e) {
      if (mounted) showProblem(context, e);
    }
    await _load();
    if (mounted) setState(() => _busy.remove(key));
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final bool loading = _doses == null && _error == null;
    return Scaffold(
      appBar: AppBar(leading: const HomeOrBackButton(), title: Text(l.medTitle)),
      body: ShAdaptiveBody(
        maxWidth: 720,
        child: RefreshIndicator(
          onRefresh: () {
            ref.read(apiClientProvider).forgetAnswers();
            return _load();
          },
          child: ListView(
            padding: const EdgeInsetsDirectional.all(16),
            children: <Widget>[
              if (_error != null) ShProblemCard(error: _error!, onRetry: _load),
              PatientSection(
                icon: Icons.alarm_on_outlined,
                title: l.medToday,
                children: <Widget>[
                  if (loading) const LinearProgressIndicator(),
                  if (_doses?.isEmpty ?? false) Text(l.medNoDoses),
                  for (final Json d in _doses ?? const <Json>[]) _dose(l, d),
                ],
              ),
              PatientSection(
                icon: Icons.notifications_active_outlined,
                title: l.medMine,
                action: OutlinedButton.icon(
                  key: const Key('reminder-add'),
                  onPressed: () async {
                    final bool? saved = await showShSheet<bool>(context, builder: (_) => const ReminderSheet());
                    if (saved == true) await _load();
                  },
                  icon: const Icon(Icons.add),
                  label: Text(l.medAdd),
                ),
                children: <Widget>[
                  if (_schedules?.isEmpty ?? false) Text(l.medNoSchedules),
                  for (final Json s in _schedules ?? const <Json>[]) _schedule(l, s),
                ],
              ),
              const MedicinePrices(),
            ],
          ),
        ),
      ),
    );
  }

  Widget _dose(AppLocalizations l, Json d) {
    final String key = '${d['schedule_id']}|${d['due_at']}';
    final String status = '${d['status']}';
    final bool answered = status == 'taken' || status == 'skipped';
    Future<void> record(String? value) => _run(
          key,
          () => _repo.recordDose(scheduleId: '${d['schedule_id']}', dueAt: '${d['due_at']}', status: value),
        );
    final (String label, IconData icon, ShPillTone tone) = switch (status) {
      'taken' => (l.medStatusTaken, Icons.check_circle, ShPillTone.success),
      'skipped' => (l.medStatusSkipped, Icons.remove_circle_outline, ShPillTone.warning),
      'missed' => (l.medStatusMissed, Icons.error_outline, ShPillTone.warning),
      _ => (l.medStatusDue, Icons.schedule, ShPillTone.info),
    };
    return Padding(
      key: Key('dose-$key'),
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Wrap(
            spacing: 8,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: <Widget>[
              Text(cairoFormat(context, d['due_at'], 'h:mm a'), style: const TextStyle(fontWeight: FontWeight.w800)),
              Text('${d['name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
              ShStatusPill(label: label, icon: icon, tone: tone),
            ],
          ),
          Text('${d['dose']}'),
          Wrap(
            spacing: 8,
            children: <Widget>[
              if (answered)
                TextButton(onPressed: _busy.contains(key) ? null : () => record(null), child: Text(l.medUndo))
              else ...<Widget>[
                FilledButton(
                  key: Key('taken-$key'),
                  onPressed: _busy.contains(key) ? null : () => record('taken'),
                  child: Text(l.medTaken),
                ),
                TextButton(onPressed: _busy.contains(key) ? null : () => record('skipped'), child: Text(l.medSkip)),
              ],
            ],
          ),
        ],
      ),
    );
  }

  Widget _schedule(AppLocalizations l, Json s) {
    final ShColors c = context.shColors;
    final String id = '${s['id']}';
    final bool active = s['active'] == true;
    return Padding(
      key: Key('reminder-$id'),
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text('${s['name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
          Text(
            <String>[
              '${s['dose']}',
              (s['times'] as List<Object?>? ?? const <Object?>[]).join(' - '),
              if (s['end_date'] != null) l.medEnds('${s['end_date']}'),
              if (s['from_prescription'] == true) l.medFromRx,
            ].join(' · '),
            style: TextStyle(color: c.mutedForeground),
          ),
          Wrap(
            spacing: 8,
            children: <Widget>[
              TextButton(
                onPressed: _busy.contains(id)
                    ? null
                    : () => _run(id, () => _repo.setMedicationScheduleActive(id, active: !active)),
                child: Text(active ? l.medPause : l.medResume),
              ),
              TextButton(
                onPressed: _busy.contains(id)
                    ? null
                    : () => _run(id, () async {
                          await _repo.deleteMedicationSchedule(id);
                          return null;
                        }),
                child: Text(l.medDelete, style: TextStyle(color: c.danger)),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class ReminderSheet extends ConsumerStatefulWidget {
  const ReminderSheet({super.key});

  @override
  ConsumerState<ReminderSheet> createState() => _ReminderSheetState();
}

class _ReminderSheetState extends ConsumerState<ReminderSheet> {
  final TextEditingController _name = TextEditingController();
  final TextEditingController _dose = TextEditingController();
  final List<TimeOfDay> _times = <TimeOfDay>[const TimeOfDay(hour: 9, minute: 0)];
  DateTime? _until;
  bool _saving = false;

  @override
  void dispose() {
    _name.dispose();
    _dose.dispose();
    super.dispose();
  }

  String _clock(TimeOfDay t) => '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';

  Future<void> _addTime() async {
    final TimeOfDay? t = await showTimePicker(context: context, initialTime: const TimeOfDay(hour: 21, minute: 0));
    if (t != null && !_times.contains(t)) setState(() => _times.add(t));
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await ref.read(patientRepositoryProvider).addMedicationSchedule(
            name: _name.text.trim(),
            dose: _dose.text.trim(),
            times: _times.map(_clock).toList()..sort(),
            endDate: _until == null ? null : isoDate(_until!),
          );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      showProblem(context, e);
      setState(() => _saving = false);
    }
  }

  String _label(TimeOfDay t) =>
      formatDate(DateTime(2000, 1, 1, t.hour, t.minute), 'h:mm a', Localizations.localeOf(context).languageCode);

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final bool valid = _name.text.trim().length >= 2 && _dose.text.trim().isNotEmpty && _times.isNotEmpty;
    return SafeArea(
      child: Padding(
        padding: EdgeInsetsDirectional.fromSTEB(20, 0, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Text(l.medAdd, style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 12),
              TextField(
                key: const Key('reminder-name'),
                controller: _name,
                maxLength: 120,
                onChanged: (_) => setState(() {}),
                decoration: InputDecoration(labelText: l.medName),
              ),
              TextField(
                key: const Key('reminder-dose'),
                controller: _dose,
                maxLength: 120,
                onChanged: (_) => setState(() {}),
                decoration: InputDecoration(labelText: l.medDose, hintText: l.medDosePlaceholder),
              ),
              Text(l.medTimes),
              const SizedBox(height: 6),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: <Widget>[
                  for (final TimeOfDay t in _times)
                    InputChip(
                      label: Text(_label(t)),
                      deleteButtonTooltipMessage: l.medRemoveTime(_label(t)),
                      onDeleted: _times.length == 1 ? null : () => setState(() => _times.remove(t)),
                    ),
                  if (_times.length < 8)
                    ActionChip(avatar: const Icon(Icons.add), label: Text(l.medAddTime), onPressed: _addTime),
                ],
              ),
              const SizedBox(height: 8),
              TextButton.icon(
                onPressed: () async {
                  final DateTime now = DateTime.now();
                  final DateTime? d = await showDatePicker(
                    context: context,
                    firstDate: now,
                    lastDate: now.add(const Duration(days: 730)),
                    initialDate: _until ?? now,
                  );
                  if (d != null) setState(() => _until = d);
                },
                icon: const Icon(Icons.event),
                label: Text(_until == null ? l.medUntil : l.medEnds(isoDate(_until!))),
              ),
              const SizedBox(height: 8),
              FilledButton(
                key: const Key('reminder-save'),
                onPressed: valid && !_saving ? _save : null,
                child: Text(l.medSave),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Search by Arabic or English name. Prices always carry their date.
class MedicinePrices extends ConsumerStatefulWidget {
  const MedicinePrices({super.key});

  @override
  ConsumerState<MedicinePrices> createState() => _MedicinePricesState();
}

class _MedicinePricesState extends ConsumerState<MedicinePrices> {
  Timer? _debounce;
  int _ticket = 0;
  Json? _result;
  final Map<String, List<Json>> _alternatives = <String, List<Json>>{};

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _search(String q) async {
    final int ticket = ++_ticket;
    if (q.trim().length < 2) {
      setState(() => _result = null);
      return;
    }
    try {
      final Json res = await ref.read(patientRepositoryProvider).searchMedicines(q.trim());
      if (mounted && ticket == _ticket) setState(() => _result = res);
    } catch (e) {
      if (mounted && ticket == _ticket) showProblem(context, e);
    }
  }

  Future<void> _showAlternatives(String id) async {
    try {
      final Json res = await ref.read(patientRepositoryProvider).medicineAlternatives(id);
      if (mounted) setState(() => _alternatives[id] = jsonList(res['data']));
    } catch (e) {
      if (mounted) showProblem(context, e);
    }
  }

  String _name(AppLocalizations l, Json d) =>
      '${l.localeName == 'ar' ? (d['brand_name_ar'] ?? d['brand_name']) : d['brand_name']}';

  String _price(AppLocalizations l, Json d) {
    if (d['on_market'] == false) return l.medOffMarket;
    final Object? price = d['price_egp'];
    return price is num ? l.medPrice(NumberFormat('0.##').format(price)) : l.medNoPrice;
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final List<Json> found = jsonList(_result?['data']);
    final DateTime? asOf = DateTime.tryParse('${_result?['prices_as_of']}');
    return PatientSection(
      icon: Icons.medication_outlined,
      title: l.medPrices,
      children: <Widget>[
        TextField(
          key: const Key('drug-query'),
          decoration: InputDecoration(labelText: l.medSearch, prefixIcon: const Icon(Icons.search)),
          onChanged: (String q) {
            _debounce?.cancel();
            _debounce = Timer(const Duration(milliseconds: 350), () => _search(q));
          },
        ),
        const SizedBox(height: 12),
        if (_result != null && found.isEmpty) Text(l.medNoResults),
        for (final Json d in found)
          Padding(
            key: Key('drug-${d['id']}'),
            padding: const EdgeInsets.only(bottom: 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Wrap(
                  spacing: 10,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: <Widget>[
                    Text(_name(l, d), style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text(_price(l, d), style: TextStyle(color: c.primary, fontWeight: FontWeight.w800)),
                  ],
                ),
                Text('${d['generic_name'] ?? ''}', style: TextStyle(color: c.mutedForeground)),
                if (d['requires_prescription'] == true) Text(l.medNeedsRx, style: TextStyle(color: c.warning)),
                if (_alternatives['${d['id']}'] case final List<Json> alts) ...<Widget>[
                  if (alts.isEmpty) Text(l.medNoAlternatives),
                  for (final Json a in alts) Text('• ${_name(l, a)}: ${_price(l, a)}'),
                  if (alts.isNotEmpty) Text(l.medSwapNote, style: TextStyle(color: c.mutedForeground)),
                ] else
                  TextButton(
                    key: Key('alternatives-${d['id']}'),
                    onPressed: () => _showAlternatives('${d['id']}'),
                    child: Text(l.medAlternatives),
                  ),
              ],
            ),
          ),
        if (found.isNotEmpty && asOf != null)
          Text(
            l.medPriceNote(formatDate(asOf, 'd MMMM y', l.localeName)),
            style: TextStyle(color: c.mutedForeground, fontSize: 12),
          ),
      ],
    );
  }
}
