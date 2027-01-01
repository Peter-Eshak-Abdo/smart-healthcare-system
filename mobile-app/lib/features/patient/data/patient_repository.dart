import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/security/encrypted_storage.dart';
import '../../../core/network/uuid.dart';
import '../../../core/providers/app_providers.dart';

typedef Json = Map<String, Object?>;

final patientRepositoryProvider = Provider<PatientRepository>(
  (Ref ref) => PatientRepository(
    api: ref.watch(apiClientProvider),
    encryptedStorage: ref.watch(encryptedStorageProvider),
  ),
);

Json jsonMap(Object? raw) => raw is Map<Object?, Object?>
    ? raw.map((Object? k, Object? v) => MapEntry<String, Object?>('$k', v))
    : const <String, Object?>{};

List<Json> jsonList(Object? raw) =>
    raw is List<Object?> ? raw.map(jsonMap).toList() : const <Json>[];

class PatientRepository {
  PatientRepository({
    required this._api,
    required EncryptedStorage encryptedStorage,
  }) : _storage = encryptedStorage;

  final ApiClient _api;
  final EncryptedStorage _storage;

  Future<Map<String, Object?>> getMe() => _api.getJson('/v1/me');

  Future<Map<String, Object?>> getCriticalInfo() =>
      _api.getJson('/v1/patients/me/critical-info');

  Future<Map<String, Object?>> submitOnboarding({
    required String idDocumentNumber,
    required String dateOfBirthIso,
    required String sex,
    String? bloodType,
  }) {
    return _api.postJson(
      '/v1/patients/me/onboarding',
      body: <String, Object?>{
        'id_document_type': 'national_id',
        'id_document_number': idDocumentNumber,
        'date_of_birth': dateOfBirthIso,
        'sex': sex,
        'blood_type': ?bloodType,
        'consents': const <Map<String, String>>[
          <String, String>{'type': 'clinical_record_storage', 'version': 'v1'},
          <String, String>{'type': 'emergency_profile_break_glass', 'version': 'v1'},
        ],
      },
    );
  }

  Future<Map<String, Object?>> syncEmergencyCard() async {
    final Map<String, Object?> card =
        await _api.getJson('/v1/patients/me/emergency-card');
    final String cardJws = card['card_jws']?.toString() ?? '';
    final String qr = card['qr_payload']?.toString() ?? '';
    final String expiresAt = card['expires_at']?.toString() ?? '';
    if (cardJws.isNotEmpty && qr.isNotEmpty) {
      await _storage.saveEmergencyCard(
        cardJws: cardJws,
        qrPayload: qr,
        expiresAtIso: expiresAt,
      );
      await _saveDisplaySnapshot();
    }
    return card;
  }

  /// Best-effort: pulls the readable critical data + shared contacts and stores them (encrypted) next to
  /// the signed card so the offline screen can show them without a network. Never throws — the signed
  /// card above is already saved.
  Future<void> _saveDisplaySnapshot() async {
    try {
      final List<Map<String, Object?>> results = await Future.wait(<Future<Map<String, Object?>>>[
        _api.getJson('/v1/patients/me/critical-info'),
        _api.getJson('/v1/patients/me/emergency-contacts'),
        _api.getJson('/v1/me'),
      ]);
      await _storage.saveEmergencyDisplay(buildEmergencyDisplay(
        critical: results[0],
        contacts: results[1],
        me: results[2],
      ));
    } catch (_) {
      // Offline or API hiccup: keep whatever snapshot was saved last.
    }
  }

  /// Needs a step-up token (purpose `pickup_token`) — see StepUpService.obtain.
  Future<Map<String, Object?>> generateShareCode({
    required String stepUpToken,
    int durationDays = 30,
    String scope = 'read_write',
  }) {
    return _api.postJson(
      '/v1/patients/me/share-codes',
      body: <String, Object?>{
        'grant_duration_days': durationDays,
        'scope': scope,
      },
      headers: <String, String>{'X-Step-Up-Token': stepUpToken},
    );
  }

