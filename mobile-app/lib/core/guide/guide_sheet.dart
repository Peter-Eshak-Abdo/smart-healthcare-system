import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:video_player/video_player.dart';

import '../../l10n/app_localizations.dart';
import '../network/connectivity.dart';
import '../prefs/preferences.dart';
import '../theme/app_theme.dart';
import '../theme/sh_colors.dart';
import '../voice/voice.dart';
import '../widgets/holo_skeleton.dart';
import '../widgets/sh_motion.dart';
import 'guide_tour.dart';
import 'guides.dart';

/// The films are on the patient site: in the app file they would double the download.
const String _site = String.fromEnvironment(
  'PATIENT_SITE_URL',
  defaultValue: 'https://smart-healthcare-system-cce19.web.app',
);

Future<void> openGuide(BuildContext context, WidgetRef ref, String id) async {
  final Guide? guide = (await ref.read(guidesProvider.future))[id];
  if (guide == null || !context.mounted) return;
  final bool? tour = await showShSheet<bool>(context, builder: (_) => GuideSheet(guide: guide));
  if (tour == true && context.mounted) showTour(context, guide);
}

/// The guide of one page: words, a picture with numbers, a film, a voice, and a walk on the page itself.
class GuideSheet extends ConsumerStatefulWidget {
  const GuideSheet({super.key, required this.guide});

  final Guide guide;

  @override
  ConsumerState<GuideSheet> createState() => _GuideSheetState();
}

class _GuideSheetState extends ConsumerState<GuideSheet> {
  late final Voice _voice = ref.read(voiceProvider);
  bool _mute = false;

  String get _lang => Localizations.localeOf(context).languageCode;

  @override
  void initState() {
    super.initState();
    if (ref.read(preferencesProvider).autoRead) {
      WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? _listen() : null);
    }
  }

  @override
  void dispose() {
    unawaited(_voice.stop());
    super.dispose();
  }

  Future<void> _listen() async {
    if (_voice.reading.value != null) return _voice.stop();
    final bool spoke = await _voice.speak(widget.guide.spoken(_lang));
    if (!spoke && mounted) setState(() => _mute = true);
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final TextTheme text = Theme.of(context).textTheme;
    final ShColors c = context.shColors;
    final Guide g = widget.guide;
    final String lang = _lang;
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.85,
      maxChildSize: 0.95,
      builder: (BuildContext context, ScrollController scroll) => ListView(
        key: const Key('guide-sheet'),
        controller: scroll,
        padding: const EdgeInsetsDirectional.fromSTEB(20, 0, 20, 28),
        children: <Widget>[
          Text(l.guideTitle(g.title[lang]!), style: text.titleLarge),
          const SizedBox(height: 8),
          Text(g.intro[lang]!, style: text.bodyLarge),
          const SizedBox(height: 14),
          FilledButton.icon(
            key: const Key('guide-tour'),
            onPressed: () => Navigator.pop(context, true),
            icon: const Icon(Icons.directions_walk),
            label: Text(l.guideTour, textAlign: TextAlign.center),
          ),
          const SizedBox(height: 8),
          ValueListenableBuilder<String?>(
            valueListenable: _voice.reading,
            builder: (BuildContext context, String? reading, _) => OutlinedButton.icon(
              key: const Key('guide-listen'),
              onPressed: _listen,
              icon: Icon(reading == null ? Icons.volume_up_outlined : Icons.stop_circle_outlined),
              label: Text(reading == null ? l.guideListen : l.guideStop),
            ),
          ),
          if (_mute) Text(l.setVoiceNoneApp, style: TextStyle(color: c.mutedForeground)),
          const SizedBox(height: 18),
          Text(l.guideSteps, style: text.titleMedium),
          const SizedBox(height: 8),
          for (final (int i, GuideStep s) in g.steps.indexed)
            ShStaggerIn(
              index: i,
              child: Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(ShRadii.md),
                  border: Border.all(color: c.border),
                ),
                child: _StepLine(n: i + 1, text: s.text[lang]!),
              ),
            ),
          const SizedBox(height: 8),
          _Picture(guide: g, lang: lang),
          _Film(guide: g, lang: lang),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: c.dangerSurface, borderRadius: BorderRadius.circular(ShRadii.base)),
            child: Row(
              children: <Widget>[
                Icon(Icons.phone_in_talk_outlined, color: c.danger),
                const SizedBox(width: 10),
                Expanded(child: Text(l.guideHelp, style: TextStyle(color: c.danger, fontWeight: FontWeight.w700))),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _StepLine extends StatelessWidget {
  const _StepLine({required this.n, required this.text});

  final int n;
  final String text;

  @override
  Widget build(BuildContext context) => Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          CircleAvatar(
            radius: 17,
            backgroundColor: context.shColors.primary,
            foregroundColor: context.shColors.primaryForeground,
            child: Text('$n', textScaler: TextScaler.noScaling, style: const TextStyle(fontWeight: FontWeight.w800)),
          ),
          const SizedBox(width: 12),
          Expanded(child: Padding(padding: const EdgeInsets.only(top: 4), child: Text(text))),
        ],
      );
}

