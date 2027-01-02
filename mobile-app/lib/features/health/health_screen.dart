import 'dart:typed_data';

import 'package:dio/dio.dart' show FormData, MultipartFile;
import 'package:file_selector/file_selector.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config/firebase_config.dart';
import '../../core/network/api_exception.dart';
import '../../core/network/uuid.dart';
import '../../core/platform/call.dart';
import '../../core/platform/platform_services.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/sh_colors.dart';
import '../../core/time/cairo_time.dart';
import '../../core/widgets/holo_skeleton.dart';
import '../../core/widgets/page_tools.dart';
import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';
import '../care/care_data.dart';
import '../care/care_widgets.dart';
import '../patient/presentation/patient_widgets.dart' show PatientSection, cairoFormat;
import 'trend_chart.dart';

const List<String> vitalKinds = <String>['bp', 'sugar', 'heart_rate', 'spo2', 'weight'];

String kindLabel(Object? kind, AppLocalizations l) => switch (kind) {
      'bp' => l.vitBp,
      'sugar' => l.vitSugar,
      'heart_rate' => l.vitHeart,
      'spo2' => l.vitOxygen,
      _ => l.vitWeight,
    };
String _unit(Object? kind, AppLocalizations l) => switch (kind) {
      'bp' => l.vitUnitBp,
      'sugar' => l.vitUnitSugar,
      'heart_rate' => l.vitUnitHeart,
      'spo2' => '%',
      _ => l.vitUnitWeight,
    };

class LevelPill extends StatelessWidget {
  const LevelPill(this.level, {super.key});
  final Object? level;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    return switch (level) {
      'ok' => ShStatusPill(label: l.vitLevelOk, icon: Icons.check_circle_outline, tone: ShPillTone.success),
      'low' => ShStatusPill(label: l.vitLevelLow, icon: Icons.trending_down, tone: ShPillTone.warning),
      'high' => ShStatusPill(label: l.vitLevelHigh, icon: Icons.trending_up, tone: ShPillTone.warning),
      'urgent' => ShStatusPill(label: l.vitLevelUrgent, icon: Icons.warning_amber_rounded, tone: ShPillTone.danger),
      _ => const SizedBox.shrink(),
    };
  }
}

/// Blood pressure, sugar and the rest, measured at home, and lab reports.
class HealthScreen extends StatelessWidget {
  const HealthScreen({super.key});

  @override
  Widget build(BuildContext context) => CarePage(
        title: AppLocalizations.of(context).healthTitle,
        guide: const PageTools(guide: 'health'),
        children: <Widget>[
          Live(path: '/v1/patients/me/vitals', query: const <String, Object?>{'days': 90}, builder: (_, Json d, LiveState page) => _Vitals(rows: jsonList(d['data']), page: page)),
          Live(path: '/v1/patients/me/lab-reports', builder: (_, Json d, LiveState page) => _Labs(rows: jsonList(d['data']), page: page)),
        ],
      );
}

class _Vitals extends ConsumerStatefulWidget {
  const _Vitals({required this.rows, required this.page});
  final List<Json> rows;
  final LiveState page;

  @override
  ConsumerState<_Vitals> createState() => _VitalsState();
}

class _VitalsState extends ConsumerState<_Vitals> with Sends {
  final GlobalKey<FormState> _form = GlobalKey<FormState>();
  final TextEditingController _value = TextEditingController();
  final TextEditingController _second = TextEditingController();
  String _kind = 'bp';
  String _sugar = 'fasting';
  Json? _last;

  @override
  void dispose() {
    _value.dispose();
    _second.dispose();
    super.dispose();
  }

  num? _number(TextEditingController c) => num.tryParse(westernDigits(c.text.trim()).replaceAll('٫', '.'));

  Future<void> _save() async {
    setState(() => _last = null);
    if (!_form.currentState!.validate()) return;
    final Json? saved = await send('/v1/patients/me/vitals', body: <String, Object?>{
      'kind': _kind,
      'value': _number(_value),
      'value2': _kind == 'bp' ? _number(_second) : null,
      'sugar_time': _kind == 'sugar' ? _sugar : null,
    });
    if (saved == null || !mounted) return;
    _value.clear();
    _second.clear();
    FocusScope.of(context).unfocus();
    setState(() => _last = saved);
    await widget.page.reload();
  }

