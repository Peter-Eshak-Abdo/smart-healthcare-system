import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import 'sh_logo.dart';

/// The emblem of the role at the start of a home page. It opens "my details".
class RoleEmblem extends StatelessWidget {
  const RoleEmblem({super.key});

  @override
  Widget build(BuildContext context) => IconButton(
        key: const Key('role-emblem'),
        tooltip: AppLocalizations.of(context).homeActProfile,
        onPressed: () => context.push('/me'),
        icon: const ShLogoMark(size: 30),
      );
}
