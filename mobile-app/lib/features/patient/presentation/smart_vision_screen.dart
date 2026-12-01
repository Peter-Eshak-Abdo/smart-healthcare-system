import 'package:material_ui/material_ui.dart';

import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../core/widgets/smart_vision_scanner.dart';

/// Smart Vision Scanner (lab report / paper prescription / medicine box). The viewfinder, mode
/// switcher and framing are live; the AI analysis step has no backend endpoint yet, so capture is
/// shown as "coming soon" instead of pretending to analyse anything.
class SmartVisionScreen extends StatefulWidget {
  const SmartVisionScreen({super.key});

  @override
  State<SmartVisionScreen> createState() => _SmartVisionScreenState();
}

class _SmartVisionScreenState extends State<SmartVisionScreen> {
  VisionMode _mode = VisionMode.lab;

  @override
  Widget build(BuildContext context) {
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final ShColors c = context.shColors;
    final String hint = switch (_mode) {
      VisionMode.lab => ar ? 'حطّ ورقة التحليل جوّه الإطار وخلّي الإضاءة كويسة.' : 'Place the lab report inside the frame in good light.',
      VisionMode.paperRx => ar ? 'صوّر الروشتة كلها من فوق من غير ظل.' : 'Capture the whole prescription from above, no shadows.',
      VisionMode.medicineBox => ar ? 'وجّه الكاميرا على اسم الدواء والتركيز على العلبة.' : 'Point at the medicine name and strength on the box.',
    };
    return Scaffold(
      appBar: AppBar(title: Text(ar ? 'الماسح الذكي' : 'Smart scanner')),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: ListView(
              padding: const EdgeInsetsDirectional.all(16),
              children: <Widget>[
                SmartVisionScanner(
                  mode: _mode,
                  onModeChanged: (VisionMode m) => setState(() => _mode = m),
                  child: Center(
                    child: Icon(_mode.icon, size: 72, color: c.mutedForeground.withValues(alpha: 0.35)),
                  ),
                ),
                const SizedBox(height: 14),
                Text(hint, style: Theme.of(context).textTheme.bodyLarge),
                const SizedBox(height: 16),
                ShGlassCard(
                  child: Row(
                    children: <Widget>[
                      Icon(Icons.auto_awesome, color: c.ai),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          ar
                              ? 'تحليل الصورة بالذكاء الاصطناعي هيتفعّل قريباً. لحد دلوقتي اسأل المساعد أو كلّم دكتورك.'
                              : 'AI image analysis is coming soon. For now, ask the assistant or talk to your doctor.',
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                FilledButton.icon(
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56)),
                  onPressed: null,
                  icon: const Icon(Icons.camera_alt_outlined),
                  label: Text(ar ? 'صوّر (قريباً)' : 'Capture (soon)'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
