import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../l10n/app_localizations.dart';
import '../errors/describe_problem.dart';
import '../theme/sh_colors.dart';

IconData problemIcon(ProblemCategory c) => switch (c) {
  ProblemCategory.network => Icons.wifi_off_rounded,
  ProblemCategory.maintenance => Icons.build_circle_outlined,
  ProblemCategory.rateLimit => Icons.hourglass_bottom_rounded,
  ProblemCategory.auth => Icons.key_rounded,
  ProblemCategory.validation => Icons.edit_note_rounded,
  ProblemCategory.conflict => Icons.people_alt_outlined,
  ProblemCategory.notFound => Icons.travel_explore_rounded,
  ProblemCategory.forbidden => Icons.shield_outlined,
  ProblemCategory.server => Icons.cloud_off_rounded,
};

Color problemTone(ProblemCategory c, ShColors colors) => switch (c) {
  ProblemCategory.network ||
  ProblemCategory.maintenance ||
  ProblemCategory.rateLimit => colors.warning,
  ProblemCategory.forbidden || ProblemCategory.server => colors.danger,
  _ => colors.primary,
};

/// Friendly, actionable inline error: what happened, what to do now, which fields to fix,
/// one-tap next step and a copyable reference for support.
class ShProblemCard extends StatefulWidget {
  const ShProblemCard({
    super.key,
    required this.error,
    this.onRetry,
    this.onHome,
  });

  final Object error;
  final VoidCallback? onRetry;
  final VoidCallback? onHome;

  @override
  State<ShProblemCard> createState() => _ShProblemCardState();
}

