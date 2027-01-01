import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/platform/call.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/motion_tokens.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/sh_motion.dart';

/// National mental-health helpline (Egypt, General Secretariat of Mental Health). Kept in one place so
/// it is easy to verify/replace; the screen also always offers the 123 ambulance line.
/// NOTE: product/clinical owners must confirm this number before each release.
const String kMentalHealthHotline = '08008880700';
const String kAmbulanceNumber = '123';

/// Specialties offered when the AI triage is unavailable. `code` matches the backend specialty codes.
const List<({String code, String ar, String en})> kManualSpecialties = <({String code, String ar, String en})>[
  (code: 'internal_medicine', ar: 'باطنة عامة', en: 'General internal medicine'),
  (code: 'neurology', ar: 'مخ وأعصاب', en: 'Neurology'),
  (code: 'cardiology', ar: 'قلب وأوعية دموية', en: 'Cardiology'),
  (code: 'dermatology', ar: 'جلدية', en: 'Dermatology'),
  (code: 'pediatrics', ar: 'أطفال', en: 'Pediatrics'),
  (code: 'orthopedics', ar: 'عظام', en: 'Orthopedics'),
  (code: 'obgyn', ar: 'نسا وتوليد', en: 'Obstetrics & gynecology'),
];

String _normalize(String input) {
  String s = input.toLowerCase();
  s = s.replaceAll(RegExp('[ً-ٰٟـ]'), ''); // diacritics + tatweel
  s = s.replaceAll(RegExp('[أإآ]'), 'ا'); // أ إ آ -> ا
  s = s.replaceAll('ى', 'ي'); // ى -> ي
  s = s.replaceAll('ة', 'ه'); // ة -> ه
  s = s.replaceAll(RegExp("['’‘`]"), ''); // don't -> dont, so contractions match
  s = s.replaceAll(RegExp(r'[^\p{L}\p{N}\s]', unicode: true), ' ');
  return s.replaceAll(RegExp(r'\s+'), ' ').trim();
}

// Normalised (see [_normalize]) phrases. Whole-phrase matching keeps "death of a relative" etc. out.
const List<String> _crisisPhrases = <String>[
  'هنتحر', 'هانتحر', 'انتحر', 'الانتحار', 'افكر في الانتحار',
  'اقتل نفسي', 'اقتل نفسى', 'اموت نفسي', 'ازاي اموت', 'اخلص من حياتي', 'انهي حياتي', 'انهى حياتي',
  'مش عايز اعيش', 'مش عايزه اعيش', 'مش عاوز اعيش', 'مش عاوزه اعيش', 'تعبت من الحياه', 'مبقاش عندي سبب اعيش',
  'اوذي نفسي', 'اؤذي نفسي', 'اجرح نفسي', 'ايذاء نفسي', 'اذي نفسي',
  'kill myself', 'suicide', 'suicidal', 'end my life', 'dont want to live', 'want to die',
  'hurt myself', 'self harm', 'selfharm', 'no reason to live',
];

// "I want to die" — matched separately so "مش عايز اموت" (I do NOT want to die) does not trigger it.
final RegExp _wantToDie = RegExp(r'(عايز|عايزه|عاوز|عاوزه|نفسي)\s+اموت');

/// Local, offline self-harm check. Runs BEFORE any network call so it costs 0 AI tokens, and the text
/// is never sent anywhere when it matches. Deliberately sensitive: a false alarm only shows a kind
/// screen, a miss could cost a life.
bool detectSelfHarm(String text) {
  final String s = _normalize(text);
  if (s.isEmpty) return false;
  for (final String p in _crisisPhrases) {
    if (s.contains(_normalize(p))) return true;
  }
  for (final RegExpMatch m in _wantToDie.allMatches(s)) {
    final String before = s.substring(0, m.start).trimRight();
    final bool negated = before.endsWith('مش') || before.endsWith('ما') || before.endsWith('لا');
    if (!negated) return true;
  }
  return false;
}

/// True when the failure means "the AI service itself is unavailable" (so we offer manual specialty
/// choice) rather than a consent/validation/auth problem the user can fix.
bool isAiUnavailable(Object error) {
  if (error is ApiException) {
    if (error.isOffline) return true;
    if (error.statusCode >= 500) return true;
    return error.code == 'AI_SERVICE_UNAVAILABLE' || error.code == 'AI_TIMEOUT';
  }
  return false;
}

