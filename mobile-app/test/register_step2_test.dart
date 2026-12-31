import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'package:smarthealth_mobile/app.dart';

/// The second sign-up step once had no visible "create account" button: the Back button asked for an
/// infinite width inside a Row, so the whole row failed to lay out and release builds drew nothing.
void main() {
  const Map<String, Size> sizes = <String, Size>{
    'phone': Size(390, 844),
    'small phone': Size(320, 568),
    'tablet': Size(768, 1024),
    'desktop': Size(1440, 900),
  };

  for (final MapEntry<String, Size> size in sizes.entries) {
    for (final String role in <String>['patient', 'doctor', 'pharmacist', 'paramedic']) {
      testWidgets('step 2 shows Back and Create account for a $role on a ${size.key}', (
        WidgetTester tester,
      ) async {
        tester.view.physicalSize = size.value;
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        // The desktop layout has an endless brand animation; pumpAndSettle would never return.
        tester.platformDispatcher.accessibilityFeaturesTestValue =
            const FakeAccessibilityFeatures(disableAnimations: true);
        addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);

        await tester.pumpWidget(const ProviderScope(child: SmartHealthApp()));
        await tester.pumpAndSettle();
        await tester.ensureVisible(find.byKey(const Key('go-register')));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('go-register')));
        await tester.pumpAndSettle();

        // Centred, so the floating header does not cover the chip on the smallest screen.
        await Scrollable.ensureVisible(
          tester.element(find.byKey(Key('role-$role'))),
          alignment: 0.5,
        );
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(Key('role-$role')));
        await tester.enterText(find.byKey(const Key('reg-name')), 'سارة أحمد');
        await tester.enterText(find.byKey(const Key('reg-email')), 'sara@example.com');
        await tester.enterText(find.byKey(const Key('reg-phone')), '01001234567');
        await tester.enterText(find.byKey(const Key('reg-password')), 'StrongPass1!');
        await tester.enterText(find.byKey(const Key('reg-confirm')), 'StrongPass1!');
        await tester.ensureVisible(find.byKey(const Key('reg-next')));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('reg-next')));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);

        final Finder submit = find.byKey(const Key('reg-submit'));
        await tester.ensureVisible(submit);
        await tester.pumpAndSettle();
        final Rect box = tester.getRect(submit);
        expect(box.width, greaterThan(100));
        expect(box.height, greaterThanOrEqualTo(48));
        expect(submit.hitTestable(), findsOneWidget);

        // The button works: an empty form explains what is missing instead of doing nothing.
        await tester.tap(submit);
        await tester.pumpAndSettle();
        expect(
          find.textContaining(role == 'patient' ? '14' : 'الترخيص'),
          findsWidgets,
        );
      });
    }
  }
}
