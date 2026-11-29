import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pointycastle/export.dart';
import 'package:smarthealth_mobile/core/security/device_key_service.dart';

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues(<String, String>{}));

  test('device id is a stable UUID (the API rejects anything else)', () async {
    final DeviceKeyService svc = DeviceKeyService();
    final String id = await svc.getOrCreateDeviceId();
    expect(id, matches(RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')));
    expect(await svc.getOrCreateDeviceId(), id);
  });

  test('old non-UUID device ids are replaced', () async {
    FlutterSecureStorage.setMockInitialValues(<String, String>{'sh.device.id.v2': 'dev-abc123'});
    expect(await DeviceKeyService().getOrCreateDeviceId(), isNot('dev-abc123'));
  });

  test('public key is a P-256 SPKI DER and signatures verify (server framing)', () async {
    final DeviceKeyService svc = DeviceKeyService();
    final Uint8List spki = base64Decode(await svc.exportPublicSpkiB64());
    expect(spki.length, 91); // 26-byte header + 65-byte uncompressed point
    expect(spki[26], 0x04);

    final String deviceId = await svc.getOrCreateDeviceId();
    final Uint8List nonce = Uint8List.fromList(List<int>.generate(32, (int i) => i));
    final String sigB64 = await svc.signStepUpChallenge(
      nonceB64: base64Encode(nonce),
      purpose: 'pickup_token',
      deviceId: deviceId,
    );
    final Uint8List sig = base64Decode(sigB64);
    expect(sig.length, 64); // raw r || s, accepted by the backend

    final ECDomainParameters domain = ECCurve_prime256v1();
    final ECPublicKey pub = ECPublicKey(domain.curve.decodePoint(spki.sublist(26)), domain);
    final Uint8List message = Uint8List.fromList(<int>[
      ...utf8.encode('SH-STEPUP-v1'), 0, ...nonce, 0, ...utf8.encode('pickup_token'), 0, ...utf8.encode(deviceId),
    ]);
    BigInt big(List<int> b) => BigInt.parse(b.map((int x) => x.toRadixString(16).padLeft(2, '0')).join(), radix: 16);
    final ECDSASigner verifier = ECDSASigner(SHA256Digest())..init(false, PublicKeyParameter<ECPublicKey>(pub));
    expect(verifier.verifySignature(message, ECSignature(big(sig.sublist(0, 32)), big(sig.sublist(32)))), isTrue);
  });

  test('registration is remembered per user', () async {
    final DeviceKeyService svc = DeviceKeyService();
    expect(await svc.isRegisteredFor('u1'), isFalse);
    await svc.markRegisteredFor('u1');
    expect(await svc.isRegisteredFor('u1'), isTrue);
    expect(await svc.isRegisteredFor('u2'), isFalse);
  });
}