class _ShProblemCardState extends State<ShProblemCard> {
  bool _showRef = false;
  bool _copied = false;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final DescribedProblem p = describeProblem(widget.error, l10n);
    final Color tone = problemTone(p.category, colors);
    final TextTheme text = Theme.of(context).textTheme;
    final List<ProblemAction> actions = p.actions
        .where(
          (ProblemAction a) =>
              a != ProblemAction.retry || widget.onRetry != null,
        )
        .toList();

    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: 1),
      duration: const Duration(milliseconds: 260),
      curve: Curves.easeOutCubic,
      builder: (BuildContext context, double t, Widget? child) => Opacity(
        opacity: t,
        child: Transform.translate(
          offset: Offset(0, (1 - t) * -6),
          child: child,
        ),
      ),
      child: Semantics(
        liveRegion: true,
        container: true,
        child: Container(
          key: const Key('problem-card'),
          margin: const EdgeInsetsDirectional.only(bottom: 14),
          clipBehavior: Clip.antiAlias,
          // A rounded border must have one colour; the accent edge is a separate bar below.
          decoration: BoxDecoration(
            color: tone.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: tone.withValues(alpha: 0.25)),
          ),
          child: Stack(
            children: <Widget>[
              PositionedDirectional(
                start: 0,
                top: 0,
                bottom: 0,
                width: 5,
                child: ColoredBox(color: tone),
              ),
              Padding(
                padding: const EdgeInsetsDirectional.fromSTEB(18, 14, 14, 12),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(
                        color: tone.withValues(alpha: 0.15),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Icon(
                        problemIcon(p.category),
                        color: tone,
                        size: 22,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            p.title,
                            key: const Key('problem-title'),
                            style: text.titleSmall?.copyWith(
                              fontWeight: FontWeight.w700,
                              color: colors.foreground,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text.rich(
                            TextSpan(
                              children: <InlineSpan>[
                                TextSpan(
                                  text: '${l10n.errWhatNow} ',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                TextSpan(text: p.help),
                              ],
                            ),
                            style: text.bodyMedium?.copyWith(
                              color: colors.mutedForeground,
                              height: 1.5,
                            ),
                          ),
                          if (p.fields.isNotEmpty) ...<Widget>[
                            const SizedBox(height: 8),
                            for (final ProblemFieldIssue f in p.fields)
                              Padding(
                                padding: const EdgeInsetsDirectional.only(
                                  bottom: 4,
                                ),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: <Widget>[
                                    Padding(
                                      padding: const EdgeInsetsDirectional.only(
                                        top: 7,
                                        end: 8,
                                      ),
                                      child: CircleAvatar(
                                        radius: 3,
                                        backgroundColor: tone,
                                      ),
                                    ),
                                    Expanded(
                                      child: Text.rich(
                                        TextSpan(
                                          children: <InlineSpan>[
                                            TextSpan(
                                              text: '${f.label}: ',
                                              style: const TextStyle(
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                            TextSpan(text: f.message),
                                          ],
                                        ),
                                        style: text.bodyMedium?.copyWith(
                                          color: colors.foreground,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                          ],
                          if (actions.isNotEmpty) ...<Widget>[
                            const SizedBox(height: 10),
                            Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              children: <Widget>[
                                for (int i = 0; i < actions.length; i++)
                                  _actionButton(
                                    context,
                                    actions[i],
                                    i == 0,
                                    l10n,
                                    colors,
                                  ),
                              ],
                            ),
                          ],
                          if (p.requestId != null) ...<Widget>[
                            const SizedBox(height: 6),
                            InkWell(
                              borderRadius: BorderRadius.circular(8),
                              onTap: () => setState(() => _showRef = !_showRef),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(
                                  vertical: 4,
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: <Widget>[
                                    Icon(
                                      _showRef
                                          ? Icons.expand_less_rounded
                                          : Icons.expand_more_rounded,
                                      size: 18,
                                      color: colors.mutedForeground,
                                    ),
                                    Text(
                                      l10n.errSupportDetails,
                                      style: text.bodySmall?.copyWith(
                                        color: colors.mutedForeground,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            if (_showRef)
                              Row(
                                children: <Widget>[
                                  Flexible(
                                    child: Text(
                                      '${l10n.errReference} ${p.requestId}',
                                      textDirection: TextDirection.ltr,
                                      style: text.bodySmall?.copyWith(
                                        fontFamily: 'monospace',
                                        color: colors.mutedForeground,
                                      ),
                                    ),
                                  ),
                                  TextButton.icon(
                                    onPressed: () async {
                                      await Clipboard.setData(
                                        ClipboardData(text: p.requestId!),
                                      );
                                      if (mounted) {
                                        setState(() => _copied = true);
                                      }
                                    },
                                    icon: Icon(
                                      _copied
                                          ? Icons.check_rounded
                                          : Icons.copy_rounded,
                                      size: 16,
                                    ),
                                    label: Text(
                                      _copied ? l10n.errCopied : l10n.errCopy,
                                    ),
                                  ),
                                ],
                              ),
                          ],
                        ],
                      ),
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

  Widget _actionButton(
    BuildContext context,
    ProblemAction a,
    bool primary,
    AppLocalizations l10n,
    ShColors colors,
  ) {
    final (String label, IconData icon, VoidCallback? onTap) = switch (a) {
      ProblemAction.retry => (
        l10n.errActionRetry,
        Icons.refresh_rounded,
        widget.onRetry,
      ),
      ProblemAction.login => (
        l10n.errActionLogin,
        Icons.login_rounded,
        () => context.go('/login'),
      ),
      ProblemAction.register => (
        l10n.errActionRegister,
        Icons.person_add_alt_1_rounded,
        () => context.go('/register'),
      ),
      ProblemAction.home => (
        l10n.errActionHome,
        Icons.home_outlined,
        widget.onHome ??
            () => context.canPop() ? context.pop() : context.go('/login'),
      ),
      ProblemAction.wait => (
        l10n.errActionWait,
        Icons.hourglass_bottom_rounded,
        null,
      ),
    };
    if (a == ProblemAction.wait) {
      return Chip(
        avatar: Icon(icon, size: 16, color: colors.mutedForeground),
        label: Text(label),
        visualDensity: VisualDensity.compact,
      );
    }
    return primary
        ? FilledButton.icon(
            key: Key('problem-action-${a.name}'),
            onPressed: onTap,
            icon: Icon(icon, size: 18),
            label: Text(label),
            style: FilledButton.styleFrom(visualDensity: VisualDensity.compact),
          )
        : OutlinedButton.icon(
            key: Key('problem-action-${a.name}'),
            onPressed: onTap,
            icon: Icon(icon, size: 18),
            label: Text(label),
            style: OutlinedButton.styleFrom(
              visualDensity: VisualDensity.compact,
            ),
          );
  }
}
