import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart' hide TextDirection;
import 'package:material_ui/material_ui.dart';

import '../../../core/prefs/preferences.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/reminders/plan.dart';
import '../../../core/reminders/reminder_service.dart';
import '../../../core/services/push_service.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/time/cairo_time.dart';
import '../../../core/widgets/holo_skeleton.dart';
import '../../../core/widgets/home_or_back_button.dart';
import '../../../core/widgets/page_tools.dart';
import '../../../core/widgets/problem_card.dart';
import '../../../core/widgets/sh_motion.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../l10n/app_localizations.dart';
import '../data/dose_book.dart';
import 'dose_progress.dart';
import 'dose_tile.dart';
import 'patient_widgets.dart';

/// Today's doses and progress, the reminders behind them, and official medicine prices with alternatives.
class MedicinesScreen extends ConsumerStatefulWidget {
  const MedicinesScreen({super.key});

  @override
  ConsumerState<MedicinesScreen> createState() => _MedicinesScreenState();
}

class _MedicinesScreenState extends ConsumerState<MedicinesScreen> {
  final Set<String> _busy = <String>{};
  PushPermission? _alarms;

  DoseBook get _book => ref.read(doseBookProvider.notifier);

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      if (!mounted) return;
      unawaited(_book.load());
      unawaited(_askAlarms());
    });
  }

  Future<void> _askAlarms({bool ask = false}) async {
    final ReminderService own = ref.read(reminderServiceProvider);
    final PushPermission p =
        own.supported ? await own.permission(ask: ask) : await ref.read(pushServiceProvider).permission(ask: ask);
    if (!mounted) return;
    setState(() => _alarms = p);
    if (ask && p == PushPermission.on) await _book.replan();
  }

  Future<void> _run(String key, Future<Object?> Function() call) async {
    setState(() => _busy.add(key));
    try {
      await call();
    } catch (e) {
      if (mounted) showProblem(context, e);
    }
    if (mounted) setState(() => _busy.remove(key));
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final AsyncValue<DoseDay> book = ref.watch(doseBookProvider);
    final DoseDay? day = book.value;
    return Scaffold(
      appBar: AppBar(
        leading: const HomeOrBackButton(),
        title: Text(l.medTitle),
        actions: const <Widget>[PageTools(guide: 'medicines')],
      ),
      body: ShAdaptiveBody(
        maxWidth: 720,
        child: RefreshIndicator(
          onRefresh: () {
            ref.read(apiClientProvider).forgetAnswers();
            return _book.load();
          },
          child: ListView(
            padding: const EdgeInsetsDirectional.all(16),
            children: <Widget>[
              if (book.hasError && !book.isLoading) ShProblemCard(error: book.error!, onRetry: _book.load),
              _alarmNote(l),
              if (day != null)
                PatientSection(
                  icon: Icons.insights_outlined,
                  title: l.medProgressTitle,
                  children: <Widget>[DoseProgress(day: day)],
                ),
              PatientSection(
                key: const Key('today-doses'),
                icon: Icons.alarm_on_outlined,
                title: l.medToday,
                children: <Widget>[
                  if (day == null && !book.hasError) const HoloLoader(shape: HoloShape.rx),
                  if (day != null && day.doses.isEmpty) Text(l.medNoDoses),
                  for (final (int i, Json d) in (day?.doses ?? const <Json>[]).indexed)
                    ShStaggerIn(index: i, child: DoseTile(key: ValueKey<String>('${d['schedule_id']}${d['due_at']}'), dose: d)),
                ],
              ),
              PatientSection(
                icon: Icons.notifications_active_outlined,
                title: l.medMine,
                action: OutlinedButton.icon(
                  key: const Key('reminder-add'),
                  style: OutlinedButton.styleFrom(minimumSize: const Size(64, 48)),
                  onPressed: () async {
                    final bool? saved = await showShSheet<bool>(context, builder: (_) => const ReminderSheet());
                    if (saved == true) await _book.load();
                  },
                  icon: const Icon(Icons.add),
                  label: Text(l.medAdd),
                ),
                children: <Widget>[
                  if (day != null && day.schedules.isEmpty) Text(l.medNoSchedules),
                  for (final Json s in day?.schedules ?? const <Json>[]) _schedule(l, s),
                ],
              ),
              const MedicinePrices(),
            ],
          ),
        ),
      ),
    );
  }

  /// Whether this device will really ring, in one plain sentence, and what to do when it will not.
  Widget _alarmNote(AppLocalizations l) {
    final ShColors c = context.shColors;
    final PushPermission? p = _alarms;
    if (p == null || !ref.watch(preferencesProvider).medicines) return const SizedBox.shrink();
    final (IconData icon, Color tone, Color back, String text) = switch (p) {
      PushPermission.on => (Icons.alarm_on, c.success, c.successSurface, l.medAlertOn),
      PushPermission.off => (Icons.notifications_none, c.info, c.infoSurface, l.medAlertAllow),
      PushPermission.blocked => (Icons.notifications_off_outlined, c.warning, c.warningSurface, l.medAlertBlocked),
      PushPermission.unsupported => (Icons.info_outline, c.info, c.infoSurface, l.medAlertUnsupported),
    };
    return Container(
      key: Key('alarm-note-${p.name}'),
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: back, borderRadius: BorderRadius.circular(16)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Icon(icon, color: tone),
              const SizedBox(width: 10),
              Expanded(child: Text(text)),
            ],
          ),
          if (p == PushPermission.off) ...<Widget>[
            const SizedBox(height: 10),
            FilledButton(
              key: const Key('alarm-allow'),
              onPressed: () => _askAlarms(ask: true),
              child: Text(l.medAlertAllowButton),
            ),
          ],
        ],
      ),
    );
  }

  Widget _schedule(AppLocalizations l, Json s) {
    final ShColors c = context.shColors;
    final String id = '${s['id']}';
    final bool active = s['active'] == true;
    final bool busy = _busy.contains(id);
    return Padding(
      key: Key('reminder-$id'),
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(child: Text('${s['name']}', style: const TextStyle(fontWeight: FontWeight.w700))),
              Semantics(
                label: l.medRemindFor('${s['name']}'),
                child: Switch(
                  key: Key('remind-$id'),
                  value: active && s['remind'] != false,
                  onChanged: busy || !active ? null : (bool v) => _run(id, () => _book.change(id, <String, Object?>{'remind': v})),
                ),
              ),
            ],
          ),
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
                key: Key('edit-$id'),
                onPressed: busy
                    ? null
                    : () async {
                        final Json? patch = await showShSheet<Json>(context, builder: (_) => TimesSheet(schedule: s));
                        if (patch != null) await _run(id, () => _book.change(id, patch));
                      },
                child: Text(l.medEdit),
              ),
              TextButton(
                onPressed: busy ? null : () => _run(id, () => _book.change(id, <String, Object?>{'active': !active})),
                child: Text(active ? l.medPause : l.medResume),
              ),
              TextButton(
                onPressed: busy ? null : () => _run(id, () => _book.remove(id)),
                child: Text(l.medDelete, style: TextStyle(color: c.danger)),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Times of a medicine: a ready-made plan, or any times. Used when adding and when changing.
class TimesEditor extends StatelessWidget {
  const TimesEditor({super.key, required this.times, required this.onChanged});

  /// `HH:MM`, sorted.
  final List<String> times;
  final ValueChanged<List<String>> onChanged;

  Future<void> _pick(BuildContext context, String? old) async {
    final List<int> at = (old ?? '21:00').split(':').map(int.parse).toList();
    final TimeOfDay? t = await showTimePicker(context: context, initialTime: TimeOfDay(hour: at[0], minute: at[1]));
    if (t == null) return;
    final String time = '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';
    onChanged(<String>{...times.where((String o) => o != old), time}.toList()..sort());
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final String? plan = planOf(times);
    String label(String t) {
      final List<int> p = t.split(':').map(int.parse).toList();
      return formatDate(DateTime(2000, 1, 1, p[0], p[1]), 'h:mm a', l.localeName);
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: <Widget>[
            for (final MapEntry<String, String> o in <String, String>{
              'daily': l.medDaily,
              'every12': l.medEvery12,
              'every8': l.medEvery8,
            }.entries)
              ChoiceChip(
                key: Key('plan-${o.key}'),
                label: Text(o.value),
                selected: plan == o.key,
                onSelected: (_) => onChanged(timesOfPlan(o.key, times.firstOrNull ?? '08:00')),
              ),
            if (plan == null) ChoiceChip(label: Text(l.medCustom), selected: true, onSelected: (_) {}),
          ],
        ),
        const SizedBox(height: 12),
        Text(l.medTimes),
        const SizedBox(height: 6),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: <Widget>[
            for (final String t in times)
              InputChip(
                key: Key('time-$t'),
                label: Text(label(t)),
                avatar: const Icon(Icons.schedule),
                onPressed: () => _pick(context, t),
                deleteButtonTooltipMessage: l.medRemoveTime(label(t)),
                onDeleted: times.length == 1 ? null : () => onChanged(times.where((String o) => o != t).toList()),
              ),
            if (times.length < 8)
              ActionChip(
                key: const Key('time-add'),
                avatar: const Icon(Icons.add),
                label: Text(l.medAddTime),
                onPressed: () => _pick(context, null),
              ),
          ],
        ),
      ],
    );
  }
}

