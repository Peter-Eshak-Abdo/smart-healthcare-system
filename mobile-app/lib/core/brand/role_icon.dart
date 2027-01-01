import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../pwa/bridge_stub.dart' if (dart.library.js_interop) '../pwa/bridge_web.dart' as page;

const Set<String> rolesWithIcon = <String>{'patient', 'doctor', 'secretary', 'pharmacy_manager', 'pharmacy_staff', 'pharmacist', 'paramedic', 'admin'};

const String _roleSlot = 'sh-role';
const String _launcherSlot = 'sh-role-launcher';
const MethodChannel _phone = MethodChannel('smarthealth/icon');

/// The role that is signed in, for the emblem in the app; null shows the general one.
final ValueNotifier<String?> activeRole = ValueNotifier<String?>(null);

/// Android can show another picture on its home screen; other devices keep the general icon.
bool get canChangeLauncher => !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
bool launcherFollowsRole(SharedPreferences? p) => p?.getBool(_launcherSlot) ?? true;

/// At the start, before the account is known, the emblem of the last time is shown.
void restoreRole(SharedPreferences? p) {
  final String? last = p?.getString(_roleSlot);
  activeRole.value = rolesWithIcon.contains(last) ? last : null;
}

/// After a sign-in, and with null after a sign-out.
Future<void> showRole(String? role, SharedPreferences? p) async {
  final String? known = rolesWithIcon.contains(role) ? role : null;
  activeRole.value = known;
  page.showRoleIcon(known);
  await (known == null ? p?.remove(_roleSlot) : p?.setString(_roleSlot, known));
  await _launcher(launcherFollowsRole(p) ? known : null);
}

Future<void> setLauncherFollowsRole(bool on, SharedPreferences? p) async {
  await p?.setBool(_launcherSlot, on);
  await _launcher(on ? activeRole.value : null);
}

/// The phone changes its icon when the app goes to the background. A phone that refuses keeps the icon it has.
Future<void> _launcher(String? role) async {
  if (!canChangeLauncher) return;
  try {
    await _phone.invokeMethod<void>('role', role);
  } on PlatformException catch (_) {
  } on MissingPluginException catch (_) {}
}
