import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../patient/data/patient_repository.dart';

const String _keepSlot = 'sh-card-keep';

/// Whether the emergency card stays on this device after signing out. A phone belongs to one person and its card is for
/// whoever finds them, so there it stays; a browser can be a shared computer, so there the owner has to ask for it.
bool keepsCard(SharedPreferences? p) => p?.getBool(_keepSlot) ?? !kIsWeb;

Future<void> setKeepsCard(bool keep, SharedPreferences? p) async => p?.setBool(_keepSlot, keep);

const String cardOwnerSlot = 'sh-card-owner';
bool isSomebodyElsesCard(String uid, SharedPreferences? p) => (p?.getString(cardOwnerSlot) ?? uid) != uid;

/// Saves the newest card on this device. Without a connection the saved one stays as it is. An answer without the
/// readable part (an older server) is not a fresh card.
Future<bool> keepCardFresh(PatientRepository patients) async {
  try {
    final Map<String, Object?> card = await patients.syncEmergencyCard();
    return card['snapshot'] is Map;
  } catch (_) {
    return false;
  }
}
