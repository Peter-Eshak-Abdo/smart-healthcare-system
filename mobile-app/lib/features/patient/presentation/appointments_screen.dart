import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/network/uuid.dart';
import '../../../core/widgets/holo_skeleton.dart';
import '../../../core/platform/app_visible.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/widgets/page_tools.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/time/cairo_time.dart';
import '../../../core/widgets/problem_card.dart';
import '../../../core/widgets/sh_motion.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../l10n/app_localizations.dart';
import '../../care/care_data.dart' show Live, LiveState, langOf, money;
import '../data/patient_repository.dart';
import 'patient_widgets.dart';
import '../../../core/widgets/home_or_back_button.dart';

const Set<String> _open = <String>{'booked', 'checked_in', 'in_consultation'};

/// Find a doctor, book a time, check in and follow the queue.
class AppointmentsScreen extends ConsumerStatefulWidget {
  const AppointmentsScreen({super.key});

  @override
  ConsumerState<AppointmentsScreen> createState() => _AppointmentsScreenState();
}

class _AppointmentsScreenState extends ConsumerState<AppointmentsScreen> {
  final TextEditingController _query = TextEditingController();
  Timer? _debounce;
  Timer? _poll;
  int _search = 0;
  String? _specialty;
  String? _governorate;
  List<Json>? _mine;
  List<Json>? _doctors;
  Json _facets = const <String, Object?>{};
  Object? _error;
  String? _busyId;

  PatientRepository get _repo => ref.read(patientRepositoryProvider);

  @override
  void initState() {
    super.initState();
    _loadMine();
    _loadDoctors();
    // The queue moves while people wait, so an open visit refreshes by itself.
    _poll = Timer.periodic(const Duration(seconds: 20), (_) {
      if (isAppVisible && (_mine?.any((Json a) => a['status'] == 'checked_in') ?? false)) _loadMine();
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _poll?.cancel();
    _query.dispose();
    super.dispose();
  }

  Future<void> _loadMine() async {
    try {
      final Json res = await _repo.listAppointments();
      if (mounted) setState(() => _mine = jsonList(res['data']));
    } catch (e) {
      if (mounted && _mine == null) setState(() => _error = e);
    }
  }

  Future<void> _loadDoctors() async {
    final int ticket = ++_search;
    try {
      final Json res = await _repo.searchDoctors(
        query: _query.text.trim(),
        specialty: _specialty,
        governorate: _governorate,
      );
      // Typing quickly can bring answers back out of order: only the latest search counts.
      if (!mounted || ticket != _search) return;
      setState(() {
        _doctors = jsonList(res['data']);
        _facets = jsonMap(res['facets']);
        _error = null;
      });
    } catch (e) {
      if (mounted && ticket == _search) setState(() => _error = e);
    }
  }

  void _retry() {
    setState(() => _error = null);
    _loadMine();
    _loadDoctors();
  }

  Future<void> _act(String id, Future<Json> Function() call) async {
    setState(() => _busyId = id);
    try {
      await call();
    } catch (e) {
      if (mounted) showProblem(context, e);
    }
    await _loadMine();
    if (mounted) setState(() => _busyId = null);
  }

  Future<void> _pickTime(Json doctor, {String? moveId}) async {
    final bool? done = await showShSheet<bool>(
      context,
      builder: (BuildContext _) => BookingSheet(doctor: doctor, moveId: moveId),
    );
    if (done != true || !mounted) return;
    final AppLocalizations l = AppLocalizations.of(context);
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(moveId == null ? l.apptBooked : l.apptMoved)));
    await _loadMine();
  }

  Future<void> _cancel(Json a) async {
    final AppLocalizations l = AppLocalizations.of(context);
    final bool? sure = await showDialog<bool>(
      context: context,
      builder: (BuildContext ctx) => AlertDialog(
        title: Text(l.apptCancelTitle),
        actions: <Widget>[
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(l.apptKeep)),
          FilledButton(
            key: const Key('cancel-confirm'),
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(l.apptCancelConfirm),
          ),
        ],
      ),
    );
    if (sure == true) await _act('${a['id']}', () => _repo.cancelAppointment('${a['id']}'));
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final List<Json> upcoming =
        (_mine ?? const <Json>[]).where((Json a) => _open.contains(a['status'])).toList()
          ..sort((Json a, Json b) => '${a['starts_at']}'.compareTo('${b['starts_at']}'));
    final List<Json> past = (_mine ?? const <Json>[]).where((Json a) => !_open.contains(a['status'])).toList();