  Future<Map<String, Object?>> listGrants() =>
      _api.getJson('/v1/patients/me/access-grants');

  Future<void> revokeGrant(String grantId) =>
      _api.delete('/v1/patients/me/access-grants/$grantId');

  Future<Map<String, Object?>> getMedicalHistory({String type = 'all'}) =>
      _api.getJson(
        '/v1/patients/me/medical-history',
        query: <String, Object?>{'type': type},
      );

  Future<void> setEncounterVisibility(String encounterId, String visibility) {
    return _api.patchJson(
      '/v1/patients/me/encounters/$encounterId/visibility',
      body: <String, Object?>{'visibility': visibility},
    );
  }

  Future<Map<String, Object?>> listPrescriptions() =>
      _api.getJson('/v1/patients/me/prescriptions');

  /// Needs a step-up token (purpose `pickup_token`) — see StepUpService.obtain.
  Future<Map<String, Object?>> generatePickupToken(String prescriptionId, {required String stepUpToken}) {
    return _api.postJson(
      '/v1/patients/me/prescriptions/$prescriptionId/pickup-tokens',
      headers: <String, String>{'X-Step-Up-Token': stepUpToken},
    );
  }

  Future<Map<String, Object?>> getPrescription(String prescriptionId) =>
      _api.getJson('/v1/patients/me/prescriptions/$prescriptionId');

  Future<Map<String, Object?>> searchDoctors({String query = '', String? specialty, String? governorate}) =>
      _api.getJson('/v1/doctors', query: <String, Object?>{
        if (query.length >= 2) 'query': query,
        'specialty': ?specialty,
        'governorate': ?governorate,
      });

  Future<Map<String, Object?>> doctorSlots(String doctorId, {required String from}) =>
      _api.getJson('/v1/doctors/$doctorId/slots', query: <String, Object?>{'from': from, 'days': 7});

  Future<Map<String, Object?>> listAppointments() => _api.getJson('/v1/appointments');

  Future<Map<String, Object?>> bookAppointment({
    required String doctorId,
    required String startsAt,
    required bool shareRecord,
    required String idempotencyKey,
    String reason = '',
    String visitType = 'new',
  }) =>
      _api.postJson(
        '/v1/appointments',
        body: <String, Object?>{
          'doctor_id': doctorId,
          'starts_at': startsAt,
          'share_record': shareRecord,
          if (visitType != 'new') 'visit_type': visitType,
          if (reason.isNotEmpty) 'reason': reason,
        },
        idempotencyKey: idempotencyKey,
      );

  Future<Map<String, Object?>> rescheduleAppointment(String id, {required String startsAt}) =>
      _api.postJson('/v1/appointments/$id/reschedule', body: <String, Object?>{'starts_at': startsAt});

  Future<Map<String, Object?>> cancelAppointment(String id) => _api.postJson('/v1/appointments/$id/cancel');

  /// Changing the kind of visit changes the price; what was paid too much comes back.
  Future<Map<String, Object?>> setVisitType(String id, String type) =>
      _api.postJson('/v1/appointments/$id/visit-type', body: <String, Object?>{'visit_type': type});

  Future<Map<String, Object?>> checkInAppointment(String id) => _api.postJson('/v1/appointments/$id/check-in');

  Future<Map<String, Object?>> listDoses() => _api.getJson('/v1/patients/me/doses');

  /// [status] is `taken`, `skipped`, or null to take an answer back.
  Future<Map<String, Object?>> recordDose({
    required String scheduleId,
    required String dueAt,
    required String? status,
  }) =>
      _api.putJson(
        '/v1/patients/me/doses',
        body: <String, Object?>{'schedule_id': scheduleId, 'due_at': dueAt, 'status': status},
      );

  Future<Map<String, Object?>> listMedicationSchedules() => _api.getJson('/v1/patients/me/medication-schedules');

