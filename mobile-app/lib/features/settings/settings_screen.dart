import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/brand/role_icon.dart';
import '../../core/prefs/preferences.dart';
import '../../core/providers/app_providers.dart';
import '../../core/pwa/install.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/motion_tokens.dart';
import '../../core/theme/sh_colors.dart';
import '../../core/voice/voice.dart';
import '../../core/widgets/home_or_back_button.dart';
import '../../core/widgets/page_tools.dart';
import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';

/// Everything about how the app looks, moves, speaks and reminds. Saved on the device and in the account.
class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  bool _mute = false;

  void _change(String key, Object? value) =>
      ref.read(preferencesProvider.notifier).change(<String, Object?>{key: value});

  void _notify(String key, Object? value) => _change('notify', <String, Object?>{key: value});

  Future<void> _pickTime(String key, String now) async {
    final List<int> at = now.split(':').map(int.parse).toList();
    final TimeOfDay? t = await showTimePicker(context: context, initialTime: TimeOfDay(hour: at[0], minute: at[1]));
    if (t == null) return;
    _notify('quiet', <String, Object?>{
      key: '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}',
    });
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final Preferences p = ref.watch(preferencesProvider);
    final String lang = ref.watch(localeProvider).languageCode;
    return Scaffold(
      key: const Key('settings-screen'),
      appBar: AppBar(
        leading: const HomeOrBackButton(),
        title: FittedBox(fit: BoxFit.scaleDown, child: Text(l.setTitle)),
        actions: const <Widget>[PageTools(guide: 'settings', settings: false)],
      ),
      body: ShAdaptiveBody(
        maxWidth: 720,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: <Widget>[
            Text(l.setSaved, style: TextStyle(color: c.mutedForeground)),
            const SizedBox(height: 12),
            _Group(
              key: const Key('set-presets'),
              icon: Icons.auto_awesome_outlined,
              title: l.setPresetsTitle,
              children: <Widget>[
                for (final (String id, IconData icon, String name, String about) in <(String, IconData, String, String)>[
                  ('standard', Icons.medical_services_outlined, l.setPresetsStandardName, l.setPresetsStandardAbout),
                  ('senior', Icons.elderly, l.setPresetsSeniorName, l.setPresetsSeniorAbout),
                  ('junior', Icons.child_care, l.setPresetsJuniorName, l.setPresetsJuniorAbout),
                ])
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: _Preset(
                      key: Key('preset-$id'),
                      icon: icon,
                      name: name,
                      about: about,
                      chosen: p.preset == id,
                      onTap: () => ref.read(preferencesProvider.notifier).choosePreset(id),
                    ),
                  ),
              ],
            ),
            _Group(
              key: const Key('set-font'),
              icon: Icons.format_size,
              title: l.setFontTitle,
              children: <Widget>[
                _Choices(
                  slot: 'font',
                  value: p.font,
                  options: <String, String>{
                    'small': l.setFontSmall,
                    'normal': l.setFontNormal,
                    'large': l.setFontLarge,
                    'xl': l.setFontXl,
                    'xxl': l.setFontXxl,
                  },
                  onPick: (String v) => _change('font', v),
                ),
                const SizedBox(height: 10),
                Text(l.setFontSample, style: Theme.of(context).textTheme.bodyLarge),
              ],
            ),
            _Group(
              key: const Key('set-theme'),
              icon: Icons.palette_outlined,
              title: l.setThemeTitle,
              children: <Widget>[
                _Choices(
                  slot: 'theme',
                  value: p.theme,
                  options: <String, String>{
                    'dark': l.setThemeDark,
                    'light': l.setThemeLight,
                    'system': l.setThemeSystem,
                    'sunlight': l.setThemeSunlight,
                    'emergency': l.setThemeEmergency,
                  },
                  onPick: (String v) => _change('theme', v),
                ),
              ],
            ),
            _Group(
              key: const Key('set-vision'),
              icon: Icons.visibility_outlined,
              title: l.setVisionTitle,
              children: <Widget>[
                _Choices(
                  slot: 'vision',
                  value: p.vision,
                  options: <String, String>{
                    'none': l.setVisionNone,
                    'deuteranopia': l.setVisionDeuteranopia,
                    'protanopia': l.setVisionProtanopia,
                    'tritanopia': l.setVisionTritanopia,
                  },
                  onPick: (String v) => _change('vision', v),
                ),
                const SizedBox(height: 10),
                // A different shape for each meaning: nobody has to rely on the colour.
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: <Widget>[
                    ShStatusPill(label: l.setVisionOk, icon: Icons.check_circle, tone: ShPillTone.success),
                    ShStatusPill(label: l.setVisionCare, icon: Icons.warning_amber_rounded, tone: ShPillTone.warning),
                    ShStatusPill(label: l.setVisionDanger, icon: Icons.dangerous_outlined, tone: ShPillTone.danger),
                  ],
                ),
              ],
            ),
            _Group(
              key: const Key('set-motion'),
              icon: Icons.animation,
              title: l.setMotionTitle,
              children: <Widget>[
                _Choices(
                  slot: 'motion',
                  value: p.motion,
                  options: <String, String>{
                    'full': l.setMotionFull,
                    'subtle': l.setMotionSubtle,
                    'reduced': l.setMotionReduced,
                  },
                  onPick: (String v) => _change('motion', v),
                ),
                _Toggle(slot: 'labels', label: l.setLabels, value: p.labels, onChanged: (bool v) => _change('labels', v)),
                _Toggle(slot: 'simple', label: l.setSimple, value: p.simple, onChanged: (bool v) => _change('simple', v)),
              ],
            ),
            _Group(
              key: const Key('set-language'),
              icon: Icons.translate,
              title: l.setLanguageTitle,
              children: <Widget>[
                _Choices(
                  slot: 'language',
                  value: lang,
                  options: <String, String>{'ar': l.setLanguageAr, 'en': l.setLanguageEn},
                  onPick: (String v) => ref.read(localeProvider.notifier).state = Locale(v),
                ),
              ],
            ),
            _Group(
              key: const Key('set-voice'),
              icon: Icons.record_voice_over_outlined,
              title: l.setVoiceTitle,
              children: <Widget>[
                _Toggle(
                  slot: 'auto-read',
                  label: l.setVoiceAuto,
                  value: p.autoRead,
                  onChanged: (bool v) => _change('voice', <String, Object?>{'autoRead': v}),
                ),
                Text(l.setVoiceRate),
                Row(
                  children: <Widget>[
                    Text(l.setVoiceSlow),
                    Expanded(
                      child: Slider(
                        key: const Key('set-rate'),
                        value: p.rate,
                        min: 0.5,
                        max: 1.5,
                        divisions: 20,
                        semanticFormatterCallback: (double v) => '${l.setVoiceRate} ${v.toStringAsFixed(2)}',
                        onChanged: (double v) =>
                            _change('voice', <String, Object?>{'rate': double.parse(v.toStringAsFixed(2))}),
                      ),
                    ),
                    Text(l.setVoiceFast),
                  ],
                ),
                OutlinedButton.icon(
                  key: const Key('set-voice-test'),
                  onPressed: () async {
                    final bool spoke = await ref.read(voiceProvider).speak(l.setVoiceSample);
                    if (mounted) setState(() => _mute = !spoke);
                  },
                  icon: const Icon(Icons.volume_up_outlined),
                  label: Text(l.setVoiceTest),
                ),
                if (_mute) Text(l.setVoiceNoneApp, style: TextStyle(color: c.warning)),
              ],
            ),
            _Group(
              key: const Key('set-notify'),
              icon: Icons.notifications_active_outlined,
              title: l.setNotifyTitle,
              children: <Widget>[
                _Toggle(
                  slot: 'medicines',
                  label: l.setNotifyMedicines,
                  value: p.medicines,
                  onChanged: (bool v) => _notify('medicines', v),
                ),
                _Toggle(
                  slot: 'visits',
                  label: l.setNotifyAppointments,
                  value: p.visits,
                  onChanged: (bool v) => _notify('visits', v),
                ),
                _Toggle(
                  slot: 'emergency',
                  label: l.setNotifyEmergency,
                  value: p.emergency,
                  onChanged: (bool v) => _notify('emergency', v),
                ),
                _Toggle(
                  slot: 'quiet',
                  label: l.setNotifyQuiet,
                  value: p.quiet,
                  onChanged: (bool v) => _notify('quiet', <String, Object?>{'on': v}),
                ),
                if (p.quiet)
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: <Widget>[
                      for (final (String key, String label, String time) in <(String, String, String)>[
                        ('from', l.setNotifyFrom, p.quietFrom),
                        ('to', l.setNotifyTo, p.quietTo),
                      ])
                        ActionChip(
                          key: Key('quiet-$key'),
                          avatar: const Icon(Icons.schedule),
                          label: Text('$label $time'),
                          onPressed: () => _pickTime(key, time),
                        ),
                    ],
                  ),
                const SizedBox(height: 6),
                Text(l.setNotifyQuietNote, style: Theme.of(context).textTheme.bodySmall),
              ],
            ),
            if (kIsWeb) const InstallCard(),
            if (canChangeLauncher)
              _Group(
                key: const Key('set-icon'),
                icon: Icons.app_shortcut,
                title: l.appIcon,
                children: <Widget>[
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(l.appIconHint),
                    value: launcherFollowsRole(ref.read(sharedPreferencesProvider)),
                    onChanged: (bool on) async {
                      await setLauncherFollowsRole(on, ref.read(sharedPreferencesProvider));
                      if (mounted) setState(() {});
                    },
                  ),
                ],
              ),
            TextButton.icon(
              key: const Key('set-reset'),
              onPressed: () => ref.read(preferencesProvider.notifier).change(const Preferences().toJson()),
              icon: const Icon(Icons.restart_alt),
              label: Text(l.setReset),
            ),
          ],
        ),
      ),
    );
  }
}