    return Scaffold(
      appBar: AppBar(leading: const HomeOrBackButton(), title: Text(l.apptTitle), actions: const <Widget>[PageTools(guide: 'appointments')]),
      body: ShAdaptiveBody(
        maxWidth: 720,
        child: RefreshIndicator(
          onRefresh: () async {
            ref.read(apiClientProvider).forgetAnswers();
            await Future.wait(<Future<void>>[_loadMine(), _loadDoctors()]);
          },
          child: ListView(
            padding: const EdgeInsetsDirectional.all(16),
            children: <Widget>[
              if (_error != null) ShProblemCard(error: _error!, onRetry: _retry),
              PatientSection(
                icon: Icons.event_available_outlined,
                title: l.apptMine,
                children: <Widget>[
                  if (_mine == null && _error == null) const HoloLoader(shape: HoloShape.timeline, rows: 2),
                  if (_mine != null && upcoming.isEmpty) Text(l.apptNone),
                  for (final Json a in upcoming) _appointment(l, a),
                  if (past.isNotEmpty)
                    ExpansionTile(
                      tilePadding: EdgeInsets.zero,
                      title: Text(l.apptPast),
                      children: <Widget>[for (final Json a in past.take(20)) _appointment(l, a)],
                    ),
                ],
              ),
              PatientSection(
                icon: Icons.search,
                title: l.apptBook,
                children: <Widget>[
                  TextField(
                    key: const Key('doctor-query'),
                    controller: _query,
                    textInputAction: TextInputAction.search,
                    decoration: InputDecoration(labelText: l.apptSearch, prefixIcon: const Icon(Icons.search)),
                    onChanged: (_) {
                      _debounce?.cancel();
                      _debounce = Timer(const Duration(milliseconds: 350), _loadDoctors);
                    },
                  ),
                  const SizedBox(height: 10),
                  _filter(
                    l,
                    label: l.apptSpecialty,
                    value: _specialty,
                    options: <String, String>{
                      for (final Json s in jsonList(_facets['specialties']))
                        '${s['code']}': '${jsonMap(s['name'])[l.localeName] ?? s['code']}',
                    },
                    onChanged: (String? v) => _specialty = v,
                  ),
                  const SizedBox(height: 10),
                  _filter(
                    l,
                    label: l.apptGovernorate,
                    value: _governorate,
                    options: <String, String>{
                      if (_facets['governorates'] case final List<Object?> all)
                        for (final Object? g in all) '$g': '$g',
                    },
                    onChanged: (String? v) => _governorate = v,
                  ),
                  const SizedBox(height: 12),
                  if (_doctors == null && _error == null) const HoloLoader(),
                  if (_doctors?.isEmpty ?? false) Text(l.apptNoDoctors),
                  for (final Json d in _doctors ?? const <Json>[]) _doctor(l, d),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _filter(
    AppLocalizations l, {
    required String label,
    required String? value,
    required Map<String, String> options,
    required void Function(String?) onChanged,
  }) =>
      DropdownButtonFormField<String?>(
        isExpanded: true,
        initialValue: options.containsKey(value) ? value : null,
        decoration: InputDecoration(labelText: label),
        items: <DropdownMenuItem<String?>>[
          DropdownMenuItem<String?>(child: Text(l.apptAll)),
          for (final MapEntry<String, String> o in options.entries)
            DropdownMenuItem<String?>(value: o.key, child: Text(o.value, overflow: TextOverflow.ellipsis)),
        ],
        onChanged: (String? v) {
          onChanged(v);
          _loadDoctors();
        },
      );

  Widget _doctor(AppLocalizations l, Json d) => Card(
        key: Key('pick-doctor-${d['id']}'),
        margin: const EdgeInsets.only(bottom: 10),
        child: ListTile(
          onTap: () => _pickTime(d),
          title: Text('${d['full_name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
          subtitle: Text(
            <String>[
              '${jsonMap(jsonMap(d['specialty'])['name'])[l.localeName] ?? ''}',
              '${jsonMap(d['facility'])['name'] ?? ''}',
              '${d['governorate'] ?? ''}',
            ].where((String s) => s.isNotEmpty).join(' · '),
          ),
          trailing: Text(l.apptFee('${d['fee_egp']}')),
        ),
      );

  Widget _appointment(AppLocalizations l, Json a) {
    final ShColors c = context.shColors;
    final String id = '${a['id']}';
    final String status = '${a['status']}';
    final Json doctor = jsonMap(a['doctor']);
    final Json facility = jsonMap(a['facility']);
    final DateTime? starts = DateTime.tryParse('${a['starts_at']}');
    final bool today = starts != null && isoDate(toCairo(starts)) == isoDate(toCairo(DateTime.now()));
    final bool busy = _busyId == id;
    final (String label, IconData icon, ShPillTone tone) = switch (status) {
      'booked' => (l.apptStatusBooked, Icons.event, ShPillTone.info),
      'checked_in' => (l.apptStatusCheckedIn, Icons.chair_outlined, ShPillTone.warning),
      'in_consultation' => (l.apptStatusInConsultation, Icons.medical_services_outlined, ShPillTone.success),
      'completed' => (l.apptStatusCompleted, Icons.check_circle_outline, ShPillTone.success),
      'no_show' => (l.apptStatusNoShow, Icons.event_busy_outlined, ShPillTone.warning),
      _ => (l.apptStatusCancelled, Icons.cancel_outlined, ShPillTone.danger),
    };
    return Container(
      key: Key('appointment-$id'),
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(border: Border.all(color: c.border), borderRadius: BorderRadius.circular(16)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Wrap(
            spacing: 8,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: <Widget>[
              Text('${doctor['full_name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
              ShStatusPill(label: label, icon: icon, tone: tone),
            ],
          ),
          const SizedBox(height: 4),
          Text(cairoFormat(context, a['starts_at'], 'EEEE d MMMM، h:mm a')),
          Text(
            <Object?>[facility['name'], facility['address']].whereType<String>().join(' · '),
            style: TextStyle(color: c.mutedForeground),
          ),
          if (a['queue_number'] is int && status == 'checked_in')
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                <String>[
                  l.apptQueue('${a['queue_number']}'),
                  if (a['ahead_of_you'] case final int n) l.apptAhead(n),
                ].join(' · '),
                key: const Key('queue'),
                style: TextStyle(color: c.primary, fontWeight: FontWeight.w800),
              ),
            ),
          if (status == 'checked_in' || (status == 'booked' && today)) LiveTurn(id: id),
          if (((a['fee_egp'] as num?) ?? 0) > 0 && (a['payment'] != null || _open.contains(status)))
            TextButton.icon(
              key: Key('pay-$id'),
              onPressed: () => context.push(a['payment'] == null ? '/p/pay?type=appointment&id=$id' : '/p/payments/${jsonMap(a['payment'])['id']}'),
              icon: const Icon(Icons.payments_outlined),
              label: Text(a['payment'] == null ? l.apptPay : l.apptPaySee),
            ),
          if (status == 'booked')
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Wrap(
                spacing: 8,
                runSpacing: 8,
                children: <Widget>[
                  if (today)
                    FilledButton(
                      key: Key('check-in-$id'),
                      onPressed: busy ? null : () => _act(id, () => _repo.checkInAppointment(id)),
                      child: Text(l.apptCheckIn),
                    ),
                  OutlinedButton(
                    onPressed: busy ? null : () => _pickTime(doctor, moveId: id),
                    child: Text(l.apptMove),
                  ),
                  if (a['visit_type'] != null)
                    OutlinedButton(
                      key: Key('visit-type-$id'),
                      onPressed: busy ? null : () => _act(id, () => _repo.setVisitType(id, a['visit_type'] == 'new' ? 'follow_up' : 'new')),
                      child: Text(a['visit_type'] == 'new' ? l.visitToFollow : l.visitToNew),
                    ),
                  TextButton(
                    key: Key('cancel-$id'),
                    onPressed: busy ? null : () => _cancel(a),
                    child: Text(l.apptCancel, style: TextStyle(color: c.danger)),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

/// Free times for one doctor, then reason and consent. With [moveId] it only changes the time.
class BookingSheet extends ConsumerStatefulWidget {
  const BookingSheet({super.key, required this.doctor, this.moveId});

  final Json doctor;
  final String? moveId;

  @override
  ConsumerState<BookingSheet> createState() => _BookingSheetState();
}

class _BookingSheetState extends ConsumerState<BookingSheet> {
  final TextEditingController _reason = TextEditingController();
  int _week = 0;
  List<Json>? _days;
  Object? _error;
  List<Json> _kinds = const <Json>[];
  Json _right = const <String, Object?>{};
  String _kind = 'new';
  String? _slot;
  bool _share = false;
  bool _saving = false;
  // One key per chosen time: a retry after a lost reply can't book twice.
  String _key = uuidV4();

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _days = null;
      _slot = null;
      _error = null;
    });
    try {
      final Json res = await ref.read(patientRepositoryProvider).doctorSlots(
            '${widget.doctor['id']}',
            from: isoDate(toCairo(DateTime.now()).add(Duration(days: 7 * _week))),
          );
      if (mounted) {
        setState(() {
          _days = jsonList(res['days']);
          _kinds = jsonList(res['visit_types']);
          _right = res['follow_up'] is Map ? Map<String, Object?>.from(res['follow_up']! as Map) : const <String, Object?>{};
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  /// A follow-up has a last day; later days are not offered for it.
  bool _fits(Object? date) => _kind != 'follow_up' || _right['validUntil'] == null || '$date'.compareTo('${_right['validUntil']}') <= 0;

  void _pickKind(String kind) => setState(() {
        _kind = kind;
        _key = uuidV4();
        if (_slot != null && !_fits(isoDate(toCairo(DateTime.parse(_slot!))))) _slot = null;
      });

  Future<void> _confirm() async {
    final PatientRepository repo = ref.read(patientRepositoryProvider);
    setState(() => _saving = true);
    try {
      if (widget.moveId case final String id) {
        await repo.rescheduleAppointment(id, startsAt: _slot!);
      } else {
        await repo.bookAppointment(
          doctorId: '${widget.doctor['id']}',
          startsAt: _slot!,
          reason: _reason.text.trim(),
          shareRecord: _share,
          visitType: _kind,
          idempotencyKey: _key,
        );
      }
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      showProblem(context, e);
      setState(() => _saving = false);
      // Most likely someone else took the time: show what is still free.
      await _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final List<Json> days =
        (_days ?? const <Json>[]).where((Json d) => (d['slots'] as List<Object?>? ?? const <Object?>[]).isNotEmpty && _fits(d['date'])).toList();
    return SafeArea(
      child: Padding(
        padding: EdgeInsetsDirectional.fromSTEB(20, 0, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Text('${widget.doctor['full_name']}', style: Theme.of(context).textTheme.titleLarge),
              Text(l.apptChoose),
              const SizedBox(height: 8),
              if (widget.moveId == null && _kinds.isNotEmpty) ...<Widget>[
                Text(l.apptKind, style: const TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: <Widget>[
                    for (final Json k in _kinds)
                      ChoiceChip(
                        key: Key('kind-${k['type']}'),
                        label: Text('${k['type'] == 'follow_up' ? l.visitFollowUp : l.visitNew} · ${money(k['fee_egp'], langOf(context))}'),
                        selected: _kind == k['type'],
                        onSelected: k['available'] == true ? (_) => _pickKind('${k['type']}') : null,
                      ),
                  ],
                ),
                const SizedBox(height: 8),
                FollowUpNote(right: _right, onExam: () => _pickKind('new')),
                const SizedBox(height: 8),
              ],
              Wrap(
                alignment: WrapAlignment.spaceBetween,
                children: <Widget>[
                  TextButton(
                    onPressed: _week == 0
                        ? null
                        : () {
                            _week -= 1;
                            _load();
                          },
                    child: Text(l.apptEarlier),
                  ),
                  TextButton(
                    key: const Key('slots-later'),
                    onPressed: _week >= 7
                        ? null
                        : () {
                            _week += 1;
                            _load();
                          },
                    child: Text(l.apptLater),
                  ),
                ],
              ),
              if (_error != null) ShProblemCard(error: _error!, onRetry: _load),
              if (_days == null && _error == null) const HoloLoader(rows: 2),
              if (_days != null && days.isEmpty) Text(l.apptNoSlots),
              for (final Json d in days) ...<Widget>[
                Padding(
                  padding: const EdgeInsets.only(top: 10, bottom: 6),
                  child: Text(
                    cairoFormat(context, (d['slots']! as List<Object?>).first, 'EEEE d MMMM'),
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: <Widget>[
                    for (final Object? s in d['slots']! as List<Object?>)
                      ChoiceChip(
                        key: Key('slot-$s'),
                        label: Text(cairoFormat(context, s, 'h:mm a')),
                        selected: _slot == s,
                        onSelected: (_) => setState(() {
                          _slot = '$s';
                          _key = uuidV4();
                        }),
                      ),
                  ],
                ),
              ],
              if (_slot != null) ...<Widget>[
                const SizedBox(height: 14),
                if (widget.moveId == null) ...<Widget>[
                  TextField(
                    controller: _reason,
                    maxLength: 500,
                    minLines: 1,
                    maxLines: 3,
                    decoration: InputDecoration(labelText: l.apptReason),
                  ),
                  CheckboxListTile(
                    key: const Key('share-record'),
                    contentPadding: EdgeInsets.zero,
                    controlAffinity: ListTileControlAffinity.leading,
                    value: _share,
                    onChanged: (bool? v) => setState(() => _share = v ?? false),
                    title: Text(l.apptShare),
                  ),
                ],
                FilledButton(
                  key: const Key('confirm-booking'),
                  onPressed: _saving ? null : _confirm,
                  child: Text(l.apptConfirm),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Until when a follow-up is possible, or why it is not, with a way to book an examination.
class FollowUpNote extends StatelessWidget {
  const FollowUpNote({super.key, required this.right, required this.onExam});
  final Json right;
  final VoidCallback onExam;

  @override
  Widget build(BuildContext context) {
    if (right.isEmpty) return const SizedBox.shrink();
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final bool ok = right['eligible'] == true;
    // Noon, so that the day stays the same in every time zone.
    String day(String k) => right[k] == null ? '' : cairoFormat(context, '${right[k]}T12:00:00Z', 'd MMMM y');
    final int left = (right['remainingDays'] as num?)?.toInt() ?? 0;
    final String text = ok
        ? (left == 0 ? l.fuToday(day('lastExamDate')) : l.fuOk(day('validUntil'), left, day('lastExamDate')))
        : switch (right['reason']) {
            'already_used' => l.fuUsed(day('lastExamDate')),
            'exam_not_completed' => l.fuPending,
            'not_offered' => l.fuNotOffered,
            _ => l.fuNone((right['windowDays'] as num?)?.toInt() ?? 14),
          };
    return Container(
      key: Key(ok ? 'follow-up-ok' : 'follow-up-no'),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: ok ? c.success.withValues(alpha: 0.12) : c.muted,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: ok ? c.success : c.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Icon(ok ? Icons.verified_outlined : Icons.info_outline, size: 20, color: ok ? c.success : c.warning),
              const SizedBox(width: 8),
              Expanded(child: Text(text, style: const TextStyle(fontWeight: FontWeight.w600))),
            ],
          ),
          if (!ok)
            Align(
              alignment: AlignmentDirectional.centerEnd,
              child: TextButton(key: const Key('book-exam-instead'), onPressed: onExam, child: Text(l.fuBookExam)),
            ),
        ],
      ),
    );
  }
}

/// The place in today's line and the likely time, asked again while the page is open.
class LiveTurn extends StatelessWidget {
  const LiveTurn({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) => Live(
        path: '/v1/appointments/$id/queue',
        every: const Duration(seconds: 30),
        quiet: true,
        builder: (BuildContext context, Json d, LiveState _) {
          final AppLocalizations l = AppLocalizations.of(context);
          final bool now = d['status'] == 'in_consultation';
          if (d['eta'] == null && !now) return const SizedBox.shrink();
          final int wait = (d['wait_minutes'] as num?)?.toInt() ?? 0;
          return Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Row(
              key: const Key('live-turn'),
              children: <Widget>[
                Icon(Icons.hourglass_top, size: 18, color: context.shColors.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    now
                        ? l.queueNow
                        : <String>[
                            '${l.queueWait} ${cairoFormat(context, d['eta'], 'h:mm a')}${wait > 0 ? ' ($wait ${l.queueMin})' : ''}',
                            if (((d['ahead_of_you'] as num?) ?? 0) > 0) '${d['ahead_of_you']} ${l.queueAhead}',
                            if (d['now_serving_number'] != null) '${l.queueServing} ${d['now_serving_number']}',
                          ].join(' · '),
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ],
            ),
          );
        },
      );
}
