import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/core/brand/role_icon.dart';
import 'package:smarthealth_mobile/core/network/api_client.dart';
import 'package:smarthealth_mobile/core/offline/snapshots.dart';
import 'package:smarthealth_mobile/core/providers/app_providers.dart';
import 'package:smarthealth_mobile/core/theme/app_theme.dart';
import 'package:smarthealth_mobile/core/widgets/sh_logo.dart';
import 'package:smarthealth_mobile/features/care/care_data.dart';
import 'package:smarthealth_mobile/features/patient/presentation/ai_assistant_screen.dart' show Evidence;
import 'package:smarthealth_mobile/features/patient/presentation/appointments_screen.dart' show LiveTurn;
import 'package:smarthealth_mobile/features/payments/payment_screen.dart';
import 'package:smarthealth_mobile/features/payments/payments_screen.dart';
import 'package:smarthealth_mobile/features/payments/receipt_screen.dart';
import 'package:smarthealth_mobile/features/profile/details_screen.dart';
import 'package:smarthealth_mobile/features/profile/here.dart';
import 'package:smarthealth_mobile/features/shop/checkout_screen.dart';
import 'package:smarthealth_mobile/features/shop/orders_screen.dart';
import 'package:smarthealth_mobile/features/shop/pharmacies_screen.dart';
import 'package:smarthealth_mobile/l10n/app_localizations.dart';

const Json _address = <String, Object?>{
  'governorate': '01', 'district': '01-01', 'street': 'شارع النصر', 'building': '5', 'floor': '', 'apartment': '', 'landmark': '', 'geo': null,
};

Json _payment(String status, {Json extra = const <String, Object?>{}}) => <String, Object?>{
      'id': 'p1', 'subject_type': 'appointment', 'subject_id': 'a1', 'status': status, 'method': 'INSTAPAY', 'channel': null,
      'reference': 'SH-PAY-AB12CD', 'payee': <String, Object?>{'name': 'د. كريم'}, 'is_test': false, 'due_egp': 350, 'paid_egp': 0, 'refunded_egp': 0,
      'remaining_egp': 350, 'expires_at': null, 'dispute_until': null, 'receipt_no': null, 'gateway': null, 'dispute': null, 'created_at': '2027-01-01T10:00:00.000Z',
      'breakdown': <Json>[<String, Object?>{'label': <String, Object?>{'ar': 'كشف', 'en': 'Visit'}, 'amount_egp': 350}],
      'pay_to': <String, Object?>{'ipa': 'dr.karim@instapay', 'phone': '+201001234567'},
      'transfers': <Json>[], 'refunds': <Json>[], ...extra,
    };

Json _order(String status, {Json extra = const <String, Object?>{}}) => <String, Object?>{
      'id': 'o1', 'number': 'SH-ORD-1', 'version': 3, 'status': status, 'fulfilment': 'delivery', 'pharmacy': <String, Object?>{'id': 'f1', 'name': 'صيدلية النور', 'phone': '+20223456789'},
      'courier': null, 'delivery': <String, Object?>{'address': _address}, 'eta': null, 'next_attempt_at': null, 'partial_dispensed': false,
      'subtotal_egp': 120, 'delivery_fee_egp': 20, 'total_egp': 140, 'created_at': '2027-01-01T10:00:00.000Z',
      'timeline': <Json>[<String, Object?>{'status': 'placed', 'at': '2027-01-01T10:00:00.000Z', 'note': null}],
      'items': <Json>[
        <String, Object?>{'key': 'k1', 'drug_id': 'd1', 'name': 'Adolor', 'name_ar': 'أدولور', 'strength': '500mg', 'quantity': 2, 'packed': null, 'unit_price_egp': 60, 'needs_approval': true, 'prescription_item_id': 'rx1', 'substitute': null},
      ],
      'payment': <String, Object?>{'id': 'p1', 'status': 'PENDING_AT_DESK'}, ...extra,
    };

class _Api implements HttpClientAdapter {
  final List<RequestOptions> calls = <RequestOptions>[];
  final Map<String, Object?> answers = <String, Object?>{};
  bool offline = false;

