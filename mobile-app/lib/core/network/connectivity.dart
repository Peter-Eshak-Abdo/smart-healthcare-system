import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

bool _isOnline(List<ConnectivityResult> r) =>
    r.isNotEmpty &&
    r.any((ConnectivityResult c) => c != ConnectivityResult.none);

/// `true` while the device has a network connection. Defaults to online when the platform
/// plugin is unavailable (e.g. widget tests) so the UI never blocks on a missing plugin.
final onlineProvider = StreamProvider<bool>((Ref ref) async* {
  final Connectivity connectivity = Connectivity();
  try {
    yield _isOnline(await connectivity.checkConnectivity());
  } catch (_) {
    yield true;
    return;
  }
  try {
    yield* connectivity.onConnectivityChanged.map(_isOnline).distinct();
  } catch (_) {
    // keep the last known value
  }
});
