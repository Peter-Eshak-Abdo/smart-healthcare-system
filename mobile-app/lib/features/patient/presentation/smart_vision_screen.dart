import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/widgets/holo_skeleton.dart';
import '../../../core/platform/temp_file_cleaner.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/security/security_guards.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/page_tools.dart';
import '../../../core/widgets/problem_card.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../core/widgets/smart_vision_scanner.dart';
import '../data/patient_repository.dart';

/// Smart Vision Scanner: capture or pick a photo (compressed on the device to max 1024 px / quality 72
/// before upload), send it to `POST /v1/ai/vision/*` and show the structured Arabic result.
class SmartVisionScreen extends ConsumerStatefulWidget {
  const SmartVisionScreen({super.key, this.picker});

  /// Injected in tests so no real camera/gallery is opened.
  final Future<XFile?> Function(ImageSource source)? picker;

  @override
  ConsumerState<SmartVisionScreen> createState() => _SmartVisionScreenState();
}

class _SmartVisionScreenState extends ConsumerState<SmartVisionScreen> {
  VisionMode _mode = VisionMode.lab;
  bool _busy = false;
  Object? _error;
  Map<String, Object?>? _result;

  PatientRepository get _repo => PatientRepository(
        api: ref.read(apiClientProvider),
        encryptedStorage: ref.read(encryptedStorageProvider),
      );

  Future<XFile?> _pick(ImageSource source) {
    final Future<XFile?> Function(ImageSource)? injected = widget.picker;
    if (injected != null) return injected(source);
    // Client-side compression: never upload more than ~1024 px at quality 72 (backend cap is 1.5 MB).
    return ImagePicker().pickImage(
      source: source,
      maxWidth: 1024,
      maxHeight: 1024,
      imageQuality: 72,
    );
  }

  Future<Map<String, Object?>> _analyse(Uint8List bytes, String locale) => switch (_mode) {
        VisionMode.lab => _repo.analyzeLabReport(imageBytes: bytes, locale: locale),
        VisionMode.paperRx => _repo.digitizePaperRx(imageBytes: bytes, locale: locale),
        VisionMode.medicineBox => _repo.scanMedicineBox(imageBytes: bytes, locale: locale),
      };

