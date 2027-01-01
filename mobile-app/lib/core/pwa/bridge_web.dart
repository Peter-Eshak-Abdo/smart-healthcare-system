import 'dart:js_interop';

@JS('shInstall')
external _Install? get _install;

extension type _Install._(JSObject _) implements JSObject {
  external String state();
  external JSPromise<JSBoolean> ask();
}

/// `ready` (the browser can install now), `ios` (by hand, from the share menu) or `none`. See `web/boot.js`.
String installState() => _install?.state() ?? 'none';

Future<bool> askInstall() async => (await _install?.ask().toDart)?.toDart ?? false;

@JS('shChime')
external JSFunction? get _chime;

/// The system sounds of Flutter are silent in browsers.
void chime() => _chime?.callAsFunction();

@JS('shRole')
external JSFunction? get _role;

/// The icon of the browser tab, and the picture that shows while the app starts next time.
void showRoleIcon(String? role) => _role?.callAsFunction(null, role?.toJS);