/// Changes the times of one medicine and how long "later" is.
class TimesSheet extends StatefulWidget {
  const TimesSheet({super.key, required this.schedule});

  final Json schedule;

  @override
  State<TimesSheet> createState() => _TimesSheetState();
}

class _TimesSheetState extends State<TimesSheet> {
  late List<String> _times = (widget.schedule['times'] as List<Object?>? ?? const <Object?>[]).cast<String>().toList()..sort();
  late int _later = (widget.schedule['snooze_minutes'] as num?)?.toInt() ?? 10;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsetsDirectional.fromSTEB(20, 0, 20, 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text('${widget.schedule['name']}', style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 12),
            TimesEditor(times: _times, onChanged: (List<String> t) => setState(() => _times = t)),
            const SizedBox(height: 16),
            Text(l.medSnoozeFor),
            const SizedBox(height: 6),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: <Widget>[
                for (final int m in <int>{5, 10, 15, 30, 60, _later}.toList()..sort())
                  ChoiceChip(
                    key: Key('later-$m'),
                    label: Text(l.medMinutes(m)),
                    selected: _later == m,
                    onSelected: (_) => setState(() => _later = m),
                  ),
              ],
            ),
            const SizedBox(height: 18),
            FilledButton(
              key: const Key('times-save'),
              onPressed: _times.isEmpty
                  ? null
                  : () => Navigator.pop(context, <String, Object?>{'times': _times, 'snooze_minutes': _later}),
              child: Text(l.medSaveTimes),
            ),
          ],
        ),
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
  List<String> _times = const <String>['09:00'];
  DateTime? _until;
  bool _saving = false;

  @override
  void dispose() {
    _name.dispose();
    _dose.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await ref.read(patientRepositoryProvider).addMedicationSchedule(
            name: _name.text.trim(),
            dose: _dose.text.trim(),
            times: _times,
            endDate: _until == null ? null : isoDate(_until!),
          );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      showProblem(context, e);
      setState(() => _saving = false);
    }
  }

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
              TimesEditor(times: _times, onChanged: (List<String> t) => setState(() => _times = t)),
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
