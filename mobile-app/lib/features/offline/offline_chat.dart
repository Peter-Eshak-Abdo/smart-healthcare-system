import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/offline/offline_assistant.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/sh_colors.dart';
import '../../core/voice/voice.dart';
import '../../core/widgets/holo_skeleton.dart';
import '../../core/widgets/sh_motion.dart';
import '../../l10n/app_localizations.dart';

/// A conversation with the assistant that lives in the app. It never uses the network.
class OfflineChat extends ConsumerStatefulWidget {
  const OfflineChat({super.key});

  @override
  ConsumerState<OfflineChat> createState() => _OfflineChatState();
}

class _OfflineChatState extends ConsumerState<OfflineChat> {
  final TextEditingController _text = TextEditingController();
  final List<(String, OfflineAnswer)> _said = <(String, OfflineAnswer)>[];

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  void _ask(OfflineAssistant assistant, String message) {
    if (message.trim().isEmpty) return;
    final OfflineAnswer a = assistant.answer(
      message,
      earlier: _said.map(((String, OfflineAnswer) s) => s.$1).toList(),
      locale: Localizations.localeOf(context).languageCode,
    );
    setState(() => _said.add((message.trim(), a)));
    _text.clear();
    ref.read(voiceProvider).alert(a.full);
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    return ref.watch(offlineAssistantProvider).when(
          loading: () => const HoloLoader(rows: 2),
          error: (_, _) => Text(l.hubAssistantFailed),
          data: (OfflineAssistant assistant) => Column(
            key: const Key('offline-chat'),
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              _Bubble(mine: false, child: Text(l.hubAssistantHello)),
              if (_said.isEmpty)
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: <Widget>[
                    for (final String idea in <String>[l.assistantIdea1, l.assistantIdea2, l.assistantIdea3])
                      ActionChip(label: Text(idea), onPressed: () => _ask(assistant, idea)),
                  ],
                ),
              for (final (String question, OfflineAnswer a) in _said) ...<Widget>[
                _Bubble(mine: true, child: Text(question)),
                ShStaggerIn(index: 0, child: _Bubble(mine: false, child: OfflineAnswerView(answer: a))),
              ],
              const SizedBox(height: 10),
              Row(
                children: <Widget>[
                  Expanded(
                    child: TextField(
                      key: const Key('offline-question'),
                      controller: _text,
                      maxLength: 500,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (String v) => _ask(assistant, v),
                      decoration: InputDecoration(hintText: l.hubAssistantPlaceholder, counterText: ''),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    key: const Key('offline-send'),
                    constraints: const BoxConstraints(minWidth: 52, minHeight: 52),
                    tooltip: l.hubAssistantSend,
                    onPressed: () => _ask(assistant, _text.text),
                    icon: const Icon(Icons.send_rounded),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(l.hubAssistantNote, style: TextStyle(color: c.mutedForeground, fontSize: 13)),
            ],
          ),
        );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.mine, required this.child});

  final bool mine;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    return Align(
      alignment: mine ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: mine ? c.primarySubtle : c.card.withValues(alpha: 0.9),
          borderRadius: BorderRadius.circular(ShRadii.lg),
          border: Border.all(color: c.border),
        ),
        child: DefaultTextStyle.merge(style: TextStyle(color: mine ? c.onPrimarySubtle : c.foreground), child: child),
      ),
    );
  }
}

class OfflineAnswerView extends StatelessWidget {
  const OfflineAnswerView({super.key, required this.answer});

  final OfflineAnswer answer;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final OfflineAnswer a = answer;
    final bool danger = a.kind == 'emergency';
    return Semantics(
      liveRegion: true,
      child: Column(
        key: Key('offline-answer-${a.kind}'),
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(a.text, style: TextStyle(fontWeight: danger ? FontWeight.w800 : FontWeight.w600, color: danger ? c.danger : null)),
          if (a.steps.isNotEmpty) ...<Widget>[
            const SizedBox(height: 8),
            Text(l.hubAssistantSteps, style: const TextStyle(fontWeight: FontWeight.w800)),
            for (final String s in a.steps)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Padding(padding: const EdgeInsets.only(top: 3), child: Icon(Icons.check_rounded, size: 18, color: c.success)),
                    const SizedBox(width: 6),
                    Expanded(child: Text(s)),
                  ],
                ),
              ),
          ],
          if (a.warn != null) ...<Widget>[
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(color: c.warningSurface, borderRadius: BorderRadius.circular(ShRadii.base)),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Icon(Icons.warning_amber_rounded, color: c.warning, semanticLabel: l.hubAssistantWarn),
                  const SizedBox(width: 8),
                  Expanded(child: Text(a.warn!)),
                ],
              ),
            ),
          ],
          if (danger) ...<Widget>[
            const SizedBox(height: 10),
            FilledButton.icon(
              key: const Key('offline-call'),
              style: FilledButton.styleFrom(backgroundColor: c.danger),
              onPressed: () => launchUrl(Uri(scheme: 'tel', path: a.crisis ? '08008880700' : '123')),
              icon: const Icon(Icons.call),
              label: Text(a.crisis ? l.hubAssistantHelpline : l.hubAssistantCall, textAlign: TextAlign.center),
            ),
          ],
        ],
      ),
    );
  }
}
