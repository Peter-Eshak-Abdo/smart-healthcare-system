import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:pointycastle/export.dart';

/// Device-bound P-256 step-up keypair (`SH-STEPUP-v1`), used to prove "it's really me, on this
/// device" for sensitive actions (share code, pickup code). Only signs step-up challenges for the
/// user's OWN session (SD-02).
///
/// Uses pointycastle (pure Dart, every platform). `package:cryptography`'s pure-Dart ECDSA P-256
/// throws UnimplementedError, which made step-up — and therefore sharing with a doctor and pharmacy
/// pickup codes — impossible in the app.
class DeviceKeyService {
  DeviceKeyService({FlutterSecureStorage? storage})
      : _storage = storage ??
            const FlutterSecureStorage(
              aOptions: AndroidOptions(encryptedSharedPreferences: true),
              iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device),
            );

  static const String _privKeySlot = 'sh.device.p256.d_hex.v2';
  static const String _deviceIdSlot = 'sh.device.id.v2';
  static const String _registeredForSlot = 'sh.device.registered_for.v2';

  /// DER prefix of a P-256 SubjectPublicKeyInfo (id-ecPublicKey + prime256v1), before the 65-byte point.
  static final Uint8List _spkiPrefix = Uint8List.fromList(<int>[
    0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, //
    0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00,
  ]);

  final FlutterSecureStorage _storage;
  final ECDomainParameters _domain = ECCurve_prime256v1();
  final Random _rng = Random.secure();

  static final RegExp _uuid =
      RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');

  String _uuidV4() {
    final List<int> b = List<int>.generate(16, (_) => _rng.nextInt(256));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    final String h = b.map((int x) => x.toRadixString(16).padLeft(2, '0')).join();
    return '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20)}';
  }

  /// Stable per-install device id (UUID, as the API requires).
  Future<String> getOrCreateDeviceId() async {
    final String? existing = await _storage.read(key: _deviceIdSlot);
    if (existing != null && _uuid.hasMatch(existing)) return existing;
    final String created = _uuidV4();
    await _storage.write(key: _deviceIdSlot, value: created);
    return created;
  }

  Future<ECPrivateKey> _privateKey() async {
    final String? stored = await _storage.read(key: _privKeySlot);
    if (stored != null && stored.isNotEmpty) {
      return ECPrivateKey(BigInt.parse(stored, radix: 16), _domain);
    }
    final FortunaRandom random = FortunaRandom()
      ..seed(KeyParameter(Uint8List.fromList(List<int>.generate(32, (_) => _rng.nextInt(256)))));
    final ECKeyGenerator gen = ECKeyGenerator()
      ..init(ParametersWithRandom<ECKeyGeneratorParameters>(ECKeyGeneratorParameters(_domain), random));
    final AsymmetricKeyPair<PublicKey, PrivateKey> pair = gen.generateKeyPair();
    final ECPrivateKey priv = pair.privateKey as ECPrivateKey;
    await _storage.write(key: _privKeySlot, value: priv.d!.toRadixString(16));
    // a new key must be registered again
    await _storage.delete(key: _registeredForSlot);
    return priv;
  }

  /// Base64 DER SubjectPublicKeyInfo of the device public key (what `/v1/auth/devices` expects).
  Future<String> exportPublicSpkiB64() async {
    final ECPrivateKey priv = await _privateKey();
    final ECPoint q = (_domain.G * priv.d)!;
    final Uint8List point = q.getEncoded(false); // 0x04 || X || Y
    return base64Encode(<int>[..._spkiPrefix, ...point]);
  }

  /// Signs the server's framed step-up payload:
  /// `"SH-STEPUP-v1" 0x00 nonce 0x00 purpose 0x00 deviceId` (see backend `buildStepUpSignedPayload`).
  /// Returns the raw `r || s` signature (64 bytes), base64.
  Future<String> signStepUpChallenge({
    required String nonceB64,
    required String purpose,
    required String deviceId,
  }) async {
    final ECPrivateKey priv = await _privateKey();
    final Uint8List message = Uint8List.fromList(<int>[
      ...utf8.encode('SH-STEPUP-v1'),
      0,
      ...base64Decode(nonceB64),
      0,
      ...utf8.encode(purpose),
      0,
      ...utf8.encode(deviceId),
    ]);
    // Deterministic ECDSA (RFC 6979): no RNG needed for signing.
    final ECDSASigner signer = ECDSASigner(SHA256Digest(), HMac(SHA256Digest(), 64))
      ..init(true, PrivateKeyParameter<ECPrivateKey>(priv));
    final ECSignature sig = signer.generateSignature(message) as ECSignature;
    return base64Encode(<int>[..._fixed32(sig.r), ..._fixed32(sig.s)]);
  }

  /// Whether this device key is already registered for [userId] on the server.
  Future<bool> isRegisteredFor(String userId) async =>
      (await _storage.read(key: _registeredForSlot)) == userId;

  Future<void> markRegisteredFor(String userId) => _storage.write(key: _registeredForSlot, value: userId);

  static List<int> _fixed32(BigInt v) {
    final String hex = v.toRadixString(16).padLeft(64, '0');
    return List<int>.generate(32, (int i) => int.parse(hex.substring(i * 2, i * 2 + 2), radix: 16));
  }
}