  Future<Map<String, Object?>> addMedicationSchedule({
    required String name,
    required String dose,
    required List<String> times,
    String? endDate,
  }) =>
      _api.postJson(
        '/v1/patients/me/medication-schedules',
        body: <String, Object?>{'name': name, 'dose': dose, 'times': times, 'end_date': ?endDate},
      );

  /// Any of `active`, `remind`, `snooze_minutes` and `times`.
  Future<Map<String, Object?>> updateMedicationSchedule(String id, Map<String, Object?> patch) =>
      _api.patchJson('/v1/patients/me/medication-schedules/$id', body: patch);

  Future<Map<String, Object?>> snoozeDose({required String scheduleId, required String dueAt}) =>
      _api.postJson('/v1/patients/me/doses/snooze', body: <String, Object?>{'schedule_id': scheduleId, 'due_at': dueAt});

  /// The last seven days: planned and taken doses, and full days in a row.
  Future<Map<String, Object?>> adherence() => _api.getJson('/v1/patients/me/adherence');

  Future<void> deleteMedicationSchedule(String id) => _api.delete('/v1/patients/me/medication-schedules/$id');

  Future<Map<String, Object?>> searchMedicines(String query) =>
      _api.getJson('/v1/ref/drugs', query: <String, Object?>{'query': query, 'limit': 10});

  Future<Map<String, Object?>> medicineAlternatives(String drugId) =>
      _api.getJson('/v1/ref/drugs', query: <String, Object?>{'equivalent_to': drugId, 'limit': 10});

  Future<Map<String, Object?>> listAccessLog() => _api.getJson('/v1/patients/me/access-log');

  Future<Map<String, Object?>> grantConsent(String type, {bool granted = true}) {
    return _api.postJson(
      '/v1/patients/me/consents',
      body: <String, Object?>{'type': type, 'version': '1.0', 'granted': granted},
    );
  }

  Future<List<Map<String, Object?>>> searchAllergens(String query) async {
    final Map<String, Object?> res = await _api.getJson(
      '/v1/ref/allergens',
      query: <String, Object?>{'query': query, 'limit': 6},
    );
    return (res['data']! as List<Object?>).cast<Map<String, Object?>>();
  }

  Future<void> addAllergy({
    required String type,
    required String? code,
    required String? freeText,
    required String severity,
    required String reaction,
  }) async {
    await _api.postJson(
      '/v1/patients/me/allergies',
      body: <String, Object?>{
        'allergen_type': type,
        'allergen_code': code,
        'free_text': freeText,
        'severity': severity,
        'reaction': reaction.isEmpty ? null : reaction,
      },
    );
  }

  Future<Map<String, Object?>> listEmergencyContacts() =>
      _api.getJson('/v1/patients/me/emergency-contacts');

  Future<Map<String, Object?>> addEmergencyContact({
    required String fullName,
    required String relationship,
    required String phone,
    required int priority,
    bool shareWithEmergency = true,
  }) {
    return _api.postJson(
      '/v1/patients/me/emergency-contacts',
      body: <String, Object?>{
        'full_name': fullName,
        'relationship': relationship,
        'phone': phone,
        'priority': priority,
        'share_with_emergency': shareWithEmergency,
      },
    );
  }

  /// PATCH only the fields that changed (the API rejects an empty body).
  Future<void> updateEmergencyContact(
    String id, {
    String? fullName,
    String? relationship,
    String? phone,
    int? priority,
    bool? shareWithEmergency,
  }) async {
    final Map<String, Object?> body = <String, Object?>{
      'full_name': ?fullName,
      'relationship': ?relationship,
      'phone': ?phone,
      'priority': ?priority,
      'share_with_emergency': ?shareWithEmergency,
    };
    if (body.isEmpty) return;
    await _api.patchJson('/v1/patients/me/emergency-contacts/$id', body: body);
  }

  Future<void> deleteEmergencyContact(String id) =>
      _api.delete('/v1/patients/me/emergency-contacts/$id');

