import 'package:flutter_test/flutter_test.dart';
import 'package:smarthealth_mobile/core/platform/platform_services.dart';

void main() {
  group('defaultApiBaseUrl', () {
    test('release builds never fall back to localhost (issue #25)', () {
      expect(PlatformServices.defaultApiBaseUrl(releaseMode: true), isEmpty);
    });

    test('debug/profile builds keep the local-development fallback', () {
      final String url = PlatformServices.defaultApiBaseUrl(releaseMode: false);
      expect(url, anyOf('http://localhost:4000', 'http://10.0.2.2:4000'));
    });
  });
}
