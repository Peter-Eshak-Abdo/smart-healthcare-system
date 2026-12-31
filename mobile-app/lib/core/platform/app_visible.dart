import 'package:flutter/widgets.dart';

/// Screens that ask the API again by themselves pause while nobody can see them.
bool get isAppVisible {
  final AppLifecycleState? state = WidgetsBinding.instance.lifecycleState;
  return state == null || state == AppLifecycleState.resumed || state == AppLifecycleState.inactive;
}