  Future<Map<String, Object?>> createAssistantSession(String locale) {
    return _api.postJson(
      '/v1/assistant/sessions',
      body: <String, Object?>{'locale': locale},
    );
  }

  Future<Map<String, Object?>> sendAssistantMessage({
    required String sessionId,
    required String text,
    required String clientMessageId,
  }) {
    return _api.postJson(
      '/v1/assistant/sessions/$sessionId/messages',
      body: <String, Object?>{
        'text': text,
        'client_message_id': clientMessageId,
      },
    );
  }

  Future<Map<String, Object?>> explainPrescription(
    String prescriptionId, {
    String locale = 'ar',
  }) {
    return _api.getJson(
      '/v1/patients/me/prescriptions/$prescriptionId/explain',
      query: <String, Object?>{'locale': locale},
    );
  }

  Future<Map<String, Object?>> smartSearch(
    String query, {
    String locale = 'ar',
  }) {
    return _api.getJson(
      '/v1/ai/smart-search',
      query: <String, Object?>{'q': query, 'locale': locale},
    );
  }

  Future<Map<String, Object?>> analyzeLabReport({
    required List<int> imageBytes,
    String locale = 'ar',
  }) async {
    final FormData formData = FormData();
    formData.fields.add(MapEntry<String, String>('locale', locale));
    formData.files.add(
      MapEntry<String, MultipartFile>(
        'image',
        MultipartFile.fromBytes(imageBytes, filename: 'lab_report.jpg'),
      ),
    );
    return _api.postMultipart(
      '/v1/ai/vision/lab-report',
      formData: formData,
      idempotencyKey: uuidV4(),
    );
  }

  Future<Map<String, Object?>> digitizePaperRx({
    required List<int> imageBytes,
    String locale = 'ar',
  }) async {
    final FormData formData = FormData();
    formData.fields.add(MapEntry<String, String>('locale', locale));
    formData.files.add(
      MapEntry<String, MultipartFile>(
        'image',
        MultipartFile.fromBytes(imageBytes, filename: 'paper_rx.jpg'),
      ),
    );
    return _api.postMultipart(
      '/v1/ai/vision/prescription-ocr',
      formData: formData,
      idempotencyKey: uuidV4(),
    );
  }

  Future<Map<String, Object?>> scanMedicineBox({
    required List<int> imageBytes,
    String locale = 'ar',
  }) async {
    final FormData formData = FormData();
    formData.fields.add(MapEntry<String, String>('locale', locale));
    formData.files.add(
      MapEntry<String, MultipartFile>(
        'image',
        MultipartFile.fromBytes(imageBytes, filename: 'med_box.jpg'),
      ),
    );
    return _api.postMultipart(
      '/v1/ai/vision/medicine-box',
      formData: formData,
      idempotencyKey: uuidV4(),
    );
  }

  Future<Map<String, Object?>> checkChronicAnomalies({
    required List<Map<String, Object?>> readings,
  }) {
    return _api.postJson(
      '/v1/patients/me/chronic-anomalies',
      body: <String, Object?>{'readings': readings},
    );
  }

  /// The poses to photograph, in order. The server checks each photo against its pose.
  Future<({String id, List<String> poses})> startFaceChallenge() async {
    final Map<String, Object?> challenge = await _api.getJson(
      '/v1/biometric/challenge',
      query: const <String, Object?>{'purpose': 'enroll'},
    );
    final Object? sequence = challenge['sequence'];
    return (
      id: challenge['challenge_id']?.toString() ?? '',
      poses: sequence is List<Object?>
          ? sequence.map((Object? p) => p.toString()).toList()
          : const <String>[],
    );
  }

  Future<void> giveFaceConsent() async {
    await _api.postJson(
      '/v1/patients/me/consents',
      body: const <String, Object?>{'type': 'biometric_face', 'version': '1.0', 'granted': true},
    );
  }