  Map<String, Object?> body(String key) => (calls.lastWhere((RequestOptions o) => '${o.method} ${o.path}' == key).data as Map<Object?, Object?>).cast<String, Object?>();
  int count(String key) => calls.where((RequestOptions o) => '${o.method} ${o.path}' == key).length;

  Json _quote(RequestOptions o) {
    final Json b = (o.data as Map<Object?, Object?>).cast<String, Object?>();
    final List<Json> lines = <Json>[
      for (final Json i in jsonList(b['items']))
        <String, Object?>{
          'drug_id': i['drug_id'], 'prescription_item_id': i['prescription_item_id'], 'name': 'Adolor', 'name_ar': 'أدولور', 'strength': '500mg', 'unit_price_egp': 60, 'quantity': i['quantity'],
          'prescribed_packs': i['prescription_item_id'] == null ? null : 2, 'requires_prescription': i['prescription_item_id'] != null, 'is_controlled': false,
          'needs_approval': i['prescription_item_id'] != null && (i['quantity']! as int) > 2, 'blocked': null,
        },
    ];
    final num sub = lines.fold<num>(0, (num n, Json l) => n + 60 * (l['quantity']! as int));
    final num fee = b['fulfilment'] == 'delivery' ? 20 : 0;
    return <String, Object?>{'pharmacy': <String, Object?>{'name': 'صيدلية النور'}, 'lines': lines, 'subtotal_egp': sub, 'delivery_fee_egp': fee, 'total_egp': sub + fee, 'eta_minutes': 45, 'cod_allowed': true, 'can_order': true, 'problem': null};
  }

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    calls.add(o);
    if (offline) throw DioException.connectionError(requestOptions: o, reason: 'offline');
    final String key = '${o.method} ${o.path}';
    final Object? own = answers[key];
    final (int code, Object? json) = own is (int, Object?) ? own : (200, own ?? switch (key) {
      'POST /v1/orders/quote' => _quote(o),
      'GET /v1/orders/prefill' => <String, Object?>{'items': <Json>[<String, Object?>{'drug_id': 'd1', 'packs': 2, 'prescription_item_id': 'rx1'}]},
      'GET /v1/me/profile' => <String, Object?>{'full_name': 'منى علي', 'full_name_ar': 'منى علي', 'full_name_en': null, 'national_id_masked': '**********4567', 'phone': '+201012345678', 'phone_secondary': null, 'backup_contact': null, 'address': _address, 'refund_ipa': null, 'has_photo': false, 'photo_version': null, 'completeness': 60},
      _ => <String, Object?>{'data': <Json>[]},
    });
    return ResponseBody.fromString(jsonEncode(json), code, headers: <String, List<String>>{'content-type': <String>['application/json']});
  }

  @override
  void close({bool force = false}) {}
}

class _Box extends SnapshotStore {
  _Box() : super(() async => throw StateError('no storage'));
  final Map<String, Json> saved = <String, Json>{};
  @override
  Future<void> keep(String name, Json? body) async => body == null ? saved.remove(name) : saved[name] = body;
  @override
  Future<Json?> kept(String name) async => saved[name];
}

late _Api _api;
late _Box _box;
String _went = '';

Future<void> _show(WidgetTester t, Widget page, {String lang = 'ar', double width = 390, AskPlace? here}) async {
  t.view
    ..physicalSize = Size(width, 5200)
    ..devicePixelRatio = 1;
  addTearDown(t.view.reset);
  final Dio dio = Dio(BaseOptions(baseUrl: 'http://x'))..httpClientAdapter = _api;
  Widget other(BuildContext _, GoRouterState s) {
    _went = '${s.uri}';
    return const Scaffold();
  }

  final GoRouter router = GoRouter(routes: <RouteBase>[
    GoRoute(path: '/', builder: (_, _) => page is Scaffold || page is! Evidence && page is! LiveTurn && page is! ShLogoMark ? page : Scaffold(body: page)),
    for (final String p in <String>['/p/orders/:id', '/p/payments/:id', '/p/pharmacies/:id', '/p/receipt/:id', '/p/pharmacies', '/p/home']) GoRoute(path: p, builder: other),
  ]);
  await t.pumpWidget(
    ProviderScope(
      overrides: <Override>[
        apiClientProvider.overrideWithValue(ApiClient(baseUrl: 'http://x', dio: dio, tokenProvider: () async => 't', localeProvider: () => lang)),
        snapshotStoreProvider.overrideWithValue(_box),
        countryProvider.overrideWith((Ref ref) async => readCountry(File('assets/geo/egypt.json').readAsStringSync())),
        hereProvider.overrideWithValue(here ?? () async => null),
      ],
      child: MaterialApp.router(
        routerConfig: router,
        locale: Locale(lang),
        supportedLocales: AppLocalizations.supportedLocales,
        localizationsDelegates: const <LocalizationsDelegate<dynamic>>[AppLocalizations.delegate, ...GlobalMaterialLocalizations.delegates],
        theme: AppTheme.build(ShThemeMode.dark),
      ),
    ),
  );
  await _settle(t);
}