  Widget _input(String key, TextEditingController c, String label) => TextFormField(
        key: Key(key),
        controller: c,
        textDirection: TextDirection.ltr,
        keyboardType: const TextInputType.numberWithOptions(decimal: true),
        decoration: InputDecoration(labelText: label),
        validator: (_) => _number(c) == null ? AppLocalizations.of(context).vitBad : null,
      );

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    String when(Object? iso) => cairoFormat(context, iso, 'd MMM، h:mm a');
    final Object? wrong = problem;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        PatientSection(
          key: const Key('add-vital'),
          icon: Icons.monitor_heart_outlined,
          title: l.vitAdd,
          children: <Widget>[
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: <Widget>[
                for (final String k in vitalKinds)
                  ChoiceChip(
                    key: Key('vital-$k'),
                    label: Text(kindLabel(k, l)),
                    selected: k == _kind,
                    onSelected: (_) => setState(() {
                      _kind = k;
                      _last = null;
                      problem = null;
                    }),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            Form(
              key: _form,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Expanded(child: _input('vital-value', _value, _kind == 'bp' ? l.vitUpper : _unit(_kind, l))),
                  if (_kind == 'bp') ...<Widget>[const SizedBox(width: 12), Expanded(child: _input('vital-value2', _second, l.vitLower))],
                ],
              ),
            ),
            if (_kind == 'sugar') ...<Widget>[
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                children: <Widget>[
                  for (final (String id, String label) in <(String, String)>[('fasting', l.vitFasting), ('after_meal', l.vitAfterMeal), ('random', l.vitRandom)])
                    ChoiceChip(label: Text(label), selected: _sugar == id, onSelected: (_) => setState(() => _sugar = id)),
                ],
              ),
            ],
            if (wrong is ApiException && wrong.statusCode == 422)
              Padding(padding: const EdgeInsets.only(top: 12), child: NoteBox(l.vitBad))
            else if (wrong != null)
              ShProblemNote(wrong),
            const SizedBox(height: 12),
            FilledButton(key: const Key('save-vital'), onPressed: busy ? null : _save, child: Text(l.vitSave)),
            if (_last case final Json saved) ...<Widget>[
              const SizedBox(height: 12),
              Wrap(spacing: 8, runSpacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: <Widget>[Text('${l.vitSaved} ${readingText(saved)}', key: const Key('vital-saved')), LevelPill(saved['level'])]),
              if (saved['level'] == 'urgent') ...<Widget>[
                const SizedBox(height: 10),
                NoteBox(l.vitUrgent, key: const Key('vital-urgent'), tone: ShPillTone.danger),
                const SizedBox(height: 10),
                FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: Theme.of(context).colorScheme.error, foregroundColor: Theme.of(context).colorScheme.onError),
                  onPressed: () => callNumber(context, ambulance),
                  icon: const Icon(Icons.call),
                  label: Text(l.emergencyCall123),
                ),
              ],
            ],
          ],
        ),
        PatientSection(
          key: const Key('vitals'),
          icon: Icons.show_chart,
          title: l.vitTrends,
          children: <Widget>[
            if (widget.rows.isEmpty) ShEmptyState(icon: Icons.show_chart, title: l.vitNone, compact: true),
            for (final String k in vitalKinds)
              if (widget.rows.where((Json r) => r['kind'] == k).toList() case final List<Json> mine when mine.isNotEmpty) ...<Widget>[
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: <Widget>[
                    Text(kindLabel(k, l), style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text('${readingText(mine.first)} ${_unit(k, l)}', textDirection: k == 'spo2' ? TextDirection.ltr : null, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
                    LevelPill(mine.first['level']),
                  ],
                ),
                TrendChart(key: Key('chart-$k'), kind: k, rows: mine, label: kindLabel(k, l), when: when),
              ],
            if (widget.rows.isNotEmpty)
              ExpansionTile(
                key: const Key('vitals-table'),
                tilePadding: EdgeInsets.zero,
                title: Text(l.vitTable),
                children: <Widget>[
                  for (final Json v in widget.rows)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text('${kindLabel(v['kind'], l)}: ${readingText(v)}'),
                      subtitle: Text(when(v['at'])),
                      trailing: IconButton(
                        tooltip: l.vitRemove,
                        icon: const Icon(Icons.delete_outline),
                        onPressed: busy
                            ? null
                            : () async {
                                if (await askSure(context, l.vitRemoveAsk) && await send('/v1/patients/me/vitals/${v['id']}', method: 'DELETE') != null) await widget.page.reload();
                              },
                      ),
                    ),
                ],
              ),
            const SizedBox(height: 8),
            Text(l.vitGeneral, style: TextStyle(fontSize: 12, height: 1.6, color: c.mutedForeground)),
          ],
        ),
      ],
    );
  }
}

/// “Are you sure?” before something is removed or ended.
Future<bool> askSure(BuildContext context, String question) async {
  final AppLocalizations l = AppLocalizations.of(context);
  return await showDialog<bool>(
        context: context,
        builder: (BuildContext ctx) => AlertDialog(
          content: Text(question),
          actions: <Widget>[
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(l.commonCancel)),
            FilledButton(key: const Key('sure'), onPressed: () => Navigator.pop(ctx, true), child: Text(l.healthYes)),
          ],
        ),
      ) ??
      false;
}

