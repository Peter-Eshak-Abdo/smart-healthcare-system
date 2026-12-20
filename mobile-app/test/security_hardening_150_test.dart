import 'dart:convert';
import 'dart:typed_data';

import 'package:cryptography/cryptography.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/core/security/security_guards.dart';
import 'package:smarthealth_mobile/core/theme/app_theme.dart';
import 'package:smarthealth_mobile/core/widgets/medical_id_card_3d.dart';
import 'package:smarthealth_mobile/core/widgets/sh_bdi.dart';

void main() {
  test('SEC-07 & SEC-12: external URI allowlist accepts only https and tel', () {
    expect(SecurityGuards.isAllowedExternalUri(Uri.parse('https://smarthealth.eg/privacy')), isTrue);
    expect(SecurityGuards.isAllowedExternalUri(Uri.parse('tel:123')), isTrue);
    expect(SecurityGuards.isAllowedExternalUri(Uri.parse('http://evil.example')), isFalse);
    expect(SecurityGuards.isAllowedExternalUri(Uri.parse('javascript:alert(1)')), isFalse);
    expect(SecurityGuards.isAllowedExternalUri(Uri.parse('file:///etc/passwd')), isFalse);
    expect(SecurityGuards.isAllowedExternalUri(Uri.parse('intent://evil')), isFalse);
  });

  test('SEC-16: Vision upload validator checks extension, 1.5MB cap, and magic bytes', () {
    final Uint8List png = Uint8List.fromList(<int>[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0]);
    final Uint8List jpg = Uint8List.fromList(<int>[0xFF, 0xD8, 0xFF, 0xE0, 0, 0]);
    final Uint8List svg = Uint8List.fromList(utf8.encode('<svg></svg>'));
    final Uint8List big = Uint8List(SecurityGuards.maxVisionImageBytes + 1)..[0] = 0xFF..[1] = 0xD8..[2] = 0xFF;

    expect(SecurityGuards.validateVisionImage(bytes: png, fileName: 'lab.png').valid, isTrue);
    expect(SecurityGuards.validateVisionImage(bytes: jpg, fileName: 'rx.jpg').mimeType, 'image/jpeg');
    expect(SecurityGuards.validateVisionImage(bytes: svg, fileName: 'xss.svg').valid, isFalse);
    expect(SecurityGuards.validateVisionImage(bytes: svg, fileName: 'fake.jpg').reason, 'invalid_magic_bytes');
    expect(SecurityGuards.validateVisionImage(bytes: big, fileName: 'huge.jpg').reason, 'file_too_large');
  });

  test('SEC-30: Ed25519 JWKS verifier validates authentic, rejects tampered/expired/bad keys', () async {
    final Ed25519 ed = Ed25519();
    final SimpleKeyPair pair = await ed.newKeyPair();
    final SimplePublicKey pub = await pair.extractPublicKey();
    final String xB64 = base64Url.encode(pub.bytes).replaceAll('=', '');

    String makeToken(int expSec, {String kid = 'rx-1'}) {
      final String h = base64Url.encode(utf8.encode(jsonEncode(<String, String>{'alg': 'EdDSA', 'kid': kid}))).replaceAll('=', '');
      final String p = base64Url.encode(utf8.encode(jsonEncode(<String, Object>{'rx': '1', 'exp': expSec}))).replaceAll('=', '');
      return '$h.$p';
    }

    final int futureExp = DateTime.now().millisecondsSinceEpoch ~/ 1000 + 300;
    final String body = makeToken(futureExp);
    final Signature sig = await ed.sign(utf8.encode(body), keyPair: pair);
    final String validToken = 'SH1.$body.${base64Url.encode(sig.bytes).replaceAll('=', '')}';

    final List<Map<String, Object?>> jwks = <Map<String, Object?>>[
      <String, Object?>{'kid': 'rx-1', 'kty': 'OKP', 'crv': 'Ed25519', 'x': xB64},
    ];

    expect(await SecurityGuards.verifyCompactJwsWithJwks(token: validToken, jwks: jwks), 'valid');

    // Tampered payload
    final String tampered = validToken.replaceFirst('SH1.', 'SH1.x');
    expect(await SecurityGuards.verifyCompactJwsWithJwks(token: tampered, jwks: jwks), 'invalid');

    // Zeroed key
    expect(
      await SecurityGuards.verifyCompactJwsWithJwks(
        token: validToken,
        jwks: <Map<String, Object?>>[
          <String, Object?>{
            'kid': 'rx-1',
            'kty': 'OKP',
            'crv': 'Ed25519',
            'x': base64Url.encode(Uint8List(32)).replaceAll('=', ''),
          },
        ],
      ),
      'invalid',
    );

    // Expired
    final String expBody = makeToken(1000);
    final Signature expSig = await ed.sign(utf8.encode(expBody), keyPair: pair);
    final String expToken = 'SH1.$expBody.${base64Url.encode(expSig.bytes).replaceAll('=', '')}';
    expect(await SecurityGuards.verifyCompactJwsWithJwks(token: expToken, jwks: jwks), 'expired');
  });

  testWidgets('EC-44 & EC-45: 1.3x font scale on 390px phone renders MedicalIdCard3D & ShBdi with zero overflow',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.build(ShThemeMode.sunlight, largeFont: true),
        home: const MediaQuery(
          data: MediaQueryData(textScaler: TextScaler.linear(1.3)),
          child: Directionality(
            textDirection: TextDirection.rtl,
            child: Scaffold(
              body: SingleChildScrollView(
                padding: EdgeInsets.all(16),
                child: Column(
                  children: <Widget>[
                    MedicalIdCard3D(
                      fullName: 'منى عبد الرحمن محمد',
                      mrn: 'SH-7K2M9Q4D',
                      bloodType: 'O+',
                      allergies: <String>['Penicillin (anaphylaxis)'],
                      emergencyMode: true,
                    ),
                    SizedBox(height: 12),
                    ShBdi('+20 100 123 4567'),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 100));
    expect(tester.takeException(), isNull);
    expect(find.text('O+'), findsOneWidget);
    expect(find.text('SH-7K2M9Q4D'), findsOneWidget);
  });
}