/// Picks the highest-priority emergency contact from the `GET /v1/patients/me/emergency-contacts`
/// `data` list and maps the API's `full_name` to the `name` the crisis screen reads.
Map<String, Object?>? pickTrustedContact(Object? rawList) {
  if (rawList is! List) return null;
  final List<Map<Object?, Object?>> contacts = rawList.whereType<Map<Object?, Object?>>().toList()
    ..sort((Map<Object?, Object?> a, Map<Object?, Object?> b) =>
        ((a['priority'] as num?) ?? 9).compareTo((b['priority'] as num?) ?? 9));
  if (contacts.isEmpty) return null;
  final Map<Object?, Object?> first = contacts.first;
  final Object? phone = first['phone'];
  if (phone == null || '$phone'.isEmpty) return null;
  return <String, Object?>{'name': first['full_name'] ?? first['name'], 'phone': phone};
}

/// "اختار التخصص بنفسك": returns the chosen specialty (or null if dismissed).
Future<({String code, String ar, String en})?> showSpecialtyPickerSheet(BuildContext context) {
  return showShSheet<({String code, String ar, String en})>(
    context,
    builder: (BuildContext ctx) {
      final bool ar = Localizations.localeOf(ctx).languageCode == 'ar';
      final ShColors c = ctx.shColors;
      return SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsetsDirectional.fromSTEB(20, 0, 20, 20),
          child: Column(
            key: const Key('specialty-sheet'),
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Icon(Icons.cloud_off_outlined, size: 36, color: c.warning),
              const SizedBox(height: 8),
              Text(
                ar ? 'اختار التخصص بنفسك' : 'Choose the specialty yourself',
                textAlign: TextAlign.center,
                style: Theme.of(ctx).textTheme.titleLarge,
              ),
              const SizedBox(height: 6),
              Text(
                ar
                    ? 'المساعد الذكي مش متاح دلوقتي. اختار التخصص الأقرب لحالتك وهنوجّهك.'
                    : 'The AI assistant is unavailable right now. Pick the closest specialty and we will guide you.',
                textAlign: TextAlign.center,
                style: Theme.of(ctx).textTheme.bodyMedium?.copyWith(color: c.mutedForeground),
              ),
              const SizedBox(height: 14),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                alignment: WrapAlignment.center,
                children: <Widget>[
                  for (final ({String code, String ar, String en}) s in kManualSpecialties)
                    ActionChip(
                      key: Key('specialty-${s.code}'),
                      label: Text(ar ? s.ar : s.en),
                      materialTapTargetSize: MaterialTapTargetSize.padded,
                      onPressed: () => Navigator.of(ctx).pop(s),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              TextButton.icon(
                onPressed: () => callNumber(context, kAmbulanceNumber),
                icon: const Icon(Icons.call),
                label: Text(ar ? 'حالة طارئة؟ اتصل 123' : 'Emergency? Call 123'),
              ),
            ],
          ),
        ),
      );
    },
  );
}

/// "إحنا معاك" — the calm screen shown when the user's message suggests self-harm. No AI is involved:
/// detection is local, the message is not sent anywhere, and every action is a human lifeline.
class CalmCrisisScreen extends StatefulWidget {
  const CalmCrisisScreen({super.key, this.trustedContact, this.launcher});

  /// Highest-priority paramedic-visible contact, if the patient has one (`{name, phone}`).
  final Map<String, Object?>? trustedContact;

  /// Test seam for `tel:` / `sms:` launches.
  final Future<bool> Function(Uri uri)? launcher;

  @override
  State<CalmCrisisScreen> createState() => _CalmCrisisScreenState();
}