class _Labs extends ConsumerStatefulWidget {
  const _Labs({required this.rows, required this.page});
  final List<Json> rows;
  final LiveState page;

  @override
  ConsumerState<_Labs> createState() => _LabsState();
}

class _LabsState extends ConsumerState<_Labs> with Sends {
  static const int _max = 3 * 1024 * 1024;
  final TextEditingController _title = TextEditingController();
  final Map<String, Json> _fresh = <String, Json>{};
  String? _note;
  String? _reading;

  @override
  void dispose() {
    _title.dispose();
    super.dispose();
  }

  Future<void> _add({required bool camera, bool pdf = false}) async {
    final AppLocalizations l = AppLocalizations.of(context);
    setState(() => _note = null);
    if (_title.text.trim().length < 2) return setState(() => _note = l.labNameFirst);
    final XFile? file = pdf
        ? await openFile(acceptedTypeGroups: const <XTypeGroup>[XTypeGroup(label: 'PDF', extensions: <String>['pdf'], mimeTypes: <String>['application/pdf'], uniformTypeIdentifiers: <String>['com.adobe.pdf'])])
        : await ImagePicker().pickImage(source: camera ? ImageSource.camera : ImageSource.gallery, maxWidth: 1800, maxHeight: 1800, imageQuality: 80);
    if (file == null || !mounted) return;
    Uint8List bytes = await file.readAsBytes();
    if (!pdf) bytes = await PlatformServices.compressJpegSafely(bytes, quality: 80);
    if (!mounted) return;
    if (bytes.length > _max) return setState(() => _note = l.labTooBig);
    await _run(() async {
      await ref.read(apiClientProvider).postMultipart(
            '/v1/patients/me/lab-reports',
            idempotencyKey: uuidV4(),
            formData: FormData.fromMap(<String, Object?>{
              'title': _title.text.trim(),
              'date': toCairo(DateTime.now()).toIso8601String().substring(0, 10),
              'file': MultipartFile.fromBytes(bytes, filename: pdf ? 'report.pdf' : 'report.jpg'),
            }),
          );
      _title.clear();
      await widget.page.reload();
    });
  }

  Future<void> _run(Future<void> Function() work) async {
    setState(() {
      busy = true;
      problem = null;
    });
    try {
      await work();
    } catch (e) {
      if (mounted) setState(() => problem = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _explain(String id, {bool agreed = false}) async {
    final AppLocalizations l = AppLocalizations.of(context);
    setState(() => _reading = id);
    try {
      final ApiException? refused = await _ask(id);
      if (refused != null) {
        if (!mounted || agreed || !await askSure(context, l.labConsent)) return;
        await ref.read(apiClientProvider).postJson('/v1/patients/me/consents', body: const <String, Object?>{'type': 'ai_vision', 'version': '1.0', 'granted': true});
        if (mounted) await _explain(id, agreed: true);
      }
    } catch (e) {
      if (mounted) setState(() => problem = e);
    } finally {
      if (mounted) setState(() => _reading = null);
    }
  }

  /// Null when the report was explained; the refusal when consent is missing.
  Future<ApiException?> _ask(String id) async {
    setState(() => problem = null);
    try {
      final Json r = await ref.read(apiClientProvider).postJson('/v1/patients/me/lab-reports/$id/explain', body: <String, Object?>{'locale': langOf(context)});
      if (mounted) setState(() => _fresh[id] = jsonMap(r['explanation']));
      return null;
    } on ApiException catch (e) {
      if (e.message == 'consent_required') return e;
      rethrow;
    }
  }

  Future<void> _open(Json r) => _run(() async {
        if (r['type'] == 'application/pdf') {
          // The app shows pictures itself; a PDF opens in the browser, where the person is asked to sign in.
          await launchUrl(Uri.parse('${FirebaseConfig.webPortalUrl}${langOf(context) == 'en' ? '/en' : ''}/patient/health'), mode: LaunchMode.externalApplication);
          return;
        }
        final Uint8List bytes = await ref.read(apiClientProvider).getBytes('/v1/patients/me/lab-reports/${r['id']}/file');
        if (!mounted) return;
        await showDialog<void>(
          context: context,
          builder: (BuildContext ctx) => Dialog.fullscreen(
            child: Stack(
              children: <Widget>[
                Positioned.fill(child: InteractiveViewer(maxScale: 5, child: Image.memory(bytes, fit: BoxFit.contain))),
                PositionedDirectional(top: 12, end: 12, child: IconButton.filled(tooltip: MaterialLocalizations.of(ctx).closeButtonTooltip, onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close))),
              ],
            ),
          ),
        );
      });

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    return PatientSection(
      key: const Key('lab-reports'),
      icon: Icons.science_outlined,
      title: l.labTitle,
      children: <Widget>[
        TextField(key: const Key('lab-name'), controller: _title, maxLength: 80, decoration: InputDecoration(labelText: l.labName, hintText: l.labNameHint)),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: <Widget>[
            FilledButton.tonalIcon(key: const Key('lab-camera'), onPressed: busy ? null : () => _add(camera: true), icon: const Icon(Icons.photo_camera_outlined), label: Text(l.labCamera)),
            OutlinedButton.icon(key: const Key('lab-gallery'), onPressed: busy ? null : () => _add(camera: false), icon: const Icon(Icons.image_outlined), label: Text(l.labGallery)),
            OutlinedButton.icon(key: const Key('lab-pdf'), onPressed: busy ? null : () => _add(camera: false, pdf: true), icon: const Icon(Icons.picture_as_pdf_outlined), label: Text(l.labPdf)),
          ],
        ),
        const SizedBox(height: 8),
        Text(l.labFileHint, style: TextStyle(fontSize: 12, height: 1.5, color: context.shColors.mutedForeground)),
        if (_note != null) Padding(padding: const EdgeInsets.only(top: 10), child: NoteBox(_note!, key: const Key('lab-note'))),
        if (problem != null) ShProblemNote(problem!),
        if (busy) const Padding(padding: EdgeInsets.only(top: 12), child: HoloLoader(rows: 1)),
        const SizedBox(height: 12),
        if (widget.rows.isEmpty) ShEmptyState(icon: Icons.science_outlined, title: l.labNone, compact: true),
        for (final Json r in widget.rows) _report(r, l),
      ],
    );
  }

