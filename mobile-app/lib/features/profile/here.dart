import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';

typedef AskPlace = Future<(double, double)?> Function();

/// Where the device is now; null when that is not allowed or not known. It asks for permission the first time.
final hereProvider = Provider<AskPlace>((Ref ref) => _askDevice);

Future<(double, double)?> _askDevice() async {
  try {
    LocationPermission allowed = await Geolocator.checkPermission();
    if (allowed == LocationPermission.denied) allowed = await Geolocator.requestPermission();
    if (allowed == LocationPermission.denied || allowed == LocationPermission.deniedForever) return null;
    final Position p = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 12)),
    );
    return (p.latitude, p.longitude);
  } catch (_) {
    return null; // switched off, too slow, or a device without it
  }
}

bool inEgypt(double lat, double lng) => lat >= 21.5 && lat <= 32 && lng >= 24 && lng <= 37.5;
