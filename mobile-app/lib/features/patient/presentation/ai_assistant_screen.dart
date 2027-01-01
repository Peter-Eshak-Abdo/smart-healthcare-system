
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/offline/offline_assistant.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/security/confirm_identity.dart';
import '../../../core/services/haptic_service.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/ai_orb.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../l10n/app_localizations.dart';
import '../data/patient_repository.dart';
import 'assistant_fallbacks.dart';
import '../../../core/network/uuid.dart';

class _ChatEntry {
  const _ChatEntry({
    required this.isUser,
    required this.text,
    this.specialty,
    this.redFlag = false,
    this.followUps = const <String>[],
    this.offline = false,
    this.evidence,
  });

  final bool isUser;
  final String text;
  final String? specialty;
  final bool redFlag;
  final List<String> followUps;

  /// Answered by the assistant in the app, without internet or AI.
  final bool offline;

  /// How sure the answer is and what it was checked against.
  final Map<String, Object?>? evidence;
}

class AiAssistantScreen extends ConsumerStatefulWidget {
  const AiAssistantScreen({super.key});

  @override
  ConsumerState<AiAssistantScreen> createState() => _AiAssistantScreenState();
}

class _AiAssistantScreenState extends ConsumerState<AiAssistantScreen> {
  final TextEditingController _inputCtrl = TextEditingController();
  final List<_ChatEntry> _messages = <_ChatEntry>[];
  String? _sessionId;
  bool _sending = false;
  bool _redFlagTakeover = false;

  PatientRepository get _repo => PatientRepository(
        api: ref.read(apiClientProvider),
        encryptedStorage: ref.read(encryptedStorageProvider),
      );

  @override
  void dispose() {
    _inputCtrl.dispose();
    super.dispose();
  }