class _CalmCrisisScreenState extends State<CalmCrisisScreen> with SingleTickerProviderStateMixin {
  late final AnimationController _breath = AnimationController(vsync: this, duration: const Duration(seconds: 5));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MotionTokens.shouldReduceMotion(context)) {
      _breath.stop();
      _breath.value = 0.5;
    } else if (!_breath.isAnimating) {
      _breath.repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _breath.dispose();
    super.dispose();
  }

  Future<void> _launch(Uri uri) async {
    final Future<bool> Function(Uri)? l = widget.launcher;
    if (l != null) {
      await l(uri);
    } else if (uri.scheme == 'tel') {
      await callNumber(context, uri.path);
    } else {
      await launchUrl(uri);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final ShColors c = context.shColors;
    final TextTheme t = Theme.of(context).textTheme;
    final Map<String, Object?>? contact = widget.trustedContact;
    final String? phone = contact?['phone']?.toString();

    return Scaffold(
      key: const Key('calm-crisis'),
      appBar: AppBar(
        automaticallyImplyLeading: false,
        title: Text(ar ? 'إحنا معاك' : 'We are with you'),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: ListView(
              padding: const EdgeInsetsDirectional.all(20),
              children: <Widget>[
                const SizedBox(height: 8),
                Center(
                  child: AnimatedBuilder(
                    animation: _breath,
                    builder: (BuildContext context, Widget? _) => Container(
                      width: 96 + 28 * _breath.value,
                      height: 96 + 28 * _breath.value,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: RadialGradient(colors: <Color>[c.primary.withValues(alpha: 0.55), c.primary.withValues(alpha: 0.08)]),
                      ),
                      child: Icon(Icons.favorite_rounded, color: c.foreground, size: 40),
                    ),
                  ),
                ),
                const SizedBox(height: 20),
                Text(
                  ar ? 'إحنا معاك. إنت مش لوحدك.' : 'We are with you. You are not alone.',
                  textAlign: TextAlign.center,
                  style: t.headlineSmall?.copyWith(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 10),
                Text(
                  ar
                      ? 'اللي بتمر بيه صعب، وإنك قلت كلامك ده خطوة شجاعة. في ناس تقدر تسمعك دلوقتي.'
                      : 'What you are going through is hard, and saying it out loud took courage. There are people who can listen right now.',
                  textAlign: TextAlign.center,
                  style: t.bodyLarge?.copyWith(height: 1.7),
                ),
                const SizedBox(height: 22),
                FilledButton.icon(
                  key: const Key('crisis-hotline'),
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(60)),
                  onPressed: () => _launch(Uri(scheme: 'tel', path: kMentalHealthHotline)),
                  icon: const Icon(Icons.support_agent),
                  label: Text(ar ? 'كلّم خط الصحة النفسية' : 'Call the mental-health line'),
                ),
                const SizedBox(height: 10),
                FilledButton.icon(
                  key: const Key('crisis-123'),
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(60), backgroundColor: c.danger, foregroundColor: c.primaryForeground),
                  onPressed: () => _launch(Uri(scheme: 'tel', path: kAmbulanceNumber)),
                  icon: const Icon(Icons.local_hospital),
                  label: Text(ar ? 'اتصل بالإسعاف 123' : 'Call ambulance 123'),
                ),
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  key: const Key('crisis-trusted'),
                  style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(56)),
                  onPressed: phone == null
                      ? null
                      : () => _launch(Uri(
                            scheme: 'sms',
                            path: phone,
                            queryParameters: <String, String>{
                              'body': ar
                                  ? 'محتاج أتكلم معاك دلوقتي. ممكن تكلمني؟'
                                  : 'I need to talk to you right now. Can you call me?',
                            },
                          )),
                  icon: const Icon(Icons.sms_outlined),
                  label: Text(
                    phone == null
                        ? (ar ? 'ضيف شخص قريب منك في جهات الاتصال' : 'Add a trusted contact first')
                        : (ar ? 'ابعت لـ ${contact?['name'] ?? 'شخص قريب منك'}' : 'Message ${contact?['name'] ?? 'someone close'}'),
                  ),
                ),
                const SizedBox(height: 10),
                TextButton(
                  key: const Key('crisis-continue'),
                  onPressed: () => Navigator.of(context).pop(),
                  child: Text(ar ? 'عايز/ة أكمّل كلام' : 'I want to keep talking'),
                ),
                const SizedBox(height: 14),
                Text(
                  ar
                      ? 'الرسالة دي اتعالجت على جهازك بس ومتبعتتش لأي ذكاء اصطناعي.'
                      : 'This message was handled on your device only and was not sent to any AI.',
                  textAlign: TextAlign.center,
                  style: t.bodySmall?.copyWith(color: c.mutedForeground),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
