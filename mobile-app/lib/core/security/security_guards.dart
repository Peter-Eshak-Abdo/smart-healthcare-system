import 'dart:async';
import 'dart:convert';

import 'package:cryptography/cryptography.dart';
import 'package:flutter/services.dart';

/// Shared client-side security guards for SmartHealth (SEC-07, SEC-08, SEC-16, SEC-30).
class SecurityGuards {
  SecurityGuards._();

  static const int maxVisionImageBytes = 1572864; // 1.5 MiB
  static const Set<String> allowedExternalSchemes = <String>{'https', 'tel'};
  static const Set<String> allowedImageExtensions = <String>{'jpg', 'jpeg', 'png', 'webp'};

  /// SEC-07 / SEC-12: Only allow `https:` and `tel:` schemes for external links.
  static bool isAllowedExternalUri(Uri uri) {
    if (!allowedExternalSchemes.contains(uri.scheme.toLowerCase())) return false;
    if (uri.scheme.toLowerCase() == 'https' && uri.host.isEmpty) return false;
    return true;
  }

  /// SEC-16: Verify image extension, max 1.5 MiB cap, and true JPEG/PNG/WebP magic bytes.
  static ({bool valid, String? mimeType, String? reason}) validateVisionImage({
    required Uint8List bytes,
    String? fileName,
  }) {
    if (bytes.isEmpty) {
      return (valid: false, mimeType: null, reason: 'empty_file');
    }
    if (bytes.length > maxVisionImageBytes) {
      return (valid: false, mimeType: null, reason: 'file_too_large');
    }
    if (fileName != null && fileName.contains('.')) {
      final String ext = fileName.split('.').last.toLowerCase();
      if (!allowedImageExtensions.contains(ext)) {
        return (valid: false, mimeType: null, reason: 'unsupported_extension');
      }
    }
    final String? mime = detectImageMime(bytes);
    if (mime == null) {
      return (valid: false, mimeType: null, reason: 'invalid_magic_bytes');
    }
    return (valid: true, mimeType: mime, reason: null);
  }

  static String? detectImageMime(Uint8List b) {
    if (b.length >= 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF) {
      return 'image/jpeg';
    }
    if (b.length >= 8 &&
        b[0] == 0x89 &&
        b[1] == 0x50 &&
        b[2] == 0x4E &&
        b[3] == 0x47 &&
        b[4] == 0x0D &&
        b[5] == 0x0A &&
        b[6] == 0x1A &&
        b[7] == 0x0A) {
      return 'image/png';
    }
    if (b.length >= 12 &&
        b[0] == 0x52 &&
        b[1] == 0x49 &&
        b[2] == 0x46 &&
        b[3] == 0x46 &&
        b[8] == 0x57 &&
        b[9] == 0x45 &&
        b[10] == 0x42 &&
        b[11] == 0x50) {
      return 'image/webp';
    }
    return null;
  }

  /// SEC-08: Copy sensitive short-lived code and schedule clipboard clear after [clearAfter].
  static Timer? _clipboardTimer;
  static Future<void> copySensitiveWithAutoClear(
    String value, {
    Duration clearAfter = const Duration(seconds: 60),
  }) async {
    await Clipboard.setData(ClipboardData(text: value));
    _clipboardTimer?.cancel();
    _clipboardTimer = Timer(clearAfter, () async {
      final ClipboardData? current = await Clipboard.getData(Clipboard.kTextPlain);
      if (current?.text == value) {
        await Clipboard.setData(const ClipboardData(text: ''));
      }
    });
  }

  static void cancelClipboardTimer() {
    _clipboardTimer?.cancel();
    _clipboardTimer = null;
  }

  /// SEC-30: Verify `SH1.` / `SHEC1.` Ed25519 compact JWS locally against cached JWKS keys.
  /// Rejects missing `kid`, non-EdDSA `alg`, malformed/zeroed signatures or public keys.
  static Future<String> verifyCompactJwsWithJwks({
    required String token,
    required List<Map<String, Object?>> jwks,
    String requiredPrefix = 'SH1.',
  }) async {
    if (!token.startsWith(requiredPrefix)) return 'invalid';
    final List<String> parts = token.substring(requiredPrefix.length).split('.');
    if (parts.length != 3 || parts.any((String p) => p.isEmpty)) return 'invalid';

    Map<String, Object?> header;
    Map<String, Object?> claims;
    Uint8List sigBytes;
    try {
      header = Map<String, Object?>.from(
        jsonDecode(utf8.decode(_b64UrlDecode(parts[0]))) as Map<Object?, Object?>,
      );
      claims = Map<String, Object?>.from(
        jsonDecode(utf8.decode(_b64UrlDecode(parts[1]))) as Map<Object?, Object?>,
      );
      sigBytes = _b64UrlDecode(parts[2]);
    } catch (_) {
      return 'invalid';
    }

    final Object? alg = header['alg'];
    final Object? kid = header['kid'];
    if (alg != 'EdDSA' || kid is! String || kid.isEmpty || sigBytes.length != 64) {
      return 'invalid';
    }
    if (sigBytes.every((int b) => b == 0)) return 'invalid';

    Map<String, Object?>? matched;
    for (final Map<String, Object?> entry in jwks) {
      if (entry['kid'] == kid) {
        matched = entry;
        break;
      }
    }
    if (matched == null) return jwks.isEmpty ? 'unverifiable' : 'invalid';
    if (matched['kty'] != 'OKP' || matched['crv'] != 'Ed25519' || matched['x'] is! String) {
      return 'invalid';
    }

    Uint8List pubBytes;
    try {
      pubBytes = _b64UrlDecode(matched['x']! as String);
    } catch (_) {
      return 'invalid';
    }
    if (pubBytes.length != 32 || pubBytes.every((int b) => b == 0)) return 'invalid';

    try {
      final Ed25519 algo = Ed25519();
      final SimplePublicKey pubKey = SimplePublicKey(pubBytes, type: KeyPairType.ed25519);
      final List<int> message = utf8.encode('${parts[0]}.${parts[1]}');
      final bool ok = await algo.verify(
        message,
        signature: Signature(sigBytes, publicKey: pubKey),
      );
      if (!ok) return 'invalid';
      final Object? exp = claims['exp'];
      if (exp is num && exp.toInt() < DateTime.now().millisecondsSinceEpoch ~/ 1000) {
        return 'expired';
      }
      return 'valid';
    } catch (_) {
      return 'unverifiable';
    }
  }

  static Uint8List _b64UrlDecode(String input) {
    final String normalized = base64Url.normalize(input);
    return Uint8List.fromList(base64Url.decode(normalized));
  }
}