  /// The assistant needs the patient's explicit consent once. Explain it, record it, continue.
  Future<bool> _askConsent() async {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final bool? ok = await showModalBottomSheet<bool>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (BuildContext ctx) => SafeArea(
        child: Padding(
          key: const Key('assistant-consent'),
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Icon(Icons.smart_toy_outlined, size: 40, color: ctx.shColors.primary),
              const SizedBox(height: 10),
              Text(l10n.assistantConsentTitle, textAlign: TextAlign.center, style: Theme.of(ctx).textTheme.titleLarge),
              const SizedBox(height: 10),
              Text(l10n.assistantConsentBody, style: const TextStyle(height: 1.6)),
              const SizedBox(height: 16),
              FilledButton(
                key: const Key('assistant-consent-accept'),
                onPressed: () => Navigator.of(ctx).pop(true),
                child: Text(l10n.assistantConsentAccept),
              ),
              TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(l10n.commonCancel)),
            ],
          ),
        ),
      ),
    );
    if (ok != true) return false;
    await _repo.grantConsent('ai_assistant');
    return true;
  }

  Future<void> _send() async {
    final String text = _inputCtrl.text.trim();
    if (text.isEmpty || _sending) return;

    // Local safety net: never send self-harm text to the AI. 0 tokens, works offline.
    if (detectSelfHarm(text)) {
      _inputCtrl.clear();
      await HapticService.heavy();
      final Map<String, Object?>? contact = await _trustedContact();
      if (!mounted) return;
      await Navigator.of(context).push<void>(
        MaterialPageRoute<void>(builder: (BuildContext _) => CalmCrisisScreen(trustedContact: contact)),
      );
      return;
    }

    _inputCtrl.clear();
    setState(() {
      _messages.add(_ChatEntry(isUser: true, text: text));
      _sending = true;
    });
    await _deliver(text);
  }

  Future<void> _deliver(String text, {bool afterConsent = false}) async {
    if (!_sending) setState(() => _sending = true);
    try {
      final String locale = ref.read(localeProvider).languageCode;
      _sessionId ??=
          (await _repo.createAssistantSession(locale))['session_id']?.toString();
      if (_sessionId == null) return;

      final Map<String, Object?> res = await _repo.sendAssistantMessage(
        sessionId: _sessionId!,
        text: text,
        clientMessageId: uuidV4(),
      );

      final Object? triageRaw = res['triage'];
      final bool isRedFlag = triageRaw is Map<Object?, Object?> &&
          triageRaw['red_flag'] == true;
      final Object? replyRaw = res['reply'];
      final String replyText = replyRaw is Map<Object?, Object?>
          ? (replyRaw['text']?.toString() ?? '')
          : '';
      final Object? specRaw = res['recommended_specialty'];
      String? specLabel;
      if (specRaw is Map<Object?, Object?>) {
        final Object? nameRaw = specRaw['name'];
        if (nameRaw is Map<Object?, Object?>) {
          specLabel = nameRaw[locale]?.toString() ?? nameRaw['en']?.toString();
        }
      }

      final List<String> followUps = res['follow_up_questions'] is List<Object?>
          ? (res['follow_up_questions']! as List<Object?>)
              .map((Object? e) => e?.toString() ?? '')
              .where((String s) => s.isNotEmpty)
              .toList()
          : const <String>[];

      if (isRedFlag) {
        await HapticService.heavy();
      }
      if (!mounted) return;
      setState(() {
        _redFlagTakeover = isRedFlag;
        _messages.add(
          _ChatEntry(
            isUser: false,
            text: replyText,
            specialty: specLabel,
            redFlag: isRedFlag,
            followUps: followUps,
            evidence: res['evidence'] is Map<Object?, Object?> ? jsonMap(res['evidence']) : null,
          ),
        );
      });
    } catch (e) {
      if (!mounted) return;
      final bool needsConsent = e is ApiException && e.message == 'consent_required';
      if (needsConsent && !afterConsent) {
        setState(() => _sending = false);
        try {
          if (await _askConsent()) {
            await _deliver(text, afterConsent: true);
            return;
          }
        } catch (err) {
          if (mounted) await showProblemSheet(context, err);
        }
        return;
      }
      if (isAiUnavailable(e) || (e is ApiException && e.statusCode == 429)) {
        // Third line of help after Gemini and Groq: the assistant that lives in the app.
        if (!await _answerHere(text)) await _manualSpecialty();
        return;
      }
      await showProblemSheet(context, e, onRetry: () => _deliver(text));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<bool> _answerHere(String text) async {
    final OfflineAssistant own;
    try {
      own = await ref.read(offlineAssistantProvider.future);
    } catch (_) {
      return false;
    }
    if (!mounted) return true;
    final OfflineAnswer a = own.answer(
      text,
      earlier: _messages.where((_ChatEntry m) => m.isUser).map((_ChatEntry m) => m.text).toList()..removeLast(),
      locale: ref.read(localeProvider).languageCode,
    );
    final bool danger = a.kind == 'emergency';
    if (danger) await HapticService.heavy();
    if (!mounted) return true;
    setState(() {
      _redFlagTakeover = danger;
      _messages.add(_ChatEntry(isUser: false, text: a.full, redFlag: danger, offline: true));
    });
    return true;
  }

  /// Highest-priority contact the patient allowed paramedics to see. Best-effort, never blocks the crisis screen.
  Future<Map<String, Object?>?> _trustedContact() async {
    try {
      final Map<String, Object?> res = await _repo.listEmergencyContacts().timeout(const Duration(seconds: 3));
      return pickTrustedContact(res['data']);
    } catch (_) {
      return null;
    }
  }

  /// The AI is down: let the patient pick the specialty themselves and show it like a normal recommendation.
  Future<void> _manualSpecialty() async {
    final ({String code, String ar, String en})? pick = await showSpecialtyPickerSheet(context);
    if (pick == null || !mounted) return;
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    setState(() {
      _messages.add(
        _ChatEntry(
          isUser: false,
          text: ar
              ? 'تمام. اخترت ${pick.ar}. احجز مع دكتور ${pick.ar} وقوله على الأعراض. ولو الحالة طارئة اتصل 123 فوراً.'
              : 'Okay, you chose ${pick.en}. Book a ${pick.en} visit and describe your symptoms. If it is an emergency, call 123 now.',
          specialty: ar ? pick.ar : pick.en,
        ),
      );
    });
  }

  Future<void> _call123() async {
    await launchUrl(Uri(scheme: 'tel', path: '123'));
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;

    if (_redFlagTakeover) {
      final ThemeData t = Theme.of(context);
      return Container(
        decoration: const BoxDecoration(
          gradient: RadialGradient(
            center: Alignment(0, -0.4),
            radius: 1.1,
            colors: <Color>[Color(0xFF5C0A06), Color(0xFF000000)],
          ),
        ),
        padding: const EdgeInsetsDirectional.all(24),
        child: SafeArea(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: <Widget>[
              const AiOrb(state: AiOrbState.emergency, size: 120),
              const SizedBox(height: 12),
              Text(
                l10n.emergencyTakeoverTitle,
                textAlign: TextAlign.center,
                style: ShFonts.displayStyle(
                  color: const Color(0xFFFF3B30),
                  size: 28,
                  weight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 16),
              if (_messages.isNotEmpty)
                Text(
                  _messages.last.text,
                  textAlign: TextAlign.center,
                  style: t.textTheme.bodyLarge?.copyWith(color: Colors.white),
                ),
              const SizedBox(height: 28),
              SizedBox(
                width: double.infinity,
                height: 68,
                child: FilledButton.icon(
                  style: FilledButton.styleFrom(
                    backgroundColor: const Color(0xFFFF3B30),
                    foregroundColor: Colors.black,
                    textStyle: ShFonts.displayStyle(size: 22, weight: FontWeight.w800),
                  ),
                  onPressed: _call123,
                  icon: const Icon(Icons.call, size: 28),
                  label: Text(l10n.emergencyCall123),
                ),
              ),
              const SizedBox(height: 12),
              TextButton(
                onPressed: () => setState(() => _redFlagTakeover = false),
                child: Text(
                  l10n.navCommonBack,
                  style: const TextStyle(color: Colors.white70),
                ),
              ),
            ],
          ),
        ),
      );
    }

    return Column(
      children: <Widget>[
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 8),
          child: Row(
            children: <Widget>[
              ValueListenableBuilder<TextEditingValue>(
                valueListenable: _inputCtrl,
                builder: (BuildContext context, TextEditingValue v, Widget? _) {
                  final bool advised =
                      _messages.isNotEmpty &&
                      !_messages.last.isUser &&
                      _messages.last.specialty != null;
                  return AiOrb(
                    state: _sending
                        ? AiOrbState.thinking
                        : v.text.isNotEmpty
                        ? AiOrbState.listening
                        : advised
                        ? AiOrbState.guidance
                        : AiOrbState.idle,
                    size: 52,
                  );
                },
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  l10n.assistantDisclaimer,
                  style: TextStyle(fontSize: 12, color: colors.mutedForeground),
                ),
              ),
            ],
          ),
        ),
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsetsDirectional.all(16),
            itemCount: _messages.length,
            itemBuilder: (BuildContext ctx, int idx) {
              final _ChatEntry m = _messages[idx];
              return Align(
                alignment: m.isUser
                    ? AlignmentDirectional.centerEnd
                    : AlignmentDirectional.centerStart,
                child: Container(
                  margin: const EdgeInsetsDirectional.only(bottom: 10),
                  padding: const EdgeInsetsDirectional.all(14),
                  decoration: BoxDecoration(
                    color: m.isUser
                        ? colors.primary
                        : colors.card.withValues(alpha: 0.85),
                    borderRadius: BorderRadiusDirectional.only(
                      topStart: const Radius.circular(20),
                      topEnd: const Radius.circular(20),
                      bottomStart: Radius.circular(m.isUser ? 20 : 6),
                      bottomEnd: Radius.circular(m.isUser ? 6 : 20),
                    ),
                    border: m.isUser
                        ? null
                        : Border.all(color: colors.ai.withValues(alpha: 0.25)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        m.text,
                        style: TextStyle(
                          color: m.isUser
                              ? colors.primaryForeground
                              : colors.foreground,
                        ),
                      ),
                      if (m.offline) ...<Widget>[
                        const SizedBox(height: 8),
                        Row(
                          key: const Key('assistant-offline'),
                          children: <Widget>[
                            Icon(Icons.cloud_off_outlined, size: 16, color: colors.mutedForeground),
                            const SizedBox(width: 6),
                            Expanded(
                              child: Text(
                                l10n.assistantOfflineNote,
                                style: TextStyle(fontSize: 12, color: colors.mutedForeground),
                              ),
                            ),
                          ],
                        ),
                      ],
                      if (m.specialty != null) ...<Widget>[
                        const SizedBox(height: 6),
                        Text(
                          '${l10n.assistantRecommendedSpecialty}: ${m.specialty}',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: colors.ai,
                          ),
                        ),
                      ],
                      if (m.evidence != null) Evidence(m.evidence!),
                      if (m.followUps.isNotEmpty) ...<Widget>[
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: m.followUps
                              .map(
                                (String q) => ActionChip(
                                  label: Text(q, style: const TextStyle(fontSize: 12)),
                                  onPressed: _sending
                                      ? null
                                      : () {
                                          _inputCtrl.text = q;
                                          _send();
                                        },
                                ),
                              )
                              .toList(),
                        ),
                      ],
                    ],
                  ),
                ),
              );
            },
          ),
        ),
        if (_messages.isEmpty)
          Padding(
            padding: const EdgeInsetsDirectional.fromSTEB(16, 0, 16, 8),
            child: Wrap(
              key: const Key('assistant-ideas'),
              spacing: 8,
              runSpacing: 8,
              children: (Localizations.localeOf(context).languageCode == 'ar'
                      ? const <String>[
                          'عندي صداع',
                          'ألم في المعدة',
                          'كحة وسخونية',
                          'دوخة ومش متركّز',
                          'وجع في الضهر',
                        ]
                      : const <String>[
                          'I have a headache',
                          'Stomach pain',
                          'Cough and fever',
                          'Feeling dizzy',
                          'Back pain',
                        ])
                  .map(
                    (String q) => ActionChip(
                      label: Text(q),
                      onPressed: _sending
                          ? null
                          : () {
                              _inputCtrl.text = q;
                              _send();
                            },
                    ),
                  )
                  .toList(),
            ),
          ),
        Padding(
          // The shell's floating tab bar overlays the body (extendBody), and Scaffold reports its
          // height through MediaQuery.padding — without this the input sat underneath the bar.
          padding: EdgeInsetsDirectional.fromSTEB(16, 4, 16, 16 + MediaQuery.paddingOf(context).bottom),
          child: Row(
            children: <Widget>[
              Expanded(
                child: TextField(
                  key: const Key('assistant-question'),
                  controller: _inputCtrl,
                  textInputAction: TextInputAction.send,
                  onSubmitted: (_) => _send(),
                  decoration: InputDecoration(
                    hintText: l10n.assistantPlaceholder,
                    contentPadding: const EdgeInsetsDirectional.symmetric(
                      horizontal: 20,
                      vertical: 14,
                    ),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(999),
                      borderSide: BorderSide.none,
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(999),
                      borderSide: BorderSide.none,
                    ),
                    focusedBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(999),
                      borderSide: BorderSide(color: colors.ring, width: 2),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 10),
              IconButton.filled(
                key: const Key('assistant-send'),
                tooltip: l10n.assistantSend,
                onPressed: _sending ? null : _send,
                icon: const Icon(Icons.arrow_upward_rounded),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Sources and confidence under an answer.
class Evidence extends StatelessWidget {
  const Evidence(this.evidence, {super.key});
  final Map<String, Object?> evidence;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final (String label, IconData icon, ShPillTone tone) = switch (evidence['confidence']) {
      'high' => (l.eviConfidenceHigh, Icons.verified_outlined, ShPillTone.success),
      'medium' => (l.eviConfidenceMedium, Icons.rule, ShPillTone.info),
      _ => (l.eviConfidenceLow, Icons.help_outline, ShPillTone.warning),
    };
    final List<Json> sources = jsonList(evidence['sources']);
    return Padding(
      key: const Key('evidence'),
      padding: const EdgeInsets.only(top: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          ShStatusPill(label: label, icon: icon, tone: tone),
          if (sources.isNotEmpty) ...<Widget>[
            const SizedBox(height: 6),
            Text(l.eviSources, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
            for (final Json s in sources)
              Text(
                '• ${switch (s['kind']) { 'drug' => l.eviKindDrug, 'interaction' => l.eviKindInteraction, 'triage' => l.eviKindTriage, _ => l.eviKindAlternative }}: ${s['title']}',
                style: TextStyle(fontSize: 12, color: context.shColors.mutedForeground),
              ),
          ],
        ],
      ),
    );
  }
}
