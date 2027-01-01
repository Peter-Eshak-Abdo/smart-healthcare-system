import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/platform/platform_services.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/page_tools.dart';
import '../../../core/widgets/role_emblem.dart';
import '../../../l10n/app_localizations.dart';
import '../../auth/presentation/sign_out_button.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/rx_authenticity_seal.dart';
import '../../notifications/notification_bell.dart';
import '../../../core/widgets/qr_scanner.dart';

class RxScanScreen extends ConsumerStatefulWidget {
  const RxScanScreen({super.key});

  @override
  ConsumerState<RxScanScreen> createState() => _RxScanScreenState();
}

class _RxScanScreenState extends ConsumerState<RxScanScreen> {
  final TextEditingController _rxCtrl = TextEditingController();
  final TextEditingController _codeCtrl = TextEditingController();
  bool _tamperBlocked = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _rxCtrl.dispose();
    _codeCtrl.dispose();
    super.dispose();
  }

  Future<String?> _activeFacilityId() async {
    final Map<String, Object?> me = await ref
        .read(apiClientProvider)
        .getJson('/v1/me');
    final Object? pr = me['practitioner'];
    if (pr is Map<Object?, Object?>) {
      if (pr['active_facility_id'] != null) {
        return pr['active_facility_id'].toString();
      }
      final Object? fac = pr['facilities'];
      if (fac is List && fac.isNotEmpty && fac.first is Map<Object?, Object?>) {
        return (fac.first as Map<Object?, Object?>)['id']?.toString();
      }
    }
    return null;
  }

  Future<void> _verifyPickupToken(String token) async {
    if (_busy || !token.startsWith('SH1.')) return;
    setState(() {
      _busy = true;
      _tamperBlocked = false;
      _error = null;
    });
    try {
      final String? pharmacyId = await _activeFacilityId();
      if (pharmacyId == null) return;
      final Map<String, Object?> res = await ref
          .read(apiClientProvider)
          .postJson(
            '/v1/pharmacy/prescriptions/verify',
            body: <String, Object?>{
              'mode': 'pickup_token',
              'pickup_token': token,
              'pharmacy_id': pharmacyId,
            },
          );
      final String vid = res['verification_id']?.toString() ?? '';
      final Object? rx = res['prescription'];
      final String rxId = rx is Map<Object?, Object?>
          ? (rx['id']?.toString() ?? '')
          : '';
      if (mounted && rxId.isNotEmpty) {
        await context.push('/rx/dispense/$rxId?vid=$vid');
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _tamperBlocked = e.isSignatureInvalid;
        _error = e.message;
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _verifyByPaperCode(String rxNumber, String paperCode) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _tamperBlocked = false;
      _error = null;
    });
    try {
      final String? pharmacyId = await _activeFacilityId();
      if (pharmacyId == null) return;
      final Map<String, Object?> res = await ref
          .read(apiClientProvider)
          .postJson(
            '/v1/pharmacy/prescriptions/verify',
            body: <String, Object?>{
              'mode': 'rx_code',
              'rx_number': rxNumber.toUpperCase(),
              'verification_code': paperCode.toUpperCase(),
              'pharmacy_id': pharmacyId,
              'presence': <String, Object?>{
                'method': 'sms_otp',
                'otp_request_id': null,
              },
            },
          );
      final String? otpReqId = res['otp_request_id']?.toString();
      if (otpReqId != null && mounted) {
        final bool ar = Localizations.localeOf(context).languageCode == 'ar';
        setState(() {
          _error = ar
              ? 'تم إرسال كود تحقق على رقم المريض المسجل.'
              : 'An SMS verification code was sent to the patient.';
        });
        return;
      }
      final String vid = res['verification_id']?.toString() ?? '';
      final Object? rx = res['prescription'];
      final String rxId = rx is Map<Object?, Object?> ? (rx['id']?.toString() ?? '') : '';
      if (mounted && rxId.isNotEmpty) {
        await context.push('/rx/dispense/$rxId?vid=$vid');
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _tamperBlocked = e.isSignatureInvalid;
        _error = e.message;
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;

    return Scaffold(
      appBar: AppBar(
        leading: const RoleEmblem(),
        title: Text(l10n.modePharmacist),
        actions: const <Widget>[PageTools(guide: 'rx-scan'), NotificationBell(), SignOutButton()],
      ),
      body: ShAdaptiveBody(
        child: SafeArea(
          child: ListView(
            padding: const EdgeInsetsDirectional.all(16),
            children: <Widget>[
              if (_tamperBlocked)
                Container(
                  margin: const EdgeInsetsDirectional.only(bottom: 14),
                  padding: const EdgeInsetsDirectional.all(20),
                  decoration: BoxDecoration(
                    color: colors.dangerSurface,
                    borderRadius: BorderRadius.circular(ShRadii.xl),
                    border: Border.all(color: colors.danger, width: 3),
                  ),
                  child: Column(
                    children: <Widget>[
                      const RxAuthenticitySeal(state: RxSealState.failed, size: 140),
                      const SizedBox(height: 12),
                      Text(
                        l10n.rxTamperBlock,
                        textAlign: TextAlign.center,
                        style: ShFonts.displayStyle(
                          color: colors.danger,
                          size: 20,
                          weight: FontWeight.w800,
                        ),
                      ),
                    ],
                  ),
                ),
              if (_error != null && !_tamperBlocked)
                Text(_error!, style: TextStyle(color: colors.danger)),
              Row(
                children: <Widget>[
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                      color: colors.successSurface,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Icon(Icons.verified_user_outlined, color: colors.success),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      l10n.rxVerifyScan,
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              if (PlatformServices.supportsQrScanner)
                Container(
                  key: const Key('rx-scanner'),
                  height: 260,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(ShRadii.xl),
                    border: Border.all(color: colors.success, width: 3),
                    boxShadow: <BoxShadow>[
                      BoxShadow(
                        color: colors.success.withValues(alpha: 0.25),
                        blurRadius: 30,
                        spreadRadius: -6,
                      ),
                    ],
                  ),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(ShRadii.xl - 3),
                    child: ShQrScanner(onCode: _verifyPickupToken),
                  ),
                )
              else
                Card(
                  child: Padding(
                    padding: const EdgeInsetsDirectional.all(16),
                    child: Text(
                      l10n.platformScannerUnavailable,
                      style: TextStyle(color: colors.mutedForeground),
                    ),
                  ),
                ),
              const SizedBox(height: 18),
              ShGlassCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    Text(
                      l10n.rxManualTitle,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      key: const Key('rx-number'),
                      controller: _rxCtrl,
                      textDirection: TextDirection.ltr,
                      style: ShFonts.monoStyle(color: colors.foreground, size: 15),
                      decoration: InputDecoration(
                        hintText: AppLocalizations.of(context).rxScanHint,
                        prefixIcon: const Icon(Icons.tag, size: 20),
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      key: const Key('rx-code'),
                      controller: _codeCtrl,
                      textDirection: TextDirection.ltr,
                      style: ShFonts.monoStyle(color: colors.foreground, size: 15),
                      decoration: InputDecoration(
                        hintText: AppLocalizations.of(context).rxPaperCodeHint,
                        prefixIcon: const Icon(Icons.password, size: 20),
                      ),
                    ),
                    const SizedBox(height: 14),
                    FilledButton.icon(
                      key: const Key('rx-verify'),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(52),
                        backgroundColor: colors.success,
                        foregroundColor: colors.primaryForeground,
                      ),
                      onPressed: _busy
                          ? null
                          : () {
                              final String rxInput = _rxCtrl.text.trim();
                              final String paperCode = _codeCtrl.text.trim();
                              if (rxInput.startsWith('SH1.')) {
                                _verifyPickupToken(rxInput);
                              } else if (rxInput.isNotEmpty && paperCode.isNotEmpty) {
                                _verifyByPaperCode(rxInput, paperCode);
                              }
                            },
                      icon: const Icon(Icons.verified_outlined),
                      label: Text(l10n.rxDispenseBtn),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