class _Group extends StatelessWidget {
  const _Group({super.key, required this.icon, required this.title, required this.children});

  final IconData icon;
  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: ShGlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Row(
                children: <Widget>[
                  Icon(icon, color: context.shColors.primary),
                  const SizedBox(width: 10),
                  Expanded(child: Text(title, style: Theme.of(context).textTheme.titleMedium)),
                ],
              ),
              const SizedBox(height: 12),
              ...children,
            ],
          ),
        ),
      );
}

class _Preset extends StatelessWidget {
  const _Preset({
    super.key,
    required this.icon,
    required this.name,
    required this.about,
    required this.chosen,
    required this.onTap,
  });

  final IconData icon;
  final String name;
  final String about;
  final bool chosen;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    return Semantics(
      button: true,
      selected: chosen,
      child: InkWell(
        borderRadius: BorderRadius.circular(ShRadii.md),
        onTap: onTap,
        child: AnimatedContainer(
          duration: MotionTokens.normal,
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: chosen ? c.primarySubtle : c.card,
            borderRadius: BorderRadius.circular(ShRadii.md),
            border: Border.all(color: chosen ? c.primary : c.border, width: chosen ? 2 : 1),
          ),
          child: Row(
            children: <Widget>[
              Icon(icon, size: 34, color: chosen ? c.onPrimarySubtle : c.mutedForeground),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(name, style: TextStyle(fontWeight: FontWeight.w800, color: chosen ? c.onPrimarySubtle : c.foreground)),
                    Text(about, style: TextStyle(color: chosen ? c.onPrimarySubtle : c.mutedForeground)),
                  ],
                ),
              ),
              if (chosen) Icon(Icons.check_circle, color: c.primary),
            ],
          ),
        ),
      ),
    );
  }
}

class _Choices extends StatelessWidget {
  const _Choices({required this.slot, required this.value, required this.options, required this.onPick});

  final String slot;
  final String value;
  final Map<String, String> options;
  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context) => Wrap(
        spacing: 8,
        runSpacing: 8,
        children: <Widget>[
          for (final MapEntry<String, String> o in options.entries)
            ChoiceChip(
              key: Key('$slot-${o.key}'),
              label: Text(o.value),
              selected: o.key == value,
              onSelected: (_) => onPick(o.key),
            ),
        ],
      );
}

class _Toggle extends StatelessWidget {
  const _Toggle({required this.slot, required this.label, required this.value, required this.onChanged});

  final String slot;
  final String label;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) => Material(
        type: MaterialType.transparency,
        child: SwitchListTile(
          key: Key('set-$slot'),
          contentPadding: EdgeInsets.zero,
          title: Text(label),
          value: value,
          onChanged: onChanged,
        ),
      );
}