  Future<Map<String, Object?>> enrollFaceFrames({
    required String challengeId,
    required List<List<int>> jpegFrames,
    required String idempotencyKey,
  }) async {
    final FormData formData = FormData()
      ..fields.add(MapEntry<String, String>('challenge_id', challengeId));
    for (int i = 0; i < jpegFrames.length; i++) {
      formData.files.add(
        MapEntry<String, MultipartFile>(
          'frames',
          MultipartFile.fromBytes(jpegFrames[i], filename: 'frame_$i.jpg'),
        ),
      );
    }
    return _api.postMultipart(
      '/v1/patients/me/biometrics/face',
      formData: formData,
      idempotencyKey: idempotencyKey,
    );
  }
}

String _loc(Object? v, {bool ar = true}) {
  if (v is Map) return (v[ar ? 'ar' : 'en'] ?? v['ar'] ?? v['en'] ?? '').toString();
  return v?.toString() ?? '';
}

/// How often a medicine is taken, in words.
String frequencyLabel(String f, bool ar) => switch (f) {
      'once_daily' => ar ? 'مرة في اليوم' : 'once daily',
      'twice_daily' => ar ? 'مرتين في اليوم' : 'twice daily',
      'three_times_daily' => ar ? '3 مرات في اليوم' : '3 times daily',
      'four_times_daily' => ar ? '4 مرات في اليوم' : '4 times daily',
      'every_x_hours' => ar ? 'كل كام ساعة' : 'every few hours',
      'at_bedtime' => ar ? 'قبل النوم' : 'at bedtime',
      'as_needed' => ar ? 'عند اللزوم' : 'as needed',
      'once' => ar ? 'مرة واحدة' : 'once',
      'weekly' => ar ? 'مرة في الأسبوع' : 'weekly',
      _ => f,
    };

/// "500 mg · twice_daily" as the API stores it, with the frequency in words.
String doseLabel(Object? text, bool ar) =>
    (text?.toString() ?? '').split(' · ').map((String p) => frequencyLabel(p, ar)).join(' · ');

/// Flattens critical-info + contacts + profile into the small JSON the offline card renders.
/// Only contacts the patient allowed paramedics to see are included, ordered by priority.
Map<String, Object?> buildEmergencyDisplay({
  required Map<String, Object?> critical,
  required Map<String, Object?> contacts,
  required Map<String, Object?> me,
}) {
  List<Map<Object?, Object?>> maps(Object? v) =>
      v is List ? v.whereType<Map<Object?, Object?>>().toList() : <Map<Object?, Object?>>[];
  final Object? bt = critical['blood_type'];
  final List<Map<String, Object?>> shared = maps(contacts['data'])
      .where((Map<Object?, Object?> c) => c['share_with_emergency'] == true)
      .map((Map<Object?, Object?> c) => <String, Object?>{
            'name': c['full_name'],
            'phone': c['phone'],
            'priority': c['priority'],
          })
      .toList()
    ..sort((Map<String, Object?> a, Map<String, Object?> b) =>
        ((a['priority'] as num?) ?? 9).compareTo((b['priority'] as num?) ?? 9));
  final Object? patient = me['patient'];
  return <String, Object?>{
    'name': me['full_name'],
    'mrn': patient is Map ? patient['mrn'] : null,
    'blood_type': bt is Map ? bt['value'] : null,
    'allergies': maps(critical['allergies'])
        .map((Map<Object?, Object?> a) => <String, Object?>{
              'name': a['allergen'] is Map ? _loc((a['allergen']! as Map<Object?, Object?>)['name']) : (a['free_text'] ?? ''),
              'severity': a['severity'],
              'reaction': a['reaction'],
            })
        .toList(),
    'conditions': maps(critical['chronic_conditions']).map((Map<Object?, Object?> c) => _loc(c['name'])).toList(),
    'medications': maps(critical['current_medications'])
        .map((Map<Object?, Object?> m) => '${(m['drug'] is Map ? (m['drug']! as Map<Object?, Object?>)['display'] : '') ?? ''} ${doseLabel(m['dose_text'], true)}'.trim())
        .toList(),
    'contacts': shared,
  };
}
