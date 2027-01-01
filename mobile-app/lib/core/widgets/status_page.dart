import 'package:material_ui/material_ui.dart';

import '../theme/sh_colors.dart';
import 'page_tools.dart';

/// Full-screen state (404, offline, unexpected error): one consistent, friendly layout —
/// what happened, what you can do now, and one-tap ways forward.
class StatusPage extends StatelessWidget {
  const StatusPage({
    super.key,
    required this.icon,
    required this.tone,
    required this.title,
    required this.body,
    this.code,
    this.tipsTitle,
    this.tips = const <String>[],
    this.actions = const <Widget>[],
    this.footer,
  });

  final IconData icon;
  final Color tone;
  final String title;
  final String body;
  final String? code;
  final String? tipsTitle;
  final List<String> tips;
  final List<Widget> actions;
  final Widget? footer;

  @override
  Widget build(BuildContext context) {
    final ShColors colors = context.shColors;
    final TextTheme text = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: false,
        actions: const <Widget>[PageTools(guide: 'status')],
      ),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 28),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: TweenAnimationBuilder<double>(
                tween: Tween<double>(begin: 0, end: 1),
                duration: const Duration(milliseconds: 320),
                curve: Curves.easeOutCubic,
                builder: (BuildContext context, double t, Widget? child) =>
                    Opacity(
                      opacity: t,
                      child: Transform.translate(
                        offset: Offset(0, (1 - t) * 10),
                        child: child,
                      ),
                    ),
                child: Column(
                  children: <Widget>[
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: <Widget>[
                        Icon(
                          Icons.monitor_heart_outlined,
                          size: 18,
                          color: colors.primary,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          'SmartHealth',
                          textDirection: TextDirection.ltr,
                          style: text.labelLarge?.copyWith(
                            color: colors.mutedForeground,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 18),
                    Container(
                      padding: const EdgeInsets.fromLTRB(24, 28, 24, 24),
                      decoration: BoxDecoration(
                        color: colors.card,
                        borderRadius: BorderRadius.circular(28),
                        border: Border.all(color: colors.border),
                        boxShadow: <BoxShadow>[
                          BoxShadow(
                            color: Colors.black.withValues(alpha: 0.05),
                            blurRadius: 30,
                            offset: const Offset(0, 12),
                          ),
                        ],
                      ),
                      child: Column(
                        children: <Widget>[
                          Container(
                            width: 96,
                            height: 96,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: tone.withValues(alpha: 0.10),
                            ),
                            alignment: Alignment.center,
                            child: Container(
                              width: 70,
                              height: 70,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: tone.withValues(alpha: 0.18),
                              ),
                              child: Icon(icon, size: 34, color: tone),
                            ),
                          ),
                          const SizedBox(height: 16),
                          if (code != null) ...<Widget>[
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 4,
                              ),
                              decoration: BoxDecoration(
                                color: tone.withValues(alpha: 0.10),
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                code!,
                                textDirection: TextDirection.ltr,
                                style: text.labelMedium?.copyWith(
                                  color: tone,
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: 2,
                                ),
                              ),
                            ),
                            const SizedBox(height: 10),
                          ],
                          Text(
                            title,
                            key: const Key('status-title'),
                            textAlign: TextAlign.center,
                            style: text.headlineSmall?.copyWith(
                              fontWeight: FontWeight.w800,
                              color: colors.foreground,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            body,
                            textAlign: TextAlign.center,
                            style: text.bodyLarge?.copyWith(
                              color: colors.mutedForeground,
                              height: 1.6,
                            ),
                          ),
                          if (tips.isNotEmpty) ...<Widget>[
                            const SizedBox(height: 18),
                            Container(
                              width: double.infinity,
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                color: colors.background,
                                borderRadius: BorderRadius.circular(18),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  if (tipsTitle != null)
                                    Padding(
                                      padding: const EdgeInsets.only(bottom: 8),
                                      child: Text(
                                        tipsTitle!,
                                        style: text.titleSmall?.copyWith(
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ),
                                  for (int i = 0; i < tips.length; i++)
                                    Padding(
                                      padding: const EdgeInsets.only(bottom: 6),
                                      child: Row(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: <Widget>[
                                          CircleAvatar(
                                            radius: 10,
                                            backgroundColor: colors.card,
                                            child: Text(
                                              '${i + 1}',
                                              style: text.labelSmall?.copyWith(
                                                fontWeight: FontWeight.w800,
                                              ),
                                            ),
                                          ),
                                          const SizedBox(width: 10),
                                          Expanded(
                                            child: Text(
                                              tips[i],
                                              style: text.bodyMedium?.copyWith(
                                                color: colors.mutedForeground,
                                                height: 1.5,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                ],
                              ),
                            ),
                          ],
                          if (actions.isNotEmpty) ...<Widget>[
                            const SizedBox(height: 22),
                            Wrap(
                              alignment: WrapAlignment.center,
                              spacing: 10,
                              runSpacing: 10,
                              children: actions,
                            ),
                          ],
                        ],
                      ),
                    ),
                    if (footer != null) ...<Widget>[
                      const SizedBox(height: 14),
                      footer!,
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
