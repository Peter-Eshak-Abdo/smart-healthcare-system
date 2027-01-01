
import 'package:camera/camera.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smarthealth_mobile/features/auth/data/auth_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/platform/platform_services.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/services/haptic_service.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/page_tools.dart';
import '../../../core/widgets/face_mesh_scanner.dart';
import '../../../l10n/app_localizations.dart';
import '../data/patient_repository.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../core/network/uuid.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/platform/temp_file_cleaner.dart';

class FaceEnrollmentScreen extends ConsumerStatefulWidget {
  const FaceEnrollmentScreen({super.key});

  @override
  ConsumerState<FaceEnrollmentScreen> createState() =>
      _FaceEnrollmentScreenState();
}

class _FaceEnrollmentScreenState extends ConsumerState<FaceEnrollmentScreen> {
  CameraController? _camera;
  bool _capturing = false;
  String? _status;
  String? _instruction;
  int _step = 0;

  @override
  void initState() {
    super.initState();
    _initCamera();
  }

  Future<void> _initCamera() async {
    if (!PlatformServices.supportsCamera) return;
    try {
      final List<CameraDescription> cameras = await availableCameras();
      final CameraDescription front = cameras.firstWhere(
        (CameraDescription c) => c.lensDirection == CameraLensDirection.front,
        orElse: () => cameras.first,
      );
      final CameraController ctrl = CameraController(
        front,
        ResolutionPreset.medium,
        enableAudio: false,
      );
      await ctrl.initialize();
      if (!mounted) {
        await ctrl.dispose();
        return;
      }
      setState(() => _camera = ctrl);
    } catch (_) {
      if (mounted) {
        setState(() => _status = AppLocalizations.of(context).platformCameraUnavailable);
      }
    }
  }

  @override
  void dispose() {
    _camera?.dispose();
    super.dispose();
  }

  /// Photographs each requested pose after a short countdown: nobody can tap while looking away.
  Future<void> _captureAndEnroll() async {
    final CameraController? cam = _camera;
    if (cam == null || !cam.value.isInitialized || _capturing) return;
    final AppLocalizations l10n = AppLocalizations.of(context);
    setState(() {
      _capturing = true;
      _status = null;
    });

    try {
      final PatientRepository repo = PatientRepository(
        api: ref.read(apiClientProvider),
        encryptedStorage: ref.read(encryptedStorageProvider),
      );
      await repo.giveFaceConsent();
      final ({String id, List<String> poses}) challenge = await repo.startFaceChallenge();
      final List<List<int>> frames = <List<int>>[];
      for (final (int i, String pose) in challenge.poses.indexed) {
        for (int left = 3; left > 0; left--) {
          if (!mounted) return;
          setState(() {
            _step = i + 1;
            _instruction = '${_poseText(pose, l10n)} · $left';
          });
          await Future<void>.delayed(const Duration(seconds: 1));
        }
        final XFile raw = await cam.takePicture();
        frames.add(
          await PlatformServices.compressJpegSafely(await raw.readAsBytes(), quality: 82),
        );
        await deleteTempFileSafely(raw.path);
      }
      if (mounted) setState(() => _instruction = l10n.patientFaceChecking);
      await repo.enrollFaceFrames(
        challengeId: challenge.id,
        jpegFrames: frames,
        idempotencyKey: uuidV4(),
      );
      await HapticService.medium();
      if (mounted) context.pop();
    } on ApiException catch (e) {
      if (mounted) setState(() => _status = _hintText(e, l10n) ?? describeAuthError(e, l10n));
    } catch (e) {
      if (mounted) setState(() => _status = describeAuthError(e, l10n));
    } finally {
      if (mounted) {
        setState(() {
          _capturing = false;
          _instruction = null;
        });
      }
    }
  }

  String _poseText(String pose, AppLocalizations l10n) => switch (pose) {
    'turn_left' => l10n.patientFacePoseLeft,
    'turn_right' => l10n.patientFacePoseRight,
    _ => l10n.patientFacePoseStraight,
  };

  /// The server says what was wrong with the photo; turn that into something the user can do.
  String? _hintText(ApiException e, AppLocalizations l10n) => switch (e.message) {
    'move_closer' => l10n.patientFaceHintCloser,
    'more_light' => l10n.patientFaceHintLight,
    'less_light' => l10n.patientFaceHintGlare,
    'hold_still' => l10n.patientFaceHintStill,
    'look_straight' => l10n.patientFacePoseStraight,
    _ => null,
  };

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;

    return Scaffold(
      appBar: AppBar(title: Text(l10n.patientFaceEnrolCta), actions: const <Widget>[PageTools(guide: 'face')]),
      body: ShAdaptiveBody(
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsetsDirectional.all(20),
            child: Column(
              children: <Widget>[
                Expanded(
                  child: Center(
                    child: Stack(
                      alignment: Alignment.center,
                      children: <Widget>[
                        if (_camera != null && _camera!.value.isInitialized)
                          ClipOval(
                            child: SizedBox(
                              width: 240,
                              height: 240,
                              child: CameraPreview(_camera!),
                            ),
                          ),
                        FaceMeshScanner3D(
                          key: const Key('face-frame'),
                          hint: _instruction ?? _status ?? l10n.patientFaceHint,
                          phase: _capturing
                              ? ScanPhase.capturing
                              : _status != null
                              ? ScanPhase.failed
                              : (_camera != null && _camera!.value.isInitialized)
                              ? ScanPhase.aligned
                              : ScanPhase.searching,
                          livenessStep: _step,
                        ),
                      ],
                    ),
                  ),
                ),
                if (!PlatformServices.supportsCamera)
                  Padding(
                    padding: const EdgeInsetsDirectional.only(bottom: 12),
                    child: Text(
                      l10n.platformCameraUnavailable,
                      style: TextStyle(
                        color: colors.mutedForeground,
                        fontSize: 13,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ),
                if (_status != null)
                  Padding(
                    padding: const EdgeInsetsDirectional.only(bottom: 12),
                    child: Text(
                      _status!,
                      style: TextStyle(color: colors.danger, fontSize: 13),
                    ),
                  ),
                Text(
                  key: const Key('face-consent'),
                  l10n.patientFaceConsent,
                  style: TextStyle(color: colors.mutedForeground, fontSize: 13),
                ),
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    key: const Key('face-start'),
                    onPressed: _capturing || _camera == null
                        ? null
                        : _captureAndEnroll,
                    child: Text(_capturing ? '…' : l10n.patientFaceEnrolCta),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
