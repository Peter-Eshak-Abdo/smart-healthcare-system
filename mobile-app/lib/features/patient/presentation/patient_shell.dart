import 'package:material_ui/material_ui.dart';
import 'dart:ui' show ImageFilter;

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/theme/motion_tokens.dart';
import '../../../core/widgets/page_tools.dart';
import '../../../core/widgets/role_emblem.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../l10n/app_localizations.dart';
import '../../auth/presentation/sign_out_button.dart';
import '../../notifications/notification_bell.dart';
import 'ai_assistant_screen.dart';
import 'emergency_contacts_screen.dart';
import 'patient_history_screen.dart';
import 'patient_home_screen.dart';

class PatientShell extends ConsumerStatefulWidget {
  const PatientShell({super.key, required this.initialTab});

  final int initialTab;

  @override
  ConsumerState<PatientShell> createState() => _PatientShellState();
}

class _PatientShellState extends ConsumerState<PatientShell> {
  late int _index = widget.initialTab;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final Locale locale = ref.watch(localeProvider);

    const List<Widget> pages = <Widget>[
      PatientHomeScreen(),
      PatientHistoryScreen(),
      AiAssistantScreen(),
      EmergencyContactsScreen(),
    ];

    return Scaffold(
      extendBody: true,
      appBar: AppBar(
        leading: const RoleEmblem(),
        title: Text(l10n.appName),
        actions: <Widget>[
          const NotificationBell(),
          PageTools(key: ValueKey<int>(_index), guide: const <String>['home', 'history', 'assistant', 'profile'][_index]),
          if (MediaQuery.sizeOf(context).width >= 600)
            TextButton(
            onPressed: () {
              ref
                  .read(localeProvider.notifier)
                  .state = locale.languageCode == 'ar'
                  ? const Locale('en')
                  : const Locale('ar');
            },
            child: Text(l10n.navCommonLanguage),
          ),
          const SignOutButton(),
        ],
      ),
      body: LayoutBuilder(
        builder: (BuildContext context, BoxConstraints box) {
          final bool wide = box.maxWidth >= 840;
          final Widget content = ShAdaptiveBody(
            maxWidth: wide ? 820 : 640,
            // The new page comes in softly; the old one leaves at once, so nothing is there twice.
            child: TweenAnimationBuilder<double>(
              key: ValueKey<int>(_index),
              tween: Tween<double>(begin: MotionTokens.shouldReduceMotion(context) ? 1 : 0, end: 1),
              duration: MotionTokens.normal,
              curve: MotionTokens.springCurve,
              builder: (BuildContext context, double v, Widget? page) => Opacity(
                opacity: v,
                child: Transform.translate(offset: Offset(0, 14 * (1 - v)), child: page),
              ),
              child: pages[_index],
            ),
          );
          if (!wide) return content;
          return Row(
            children: <Widget>[
              NavigationRail(
                key: const Key('main-tabs'),
                selectedIndex: _index,
                labelType: NavigationRailLabelType.all,
                onDestinationSelected: (int next) =>
                    setState(() => _index = next),
                destinations: _destinations(l10n)
                    .map(
                      (NavigationDestination d) => NavigationRailDestination(
                        icon: d.icon,
                        selectedIcon: d.selectedIcon,
                        label: Text(d.label),
                      ),
                    )
                    .toList(),
              ),
              const VerticalDivider(width: 1),
              Expanded(child: content),
            ],
          );
        },
      ),
      bottomNavigationBar: MediaQuery.sizeOf(context).width >= 840
          ? null
          // Floating glass tab bar (UI-08 `.tabbar`): detached from the edges, blurred, rounded.
          : Padding(
              padding: const EdgeInsetsDirectional.fromSTEB(14, 0, 14, 10),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(28),
                child: BackdropFilter(
                  filter: ImageFilter.blur(sigmaX: 18, sigmaY: 18),
                  child: NavigationBar(
                    key: const Key('main-tabs'),
                    selectedIndex: _index,
                    onDestinationSelected: (int next) {
                      setState(() => _index = next);
                    },
                    destinations: _destinations(l10n),
                  ),
                ),
              ),
            ),
    );
  }

  List<NavigationDestination> _destinations(AppLocalizations l10n) =>
      <NavigationDestination>[
        NavigationDestination(
          icon: const Icon(Icons.home_outlined),
          selectedIcon: const Icon(Icons.home),
          label: l10n.tabHome,
        ),
        NavigationDestination(
          icon: const Icon(Icons.history_edu_outlined),
          selectedIcon: const Icon(Icons.history_edu),
          label: l10n.tabHistory,
        ),
        NavigationDestination(
          icon: const Icon(Icons.auto_awesome_outlined),
          selectedIcon: const Icon(Icons.auto_awesome),
          label: l10n.tabAssistant,
        ),
        NavigationDestination(
          icon: const Icon(Icons.person_outline),
          selectedIcon: const Icon(Icons.person),
          label: l10n.tabProfile,
        ),
      ];
}