  Widget _report(Json r, AppLocalizations l) {
    final String id = '${r['id']}';
    final Json? text = _fresh[id] ?? (r['explanation'] == null ? null : jsonMap(r['explanation']));
    return Padding(
      key: Key('lab-$id'),
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          const Divider(),
          Row(
            children: <Widget>[
              Icon(r['type'] == 'application/pdf' ? Icons.picture_as_pdf_outlined : Icons.image_outlined, color: context.shColors.primary),
              const SizedBox(width: 10),
              Expanded(child: Text('${r['title']}', style: const TextStyle(fontWeight: FontWeight.w700))),
              Text('${r['date']}', textDirection: TextDirection.ltr, style: TextStyle(fontSize: 12, color: context.shColors.mutedForeground)),
            ],
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: <Widget>[
              OutlinedButton(onPressed: busy ? null : () => _open(r), child: Text(r['type'] == 'application/pdf' ? l.labOpenPdf : l.labOpen)),
              FilledButton.tonalIcon(key: Key('explain-$id'), onPressed: _reading != null ? null : () => _explain(id), icon: const Icon(Icons.auto_awesome_outlined), label: Text(_reading == id ? l.labExplaining : l.labExplain)),
              TextButton(
                onPressed: busy
                    ? null
                    : () async {
                        if (await askSure(context, l.labRemoveAsk) && await send('/v1/patients/me/lab-reports/$id', method: 'DELETE') != null) await widget.page.reload();
                      },
                child: Text(l.vitRemove, style: TextStyle(color: context.shColors.danger)),
              ),
            ],
          ),
          if (text != null) _Explained(text),
        ],
      ),
    );
  }
}

class _Explained extends StatelessWidget {
  const _Explained(this.text);
  final Json text;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    return Container(
      key: const Key('lab-explanation'),
      margin: const EdgeInsets.only(top: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: c.muted, borderRadius: BorderRadius.circular(16)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          if (text['by_ai'] != true) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(l.labNoAi, style: TextStyle(fontWeight: FontWeight.w700, color: c.warning))),
          Text('${text['summary']}', style: const TextStyle(height: 1.6)),
          for (final Json v in jsonList(text['abnormal_values']))
            Padding(padding: const EdgeInsets.only(top: 8), child: Text('${v['test_name']}: ${v['value']}\n${v['meaning']}', style: const TextStyle(height: 1.5))),
          for (final Object? s in (text['next_steps'] as List<Object?>? ?? const <Object?>[])) Padding(padding: const EdgeInsets.only(top: 6), child: Text('• $s', style: const TextStyle(height: 1.5))),
          const SizedBox(height: 8),
          Text(l.labNotDoctor, style: TextStyle(fontSize: 12, height: 1.5, color: c.mutedForeground)),
        ],
      ),
    );
  }
}
