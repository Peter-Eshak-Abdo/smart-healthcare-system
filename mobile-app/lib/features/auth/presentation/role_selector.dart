import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/motion_tokens.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../l10n/app_localizations.dart';
import 'medical_scene.dart';

String roleName(AppLocalizations l, String role) => switch (role) {
      'doctor' => l.authRolesDoctor,
      'pharmacist' => l.authRolesPharmacist,
      'paramedic' => l.authRolesParamedic,
      'admin' => l.authRolesAdmin,
      'secretary' => l.authRolesSecretary,
      'pharmacy_manager' => l.authRolesPharmacyManager,
      'pharmacy_staff' => l.authRolesPharmacyStaff,
      _ => l.authRolesPatient,
    };

/// The name of the app with the role that is signed in, such as “SmartHealth · Patient”.
String appTitle(AppLocalizations l, String? role) => role == null ? 'SmartHealth' : 'SmartHealth · ${roleName(l, role)}';

/// Prepares the screen. It never decides what the account may open.
class RoleSelector extends StatelessWidget {
  const RoleSelector({super.key, required this.role, required this.onPick});

  final String role;
  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    return Column(
      key: const Key('role-selector'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Text(l.authChooseRole, style: Theme.of(context).textTheme.titleSmall),
        const SizedBox(height: 8),
        LayoutBuilder(
          builder: (BuildContext context, BoxConstraints box) {
            const double gap = 6;
            final int perRow = box.maxWidth >= 360 ? 5 : 3;
            final double width = (box.maxWidth - gap * (perRow - 1)) / perRow;
            return Wrap(
              spacing: gap,
              runSpacing: gap,
              children: <Widget>[
                for (final MapEntry<String, IconData> r in roleIcons.entries)
                  Semantics(
                    button: true,
                    selected: r.key == role,
                    child: InkWell(
                      key: Key('login-role-${r.key}'),
                      borderRadius: BorderRadius.circular(ShRadii.md),
                      onTap: () => onPick(r.key),
                      child: AnimatedContainer(
                        duration: MotionTokens.normal,
                        width: width.floorToDouble(),
                        constraints: const BoxConstraints(minHeight: 66),
                        padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 8),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(ShRadii.md),
                          color: r.key == role ? roleLight(c, r.key).withValues(alpha: 0.16) : c.card,
                          border: Border.all(
                            color: r.key == role ? roleLight(c, r.key) : c.border,
                            width: r.key == role ? 2 : 1,
                          ),
                          boxShadow: <BoxShadow>[
                            if (r.key == role) BoxShadow(color: roleLight(c, r.key).withValues(alpha: 0.35), blurRadius: 16),
                          ],
                        ),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: <Widget>[
                            Icon(r.value, size: 22, color: r.key == role ? roleLight(c, r.key) : c.mutedForeground),
                            const SizedBox(height: 4),
                            FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Text(
                                roleName(l, r.key),
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: r.key == role ? c.foreground : c.mutedForeground,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
        const SizedBox(height: 6),
        Text(
          role == 'doctor' || role == 'admin' ? l.authStaffWeb : l.authRoleHint,
          style: Theme.of(context).textTheme.bodySmall,
        ),
      ],
    );
  }
}

/// Made-up people of this demo installation; the same list is public in info.md and AGENTS.md.
const Map<String, String> demoAccounts = <String, String>{
  'patient': 'mona.patient@smarthealth.eg',
  'doctor': 'karim.doctor@smarthealth.eg',
  'pharmacist': 'khaled.pharmacist@smarthealth.eg',
  'paramedic': 'tarek.paramedic@smarthealth.eg',
  'admin': 'admin@smarthealth.eg',
};
const String _demoPassword = 'SmartHealth@2026!';

class DemoAccounts extends StatelessWidget {
  const DemoAccounts({super.key, required this.onUse});

  final void Function(String role, String email, String password) onUse;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    return Material(
      type: MaterialType.transparency,
      child: ExpansionTile(
        key: const Key('demo-accounts'),
        leading: const Icon(Icons.science_outlined),
        title: Text(l.authDemo, style: Theme.of(context).textTheme.titleSmall),
        shape: const Border(),
        tilePadding: const EdgeInsets.symmetric(horizontal: 8),
        childrenPadding: const EdgeInsets.fromLTRB(8, 0, 8, 10),
        expandedCrossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(l.authDemoNote, style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: <Widget>[
              for (final MapEntry<String, String> d in demoAccounts.entries)
                ActionChip(
                  key: Key('demo-${d.key}'),
                  avatar: Icon(roleIcons[d.key]),
                  label: Text(roleName(l, d.key)),
                  tooltip: l.authDemoUse(roleName(l, d.key)),
                  onPressed: () => onUse(d.key, d.value, _demoPassword),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