/// Time for answers and short waits; pages that ask again by themselves never "settle".
Future<void> _settle(WidgetTester t) async {
  for (int i = 0; i < 8; i++) {
    await t.pump(const Duration(milliseconds: 120));
  }
}

Future<void> _tap(WidgetTester t, String key) async {
  await t.ensureVisible(find.byKey(Key(key)).first);
  await t.tap(find.byKey(Key(key)).first);
  await _settle(t);
}

Finder _key(String k) => find.byKey(Key(k));

void main() {
  const MethodChannel launcher = MethodChannel('smarthealth/icon');
  final List<Object?> asked = <Object?>[];
  bool refuses = false;
  setUp(() {
    asked.clear();
    refuses = false;
    TestWidgetsFlutterBinding.ensureInitialized().defaultBinaryMessenger.setMockMethodCallHandler(launcher, (MethodCall c) async {
      asked.add(c.arguments);
      if (refuses) throw PlatformException(code: 'no');
      return null;
    });
    _api = _Api();
    _box = _Box();
    _went = '';
    activeRole.value = null;
  });

  group('rules', () {
    test('amounts read the right way round in both languages', () {
      expect(money(1250, 'en'), 'EGP 1,250');
      expect(money(99.5, 'ar'), '\u206799.50 ج.م\u2069');
      expect(money(1234567, 'en'), 'EGP 1,234,567');
    });
    test('Egyptian mobiles, also in Arabic digits', () {
      expect(egyptMobile('٠١٠ ١٢٣٤ ٥٦٧٨'), '01012345678');
      expect(egyptMobile('+201512345678'), isNotNull);
      for (final String bad in <String>['01312345678', '0101234567', 'hello', '']) {
        expect(egyptMobile(bad), isNull, reason: bad);
      }
    });
    test('InstaPay addresses', () {
      expect(isIpa('mona.ali@instapay'), isTrue);
      expect(isIpa('mona@bank'), isFalse);
    });
    test('the cart changes one line and keeps the others', () {
      const List<CartLine> cart = <CartLine>[(drug: 'a', packs: 1, rx: 'r'), (drug: 'a', packs: 2, rx: null)];
      expect(withPacks(cart, 'a', 'r', 3), <CartLine>[(drug: 'a', packs: 3, rx: 'r'), (drug: 'a', packs: 2, rx: null)]);
      expect(withPacks(cart, 'a', null, 0), <CartLine>[(drug: 'a', packs: 1, rx: 'r')]);
      expect(withPacks(cart, 'b', null, 1).length, 3);
      expect(withPacks(cart, 'b', null, 0), cart);
    });
    test('all 27 governorates are in the app', () {
      final List<Governorate> all = readCountry(File('assets/geo/egypt.json').readAsStringSync());
      expect(all.length, 27);
      expect(all.every((Governorate g) => g.districts.isNotEmpty && g.districts.every((Place d) => d.id.startsWith(g.id))), isTrue);
      expect(addressLine(_address, all, 'en'), startsWith('شارع النصر, building 5, '));
    });
    test('only real pictures of a sensible size are sent', () {
      final Uint8List jpeg = Uint8List.fromList(<int>[0xFF, 0xD8, 0xFF, 1, 2, 3]);
      expect(imageDataUrl(jpeg, maxChars: 100), startsWith('data:image/jpeg;base64,'));
      expect(imageDataUrl(jpeg, maxChars: 10), isNull);
      expect(imageDataUrl(Uint8List.fromList(utf8.encode('<script>')), maxChars: 100), isNull);
    });
  });

  group('ordering', () {
    for (final String lang in <String>['ar', 'en']) {
      testWidgets('pharmacies near the patient ($lang)', (WidgetTester t) async {
        _api.answers['GET /v1/pharmacies'] = <String, Object?>{'data': <Json>[
          <String, Object?>{'id': 'f1', 'name': 'صيدلية النور والشفاء الكبرى', 'address': 'شارع التحرير', 'always_open': false, 'open_now': true, 'distance_km': 1.4, 'delivery': true, 'pickup': true, 'delivery_fee_egp': 20, 'eta_minutes': 45, 'stock_match': <String, Object?>{'wanted': 3, 'available': 2}},
        ]};
        await _show(t, const PharmaciesScreen(), lang: lang, here: () async => (30.05, 31.24));
        expect(find.textContaining('2 / 3'), findsOneWidget);
        expect(_api.calls.last.queryParameters['district'], '01-01');
        await _tap(t, 'nearest');
        expect(_api.calls.last.queryParameters['lat'], 30.05);
        await _tap(t, 'order-from-f1');
        expect(_went, '/p/pharmacies/f1');
      });
    }

    testWidgets('a prescription becomes an order; more than prescribed is marked', (WidgetTester t) async {
      _api.answers['POST /v1/orders'] = (201, <String, Object?>{'order': <String, Object?>{'id': 'o1'}, 'payment': <String, Object?>{'id': 'p1', 'method': 'CASH', 'status': 'PENDING_AT_DESK'}});
      await _show(t, const CheckoutScreen(pharmacyId: 'f1'), lang: 'en');
      expect(t.widget<Text>(_key('order-total')).data, 'EGP 140');
      expect(_key('needs-approval'), findsNothing);
      expect(t.widget<FilledButton>(_key('place-order')).onPressed, isNull, reason: 'no way to pay chosen yet');
      await _tap(t, 'more');
      expect(_key('needs-approval'), findsOneWidget);
      expect(t.widget<Text>(_key('order-total')).data, 'EGP 200');
      await _tap(t, 'method-CASH');
      await _tap(t, 'place-order');
      final Json sent = _api.body('POST /v1/orders');
      expect(sent['expected_total_egp'], 200);
      expect(sent['items'], <Json>[<String, Object?>{'drug_id': 'd1', 'quantity': 3, 'prescription_item_id': 'rx1'}]);
      expect(jsonMap(sent['delivery'])['phone'], '01012345678');
      expect(_api.calls.last.headers['Idempotency-Key'] ?? _api.calls.firstWhere((RequestOptions o) => o.path == '/v1/orders').headers['Idempotency-Key'], isNotNull);
      expect(_went, '/p/orders/o1');
      expect(_box.saved, isEmpty);
    });

    testWidgets('the cart is still there without a connection', (WidgetTester t) async {
      _box.saved['cart f1'] = <String, Object?>{'items': <Json>[<String, Object?>{'drug_id': 'd9', 'quantity': 4, 'prescription_item_id': null}]};
      _api.offline = true;
      await _show(t, const CheckoutScreen(pharmacyId: 'f1'));
      await t.pump(const Duration(seconds: 3));
      expect(_key('cart'), findsOneWidget);
      expect(t.widget<FilledButton>(_key('place-order')).onPressed, isNull);
      expect(jsonList(_box.saved['cart f1']!['items']).single['quantity'], 4);
    });

    testWidgets('pickup needs no address, and a switched-off InstaPay keeps the cart', (WidgetTester t) async {
      _api.answers['POST /v1/orders'] = (422, <String, Object?>{'code': 'PAY_METHOD_UNAVAILABLE', 'detail': 'instapay_outage', 'status': 422});
      await _show(t, const CheckoutScreen(pharmacyId: 'f1'));
      await _tap(t, 'by-pickup');
      await _tap(t, 'method-INSTAPAY');
      await _tap(t, 'place-order');
      expect(_api.body('POST /v1/orders')['delivery'], isNull);
      expect(t.widget<ListTile>(_key('method-INSTAPAY')).enabled, isFalse);
      expect(_key('line-d1'), findsOneWidget);
      await _tap(t, 'method-CASH');
      expect(t.widget<FilledButton>(_key('place-order')).onPressed, isNotNull);
    });

    testWidgets('an order is changed with its version, and a substitute is answered', (WidgetTester t) async {
      _api.answers['GET /v1/orders/o1'] = _order('placed');
      _api.answers['PUT /v1/orders/o1'] = _order('placed', extra: <String, Object?>{
        'items': <Json>[<String, Object?>{...jsonList(_order('placed')['items']).first, 'substitute': <String, Object?>{'name': 'Panadol', 'unit_price_egp': 55, 'approved': null}}],
      });
      _api.answers['POST /v1/orders/o1/substitute'] = _order('preparing');
      await _show(t, const OrderScreen(id: 'o1'));
      await _tap(t, 'edit-order');
      await _tap(t, 'more');
      await _tap(t, 'save-order');
      expect(_api.body('PUT /v1/orders/o1')['version'], 3);
      expect(jsonList(_api.body('PUT /v1/orders/o1')['items']).single['quantity'], 3);
      await _tap(t, 'substitute-yes');
      expect(_api.body('POST /v1/orders/o1/substitute'), <String, Object?>{'key': 'k1', 'approve': true});
      expect(_key('order-status-preparing'), findsOneWidget);
      expect(_key('edit-order'), findsNothing);
    });

    testWidgets('cancelling asks first', (WidgetTester t) async {
      _api.answers['GET /v1/orders/o1'] = _order('placed');
      _api.answers['POST /v1/orders/o1/cancel'] = _order('cancelled');
      await _show(t, const OrderScreen(id: 'o1'), lang: 'en');
      await _tap(t, 'cancel-order');
      expect(_api.count('POST /v1/orders/o1/cancel'), 0);
      await _tap(t, 'ask-yes');
      expect(_key('order-status-cancelled'), findsOneWidget);
    });
  });

  group('paying', () {
    testWidgets('InstaPay: address, amount and reference, then the proof', (WidgetTester t) async {
      _api.answers['GET /v1/payments/p1'] = _payment('AWAITING_PROOF', extra: <String, Object?>{'expires_at': DateTime.now().add(const Duration(minutes: 20)).toUtc().toIso8601String()});
      _api.answers['POST /v1/payments/p1/proof'] = _payment('AWAITING_VERIFICATION');
      await _show(t, const PaymentScreen(id: 'p1'));
      expect(find.text('dr.karim@instapay'), findsOneWidget);
      expect(find.text('01001234567'), findsOneWidget);
      expect(_key('countdown'), findsOneWidget);
      await _tap(t, 'proof-send');
      expect(_api.count('POST /v1/payments/p1/proof'), 0, reason: 'no number yet');
      await t.enterText(_key('proof-ref'), '٩٨٧٦٥٤٣٢١');
      await _tap(t, 'proof-send');
      expect(_api.body('POST /v1/payments/p1/proof'), <String, Object?>{'reference': '987654321', 'amount_egp': 350});
      expect(_key('verifying'), findsOneWidget);
    });

    testWidgets('a refused transfer says why and can be sent again', (WidgetTester t) async {
      _api.answers['GET /v1/payments/p1'] = _payment('FAILED', extra: <String, Object?>{
        'transfers': <Json>[<String, Object?>{'kind': 'instapay', 'status': 'rejected', 'reference': 'X1', 'claimed_egp': 350, 'received_egp': null, 'submitted_at': '2027-01-01T10:00:00.000Z', 'reason': 'صورة مش واضحة'}],
      });
      await _show(t, const PaymentScreen(id: 'p1'), lang: 'en');
      expect(find.descendant(of: _key('refused'), matching: find.textContaining('صورة مش واضحة')), findsOneWidget);
      expect(_key('proof-form'), findsOneWidget);
      expect(_key('open-dispute'), findsOneWidget);
    });

    testWidgets('an unclear online payment is asked about, not paid twice', (WidgetTester t) async {
      _api.answers['GET /v1/payments/p1'] = _payment('PROCESSING_GATEWAY', extra: <String, Object?>{'method': 'FALLBACK_GATEWAY', 'channel': 'card', 'pay_to': null, 'is_test': true, 'gateway': <String, Object?>{'is_test': true, 'unresolved': true}});
      _api.answers['POST /v1/payments/p1/reconcile'] = _payment('CONFIRMED', extra: <String, Object?>{'paid_egp': 350, 'remaining_egp': 0, 'receipt_no': 'R-1', 'pay_to': null});
      await _show(t, const PaymentScreen(id: 'p1'));
      expect(_key('switch-method'), findsNothing);
      await _tap(t, 'ask-gateway');
      expect(_key('open-receipt'), findsOneWidget);
    });

    testWidgets('a refund without an address asks where to send the money', (WidgetTester t) async {
      _api.answers['GET /v1/payments/p1'] = _payment('REFUND_PENDING', extra: <String, Object?>{'paid_egp': 350, 'remaining_egp': 0, 'pay_to': null, 'refunds': <Json>[<String, Object?>{'id': 'r1', 'status': 'needs_destination', 'destination': null, 'ipa': null, 'amount_egp': 350}]});
      _api.answers['POST /v1/payments/p1/refund-choice'] = _payment('REFUND_PENDING', extra: <String, Object?>{'paid_egp': 350, 'remaining_egp': 0, 'pay_to': null});
      await _show(t, const PaymentScreen(id: 'p1'));
      await _tap(t, 'refund-send');
      expect(_api.count('POST /v1/payments/p1/refund-choice'), 0);
      await t.enterText(_key('refund-ipa'), 'Mona.Ali@InstaPay');
      await _tap(t, 'refund-send');
      expect(_api.body('POST /v1/payments/p1/refund-choice'), <String, Object?>{'destination': 'ipa', 'ipa': 'mona.ali@instapay'});
    });

    testWidgets('the same change sent again carries the same key', (WidgetTester t) async {
      _api.answers['GET /v1/payments/options'] = <String, Object?>{'current': null, 'due_egp': 350, 'credit_egp': 50, 'payee_name': 'د. كريم', 'methods': <Json>[<String, Object?>{'method': 'CASH', 'available': true}]};
      _api.answers['POST /v1/payments'] = (503, <String, Object?>{'code': 'SERVICE_UNAVAILABLE', 'detail': 'x', 'status': 503});
      await _show(t, const StartPaymentScreen(type: 'appointment', id: 'a1'));
      await _tap(t, 'method-CASH');
      await _tap(t, 'pay-go');
      _api.answers['POST /v1/payments'] = (201, _payment('PENDING_AT_DESK'));
      await _tap(t, 'pay-go');
      final List<Object?> keys = _api.calls.where((RequestOptions o) => o.method == 'POST').map((RequestOptions o) => o.headers['Idempotency-Key']).toList();
      expect(keys.toSet().length, 1);
      expect(_api.body('POST /v1/payments')['use_credit'], isTrue);
      expect(_went, '/p/payments/p1');
    });

    for (final String lang in <String>['ar', 'en']) {
      testWidgets('payments and receipt ($lang)', (WidgetTester t) async {
        _api.answers['GET /v1/payments'] = <String, Object?>{'data': <Json>[_payment('CONFIRMED')]};
        _api.answers['GET /v1/payments/credits'] = <String, Object?>{'data': <Json>[<String, Object?>{'payee_name': 'صيدلية النور', 'balance_egp': 40}]};
        await _show(t, const PaymentsScreen(), lang: lang);
        expect(find.text(money(40, lang)), findsOneWidget);
        _api.answers['GET /v1/payments/p1/receipt'] = <String, Object?>{'from_snapshot': true, 'receipt': <String, Object?>{
          'receipt_no': 'R-1', 'status': 'CONFIRMED', 'is_test': false, 'payee_name': 'د. كريم', 'payer_name': 'منى علي', 'issued_at': '2027-01-01T10:00:00.000Z', 'method': 'CASH', 'channel': null, 'payment_reference': 'SH-PAY-AB12CD',
          'transfer_references': <String>['123456'], 'lines': _payment('CONFIRMED')['breakdown'], 'paid_egp': 350, 'refunded_egp': 0, 'verify_url': 'https://example.test/receipt/x',
        }};
        await _show(t, const ReceiptScreen(id: 'p1'), lang: lang);
        expect(_key('receipt-qr'), findsOneWidget);
      });
    }
  });

  group('my details', () {
    for (final (String lang, double width) in <(String, double)>[('ar', 360), ('en', 1000)]) {
      testWidgets('fit and save ($lang, $width)', (WidgetTester t) async {
        await _show(t, const DetailsScreen(), lang: lang, width: width);
        expect(_key('map-picker'), findsOneWidget);
        await t.enterText(_key('me-nid'), '123');
        await _tap(t, 'save-details');
        expect(_api.count('PUT /v1/me/profile'), 0);
        await t.enterText(_key('me-nid'), '');
        await t.enterText(_key('me-phone-2'), '01123456789');
        _api.answers['PUT /v1/me/profile'] = <String, Object?>{'full_name': 'منى علي', 'phone': '+201012345678', 'address': _address, 'has_photo': false, 'completeness': 80, 'national_id_masked': null};
        await _tap(t, 'save-details');
        final Json sent = _api.body('PUT /v1/me/profile');
        expect(sent.containsKey('national_id'), isFalse, reason: 'left out when it does not change');
        expect(sent['phone_secondary'], '01123456789');
        expect(sent['address'], _address);
        expect(_key('details-saved'), findsOneWidget);
      });
    }

    testWidgets('the position of the phone fills in the governorate', (WidgetTester t) async {
      _api.answers['GET /v1/me/profile'] = <String, Object?>{'full_name': 'منى علي', 'phone': null, 'address': null, 'has_photo': false, 'completeness': 10};
      await _show(t, const DetailsScreen(), here: () async => (31.2001, 29.9187));
      await _tap(t, 'add-address');
      expect(_key('map-pin'), findsOneWidget);
      expect(find.text('الإسكندرية'), findsOneWidget);
      expect(t.widget<FilledButton>(_key('save-details')).onPressed, isNull, reason: 'district and street are missing');
    });

    testWidgets('a place outside Egypt is refused', (WidgetTester t) async {
      await _show(t, const DetailsScreen(), lang: 'en', here: () async => (48.85, 2.35));
      await _tap(t, 'use-location');
      expect(_key('map-note'), findsOneWidget);
      expect(_key('map-pin'), findsNothing);
    });
  });

  group('role sign', () {
    testWidgets('the emblem follows the role and goes back after signing out', (WidgetTester t) async {
      await _show(t, const ShLogoMark());
      expect(_key('emblem-doctor'), findsNothing);
      await showRole('doctor', null);
      await t.pump();
      expect(_key('emblem-doctor'), findsOneWidget);
      await showRole('somebody', null);
      await t.pump();
      expect(activeRole.value, isNull);
    });

    testWidgets('Android is asked for the launcher icon, and a refusal is harmless', (WidgetTester t) async {
      refuses = true;
      await showRole('patient', null);
      await showRole(null, null);
      expect(asked, <Object?>['patient', null]);
    });

    test('every role has a picture in the app and an entry in the Android manifest', () {
      final String manifest = File('android/app/src/main/AndroidManifest.xml').readAsStringSync();
      for (final String r in rolesWithIcon) {
        expect(File('assets/roles/$r.png').existsSync(), isTrue, reason: r);
        expect(manifest, contains('android:name=".icon.$r"'));
      }
      expect(RegExp('android.intent.category.LAUNCHER').allMatches(manifest).length, rolesWithIcon.length + 1);
      expect(RegExp('android:enabled="true"').allMatches(manifest).length, 1);
    });
  });

  testWidgets('an answer shows how sure it is and where it comes from', (WidgetTester t) async {
    await _show(t, const Evidence(<String, Object?>{'confidence': 'low', 'sources': <Json>[<String, Object?>{'id': 'd1', 'kind': 'drug', 'title': 'Panadol'}]}), lang: 'en');
    expect(find.textContaining('Low confidence'), findsOneWidget);
    expect(find.textContaining('Medicine: Panadol'), findsOneWidget);
  });

  testWidgets('the turn of the patient with the likely time', (WidgetTester t) async {
    _api.answers['GET /v1/appointments/a1/queue'] = <String, Object?>{'status': 'checked_in', 'eta': '2027-01-01T15:00:00.000Z', 'wait_minutes': 25, 'ahead_of_you': 2, 'now_serving_number': 4};
    await _show(t, const LiveTurn(id: 'a1'), lang: 'en');
    expect(find.textContaining('(25 min) · 2 ahead of you'), findsOneWidget);
  });
}
