import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// The start of an app bar. A page opened from a notification or a reload has nothing to go back to,
/// so it offers the home page instead of leaving the person stuck.
class HomeOrBackButton extends StatelessWidget {
  const HomeOrBackButton({super.key, this.home = '/p/home'});

  final String home;

  @override
  Widget build(BuildContext context) {
    if (Navigator.of(context).canPop()) return const BackButton();
    return IconButton(
      key: const Key('go-home'),
      icon: const Icon(Icons.home_outlined),
      tooltip: MaterialLocalizations.of(context).backButtonTooltip,
      onPressed: () => context.go(home),
    );
  }
}
