import 'package:flutter_test/flutter_test.dart';
import 'package:smarthealth_mobile/features/patient/presentation/emergency_contacts_screen.dart';

void main() {
  test('Egyptian mobiles are normalised to E.164 (the API rejects local format)', () {
    expect(normalizePhoneE164('01001234567'), '+201001234567');
    expect(normalizePhoneE164('0122 444 5566'), '+201224445566');
    expect(normalizePhoneE164('00201001234567'), '+201001234567');
    expect(normalizePhoneE164('+201001234567'), '+201001234567');
  });

  test('invalid numbers are rejected before calling the API', () {
    expect(normalizePhoneE164('123'), isNull);
    expect(normalizePhoneE164('0100123'), isNull);
    expect(normalizePhoneE164('abc'), isNull);
  });
}