  Future<bool> _askConsent({required bool ar}) async =>
      await showDialog<bool>(
        context: context,
        builder: (BuildContext ctx) => AlertDialog(
          title: Text(ar ? 'قبل ما نحلّل الصورة' : 'Before we analyse the photo'),
          content: Text(
            ar
                ? 'الصورة بتتبعت زي ما هي لخدمة ذكاء اصطناعي خارجية ممكن تكون برّه مصر. لو اسمك أو رقمك القومي ظاهرين، غطّيهم وصوّر تاني. إحنا مش بنحفظ الصورة.'
                : 'The photo is sent as it is to an outside AI service, which may be outside Egypt. If your name or National ID is visible, cover it and take the photo again. We do not keep the photo.',
          ),
          actions: <Widget>[
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(ar ? 'لأ' : 'No')),
            FilledButton(
              key: const Key('vision-consent-accept'),
              onPressed: () => Navigator.pop(ctx, true),
              child: Text(ar ? 'موافق، حلّل الصورة' : 'I agree, analyse it'),
            ),
          ],
        ),
      ) ??
      false;

  Future<void> _capture(ImageSource source) async {
    if (_busy) return;
    final String locale = Localizations.localeOf(context).languageCode == 'en' ? 'en' : 'ar';
    setState(() {
      _error = null;
      _result = null;
    });
    final XFile? file;
    try {
      file = await _pick(source);
    } catch (e) {
      if (mounted) setState(() => _error = e);
      return;
    }
    if (file == null) return;
    setState(() => _busy = true);
    try {
      final Uint8List bytes = await file.readAsBytes();
      final ({bool valid, String? mimeType, String? reason}) check =
          SecurityGuards.validateVisionImage(bytes: bytes, fileName: file.name);
      if (!check.valid) {
        if (mounted) {
          setState(() {
            _error = StateError(
              check.reason == 'file_too_large'
                  ? (locale == 'ar' ? 'الصورة أكبر من 1.5 ميجا — جرّب صورة أصغر.' : 'Image exceeds 1.5 MB limit.')
                  : (locale == 'ar' ? 'ملف غير مدعوم — اختار صورة JPG أو PNG أو WebP.' : 'Unsupported image file.'),
            );
          });
        }
        return;
      }
      Map<String, Object?> out;
      try {
        out = await _analyse(bytes, locale);
      } on ApiException catch (e) {
        if (e.message != 'consent_required') rethrow;
        if (!mounted || !await _askConsent(ar: locale == 'ar')) return;
        await _repo.grantConsent('ai_vision');
        out = await _analyse(bytes, locale);
      }
      if (mounted) setState(() => _result = out);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      await deleteTempFileSafely(file.path);
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final ShColors c = context.shColors;
    final String hint = switch (_mode) {
      VisionMode.lab => ar ? 'حطّ ورقة التحليل جوّه الإطار وخلّي الإضاءة كويسة.' : 'Place the lab report inside the frame in good light.',
      VisionMode.paperRx => ar ? 'صوّر الروشتة كلها من فوق من غير ظل.' : 'Capture the whole prescription from above, no shadows.',
      VisionMode.medicineBox => ar ? 'وجّه الكاميرا على اسم الدواء والتركيز على العلبة.' : 'Point at the medicine name and strength on the box.',
    };
    return Scaffold(
      appBar: AppBar(title: Text(ar ? 'الماسح الذكي' : 'Smart scanner'), actions: const <Widget>[PageTools(guide: 'vision')]),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: ListView(
              padding: const EdgeInsetsDirectional.all(16),
              children: <Widget>[
                SmartVisionScanner(
                  mode: _mode,
                  onModeChanged: (VisionMode m) {
                    if (_busy) return;
                    setState(() {
                      _mode = m;
                      _result = null;
                      _error = null;
                    });
                  },
                  child: Center(
                    child: _busy
                        ? Column(
                            mainAxisSize: MainAxisSize.min,
                            children: <Widget>[
                              const SizedBox(width: 240, child: HoloLoader(shape: HoloShape.scan, rows: 1)),
                              const SizedBox(height: 12),
                              Text(ar ? 'بنحلّل الصورة…' : 'Analysing the photo…'),
                            ],
                          )
                        : Icon(_mode.icon, size: 72, color: c.mutedForeground.withValues(alpha: 0.35)),
                  ),
                ),
                const SizedBox(height: 14),
                Text(hint, style: Theme.of(context).textTheme.bodyLarge),
                const SizedBox(height: 16),
                FilledButton.icon(
                  key: const Key('vision-capture'),
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56)),
                  onPressed: _busy ? null : () => _capture(ImageSource.camera),
                  icon: const Icon(Icons.camera_alt_outlined),
                  label: Text(ar ? 'صوّر' : 'Capture'),
                ),
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  key: const Key('vision-gallery'),
                  style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                  onPressed: _busy ? null : () => _capture(ImageSource.gallery),
                  icon: const Icon(Icons.photo_library_outlined),
                  label: Text(ar ? 'اختار من المعرض' : 'Choose from gallery'),
                ),
                const SizedBox(height: 16),
                if (_error != null) ShProblemCard(error: _error!, onRetry: () => setState(() => _error = null)),
                if (_result != null) VisionResultView(mode: _mode, data: _result!, arabic: ar),
                const SizedBox(height: 8),
                Text(
                  ar
                      ? 'النتيجة للاستئناس فقط ومش بديل عن رأي الدكتور أو الصيدلي.'
                      : 'Results are informational only, not a substitute for your doctor or pharmacist.',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

List<String> _strings(Object? v) =>
    v is List ? v.whereType<String>().toList() : const <String>[];

/// Structured result cards for the three modes. Pure presentation over the API's JSON.
class VisionResultView extends StatelessWidget {
  const VisionResultView({super.key, required this.mode, required this.data, required this.arabic});

  final VisionMode mode;
  final Map<String, Object?> data;
  final bool arabic;

  @override
  Widget build(BuildContext context) {
    final List<Widget> cards = switch (mode) {
      VisionMode.medicineBox => _box(context),
      VisionMode.paperRx => _rx(context),
      VisionMode.lab => _lab(context),
    };
    final bool offline = data['provider'] == 'deterministic_fallback';
    return Column(
      key: const Key('vision-result'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        if (offline)
          Padding(
            padding: const EdgeInsetsDirectional.only(bottom: 10),
            child: ShStatusPill(
              label: arabic ? 'التحليل الذكي مش متاح دلوقتي' : 'Smart analysis unavailable right now',
              icon: Icons.cloud_off_outlined,
              tone: ShPillTone.warning,
            ),
          ),
        ...cards,
      ],
    );
  }

  Widget _alerts(BuildContext context, List<String> messages, ShPillTone tone, IconData icon) {
    if (messages.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsetsDirectional.only(bottom: 10),
      child: ShGlassCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            for (final String m in messages)
              Padding(
                padding: const EdgeInsetsDirectional.only(bottom: 6),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Icon(icon, color: tone == ShPillTone.danger ? context.shColors.danger : context.shColors.warning),
                    const SizedBox(width: 10),
                    Expanded(child: Text(m, style: Theme.of(context).textTheme.bodyLarge)),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }

  List<Widget> _box(BuildContext context) {
    final TextTheme t = Theme.of(context).textTheme;
    return <Widget>[
      _alerts(context, _strings(data['allergy_warnings']), ShPillTone.danger, Icons.warning_amber_rounded),
      _alerts(context, _strings(data['medication_warnings']), ShPillTone.warning, Icons.content_copy_outlined),
      ShGlassCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text('${data['detected_brand'] ?? ''}', style: t.titleLarge),
            if ('${data['detected_generic'] ?? ''}'.isNotEmpty) Text('${data['detected_generic']}', style: t.bodyMedium),
            const SizedBox(height: 8),
            Text('${data['usage_summary'] ?? ''}'),
            const SizedBox(height: 8),
            Row(children: <Widget>[
              const Icon(Icons.schedule, size: 18),
              const SizedBox(width: 6),
              Expanded(child: Text('${data['timing'] ?? ''}')),
            ]),
          ],
        ),
      ),
    ];
  }

  List<Widget> _rx(BuildContext context) {
    final TextTheme t = Theme.of(context).textTheme;
    final List<Object?> meds = data['medications'] is List ? (data['medications']! as List<Object?>) : const <Object?>[];
    return <Widget>[
      if (meds.isEmpty)
        ShGlassCard(child: Text('${data['notes'] ?? ''}'))
      else
        for (final Object? m in meds)
          if (m is Map)
            Padding(
              padding: const EdgeInsetsDirectional.only(bottom: 10),
              child: ShGlassCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text('${m['matched_generic_name'] ?? m['raw_name'] ?? ''}', style: t.titleMedium),
                    if (m['matched_drug_id'] != null)
                      Padding(
                        padding: const EdgeInsetsDirectional.only(top: 4),
                        child: ShStatusPill(
                          label: arabic ? 'متطابق مع قاعدة الأدوية' : 'Matched to drug database',
                          icon: Icons.verified_outlined,
                          tone: ShPillTone.success,
                        ),
                      ),
                    const SizedBox(height: 6),
                    Text(<String>[
                      if (m['dose'] != null) '${m['dose']}',
                      if (m['frequency'] != null) '${m['frequency']}',
                      if (m['duration_days'] != null) (arabic ? '${m['duration_days']} يوم' : '${m['duration_days']} days'),
                    ].join(' · ')),
                  ],
                ),
              ),
            ),
    ];
  }

  List<Widget> _lab(BuildContext context) {
    final TextTheme t = Theme.of(context).textTheme;
    final List<Object?> abnormal = data['abnormal_values'] is List ? (data['abnormal_values']! as List<Object?>) : const <Object?>[];
    final List<String> next = _strings(data['next_steps']);
    return <Widget>[
      ShGlassCard(child: Text('${data['summary'] ?? ''}', style: t.bodyLarge)),
      const SizedBox(height: 10),
      for (final Object? v in abnormal)
        if (v is Map)
          Padding(
            padding: const EdgeInsetsDirectional.only(bottom: 10),
            child: ShGlassCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: <Widget>[
                      Text('${v['test_name'] ?? ''}', style: t.titleMedium),
                      Text('${v['value'] ?? ''}'),
                      ShStatusPill(
                        label: _statusLabel('${v['status']}'),
                        icon: v['status'] == 'normal' ? Icons.check_circle_outline : Icons.priority_high,
                        tone: switch ('${v['status']}') {
                          'critical' => ShPillTone.danger,
                          'normal' => ShPillTone.success,
                          _ => ShPillTone.warning,
                        },
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text('${v['meaning'] ?? ''}'),
                ],
              ),
            ),
          ),
      if (next.isNotEmpty)
        ShGlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(arabic ? 'الخطوات الجاية' : 'Next steps', style: t.titleSmall),
              const SizedBox(height: 6),
              for (final String n in next) Text('• $n'),
            ],
          ),
        ),
    ];
  }

  String _statusLabel(String s) => switch (s) {
        'high' => arabic ? 'مرتفع' : 'High',
        'low' => arabic ? 'منخفض' : 'Low',
        'critical' => arabic ? 'حرج' : 'Critical',
        _ => arabic ? 'طبيعي' : 'Normal',
      };
}
