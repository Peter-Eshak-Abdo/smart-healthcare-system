/// Installing as an app exists only in browsers.
String installState() => 'none';
Future<bool> askInstall() async => false;
void chime() {}

void showRoleIcon(String? role) {}