String _image(Guide g, String lang) => 'assets/guides/images/${g.id}.$lang.webp';

class _Picture extends StatelessWidget {
  const _Picture({required this.guide, required this.lang});

  final Guide guide;
  final String lang;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    return Image.asset(
      _image(guide, lang),
      errorBuilder: (_, _, _) => const SizedBox.shrink(),
      semanticLabel: l.guidePictureAlt(guide.title[lang]!),
      frameBuilder: (BuildContext context, Widget image, _, _) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(l.guidePicture, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          InkWell(
            key: const Key('guide-picture'),
            onTap: () => showDialog<void>(
              context: context,
              builder: (BuildContext ctx) => Dialog.fullscreen(
                child: Stack(
                  children: <Widget>[
                    Positioned.fill(child: InteractiveViewer(maxScale: 5, child: Center(child: Image.asset(_image(guide, lang))))),
                    PositionedDirectional(
                      top: 8,
                      end: 8,
                      child: SafeArea(
                        child: IconButton.filledTonal(
                          tooltip: l.guideClose,
                          onPressed: () => Navigator.pop(ctx),
                          icon: const Icon(Icons.close),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            child: ClipRRect(borderRadius: BorderRadius.circular(ShRadii.md), child: image),
          ),
          const SizedBox(height: 16),
        ],
      ),
    );
  }
}

/// A short silent film. Without internet, or when it cannot play, the steps move past instead.
class _Film extends ConsumerStatefulWidget {
  const _Film({required this.guide, required this.lang});

  final Guide guide;
  final String lang;

  @override
  ConsumerState<_Film> createState() => _FilmState();
}

class _FilmState extends ConsumerState<_Film> {
  VideoPlayerController? _player;
  bool _starting = false;
  bool _failed = false;

  @override
  void dispose() {
    unawaited(_player?.dispose());
    super.dispose();
  }

  Future<void> _play() async {
    final VideoPlayerController? ready = _player;
    if (ready != null) {
      await (ready.value.isPlaying ? ready.pause() : ready.play());
      if (mounted) setState(() {});
      return;
    }
    setState(() => _starting = true);
    final String file = 'guides/videos/${widget.guide.id}.${widget.lang}.webm';
    final VideoPlayerController player =
        VideoPlayerController.networkUrl(kIsWeb ? Uri.base.resolve('/$file') : Uri.parse('$_site/$file'));
    try {
      await player.initialize().timeout(const Duration(seconds: 12));
      if (!mounted) {
        await player.dispose();
        return;
      }
      await player.setVolume(0);
      await player.setLooping(true);
      await player.play();
      setState(() => _player = player);
    } catch (_) {
      unawaited(player.dispose());
      if (mounted) setState(() => _failed = true);
    } finally {
      if (mounted) setState(() => _starting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final VideoPlayerController? player = _player;
    final bool storyboard = _failed || ref.watch(onlineProvider).value == false;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Text(storyboard ? l.guidePlaying : l.guideVideo, style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 8),
        if (storyboard)
          _Storyboard(guide: widget.guide, lang: widget.lang)
        else
          Semantics(
            button: true,
            label: l.guideVideo,
            child: GestureDetector(
              key: const Key('guide-video'),
              onTap: _starting ? null : _play,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(ShRadii.md),
                child: AspectRatio(
                  aspectRatio: player?.value.aspectRatio ?? 16 / 10,
                  child: ColoredBox(
                    color: context.shColors.sunk,
                    child: Stack(
                      alignment: Alignment.center,
                      children: <Widget>[
                        if (player != null) Positioned.fill(child: VideoPlayer(player)),
                        if (_starting)
                          const Beat(size: 40)
                        else if (!(player?.value.isPlaying ?? false))
                          Icon(Icons.play_circle_fill_rounded, size: 72, color: context.shColors.primary),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _Storyboard extends StatefulWidget {
  const _Storyboard({required this.guide, required this.lang});

  final Guide guide;
  final String lang;

  @override
  State<_Storyboard> createState() => _StoryboardState();
}

class _StoryboardState extends State<_Storyboard> {
  int _at = 0;
  late final Timer _timer = Timer.periodic(
    const Duration(seconds: 4),
    (_) => setState(() => _at = (_at + 1) % widget.guide.steps.length),
  );

  @override
  void initState() {
    super.initState();
    _timer; // starts it
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Container(
        key: const Key('guide-storyboard'),
        constraints: const BoxConstraints(minHeight: 130),
        padding: const EdgeInsets.all(18),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(ShRadii.md),
          border: Border.all(color: context.shColors.border),
        ),
        child: AnimatedSwitcher(
          duration: const Duration(milliseconds: 450),
          child: KeyedSubtree(
            key: ValueKey<int>(_at),
            child: _StepLine(n: _at + 1, text: widget.guide.steps[_at].text[widget.lang]!),
          ),
        ),
      );
}
