import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/core/theme/app_theme.dart';
import 'package:smarthealth_mobile/core/widgets/ai_orb.dart';
import 'package:smarthealth_mobile/core/widgets/countdown_ring.dart';
import 'package:smarthealth_mobile/core/widgets/face_mesh_scanner.dart';
import 'package:smarthealth_mobile/core/widgets/medical_id_card_3d.dart';
import 'package:smarthealth_mobile/core/widgets/rx_authenticity_seal.dart';
import 'package:smarthealth_mobile/core/widgets/sh_motion.dart';
import 'package:smarthealth_mobile/core/widgets/smart_vision_scanner.dart';
import 'package:smarthealth_mobile/features/paramedic/presentation/er_profile_screen.dart';

Widget host(Widget child, {ShThemeMode mode = ShThemeMode.dark}) => MaterialApp(
  theme: AppTheme.build(mode),
  locale: const Locale('ar'),
  supportedLocales: const <Locale>[Locale('ar'), Locale('en')],
  localizationsDelegates: GlobalMaterialLocalizations.delegates,
  home: Scaffold(body: Center(child: child)),
);

void main() {
  testWidgets('AiOrb renders all seven states without errors', (WidgetTester t) async {
    for (final AiOrbState s in AiOrbState.values) {
      await t.pumpWidget(host(AiOrb(state: s, size: 64)));
      await t.pump(const Duration(milliseconds: 700));
      expect(find.byType(AiOrb), findsOneWidget, reason: s.name);
    }
    expect(AiOrbState.values, hasLength(7));
  });

  testWidgets('FaceMeshScanner3D renders every phase and shows liveness progress', (WidgetTester t) async {
    for (final ScanPhase p in ScanPhase.values) {
      await t.pumpWidget(host(FaceMeshScanner3D(hint: 'hint', phase: p, livenessStep: 1)));
      await t.pump(const Duration(milliseconds: 300));
      expect(find.text('hint'), findsOneWidget, reason: p.name);
    }
    expect(ScanPhase.values, hasLength(8));
  });

  testWidgets('RxAuthenticitySeal renders every state', (WidgetTester t) async {
    for (final RxSealState s in RxSealState.values) {
      await t.pumpWidget(host(RxAuthenticitySeal(state: s)));
      await t.pump(const Duration(milliseconds: 700));
      expect(find.byType(RxAuthenticitySeal), findsOneWidget, reason: s.name);
    }
  });

  testWidgets('CountdownRing counts down, warns, then expires exactly once', (WidgetTester t) async {
    int expired = 0;
    await t.pumpWidget(
      host(CountdownRing(total: const Duration(seconds: 65), onExpired: () => expired++)),
    );
    expect(find.text('01:05'), findsOneWidget);
    await t.pump(const Duration(seconds: 6));
    expect(find.text('00:59'), findsOneWidget);
    await t.pump(const Duration(seconds: 70));
    expect(find.text('00:00'), findsOneWidget);
    expect(expired, 1);
  });

  testWidgets('ShMorphBadge shows icon + label for each status (never colour alone)', (WidgetTester t) async {
    for (final RxBadgeStatus s in RxBadgeStatus.values) {
      await t.pumpWidget(host(ShMorphBadge(status: s)));
      await t.pump(const Duration(milliseconds: 400));
      expect(find.byType(Icon), findsOneWidget, reason: s.name);
      expect(find.byType(Text), findsOneWidget, reason: s.name);
    }
  });

  testWidgets('SmartVisionScanner switches between the three modes', (WidgetTester t) async {
    VisionMode mode = VisionMode.lab;
    await t.pumpWidget(
      host(
        StatefulBuilder(
          builder: (BuildContext c, StateSetter set) => SmartVisionScanner(
            mode: mode,
            onModeChanged: (VisionMode m) => set(() => mode = m),
          ),
        ),
      ),
    );
    expect(find.text('تحليل طبي'), findsOneWidget);
    await t.tap(find.text('علبة دواء'));
    await t.pump();
    expect(mode, VisionMode.medicineBox);
  });

  testWidgets('MedicalIdCard3D flips to the QR back on tap', (WidgetTester t) async {
    await t.pumpWidget(
      host(
        const SizedBox(
          width: 360,
          child: MedicalIdCard3D(
            fullName: 'أحمد حسن',
            mrn: 'SH-EG-000102',
            bloodType: 'O+',
            allergies: <String>['بنسلين'],
            qrPayload: 'SHEC1.test',
          ),
        ),
      ),
    );
    expect(find.text('أحمد حسن'), findsOneWidget);
    await t.tap(find.byType(MedicalIdCard3D));
    await t.pump(); // start the flip
    await t.pump(const Duration(milliseconds: 700));
    expect(find.textContaining('Emergency QR'), findsOneWidget);
  });

  testWidgets('a blood type that is not recorded is never shown as if it were one', (WidgetTester t) async {
    await t.pumpWidget(
      host(
        const SingleChildScrollView(
          child: Column(
            children: <Widget>[
              SizedBox(
                width: 360,
                child: MedicalIdCard3D(
                  fullName: 'نور محمد',
                  mrn: 'SH-EG-000103',
                  bloodType: 'unknown',
                  allergies: <String>[],
                  qrPayload: 'SHEC1.test',
                ),
              ),
              ErBanner(bloodType: 'unknown', bloodTypeVerified: false, allergies: <String>[]),
            ],
          ),
        ),
      ),
    );
    expect(find.text('unknown'), findsNothing);
    expect(find.text('?'), findsNWidgets(2));
    expect(find.textContaining(RegExp('not recorded|مش مسجلة')), findsOneWidget);
    expect(find.textContaining(RegExp('patient-reported|من كلام المريض')), findsNothing);
  });

  testWidgets('all four themes build a complete ThemeData', (WidgetTester t) async {
    for (final ShThemeMode m in ShThemeMode.values) {
      final ThemeData d = AppTheme.build(m);
      expect(d.extensions.values, isNotEmpty, reason: m.name);
      expect(d.scaffoldBackgroundColor, Colors.transparent);
    }
  });
}
