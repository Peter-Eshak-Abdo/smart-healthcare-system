import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/medical_id_card_3d.dart';
import '../../../core/widgets/sh_logo.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../l10n/app_localizations.dart';

/// Breakpoint where the auth screens switch from a centered glass card (mobile) to the flagship
/// split layout: form on the inline-start side, brand showcase with a live 3D Medical ID card on
/// the other (Stitch screens 02a/02b + UI-08).
const double kAuthSplitBreakpoint = 900;

/// Presentation-only shell shared by login and sign-up. Owns no state or data access.
class AuthLayout extends StatelessWidget {
  const AuthLayout({
    super.key,
    required this.title,
    required this.subtitle,
    required this.child,
    this.actions = const <Widget>[],
    this.formWidth = 460,
  });

  final String title;
  final String subtitle;
  final Widget child;
  final List<Widget> actions;
  final double formWidth;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final TextTheme text = Theme.of(context).textTheme;
    final ShColors colors = context.shColors;

    final Widget form = ShGlassCard(
      radius: ShRadii.xl,
      padding: const EdgeInsetsDirectional.all(28),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 12,
            runSpacing: 12,
            children: <Widget>[
              ShLogo(name: l10n.appName, size: 42),
              ShStatusPill(
                label: l10n.authSecureBadge,
                icon: Icons.verified_user_outlined,
                tone: ShPillTone.success,
              ),
            ],
          ),
          const SizedBox(height: 26),
          Text(title, style: text.headlineLarge),
          const SizedBox(height: 6),
          Text(
            subtitle,
            style: text.bodyMedium?.copyWith(color: colors.mutedForeground),
          ),
          const SizedBox(height: 22),
          child,
        ],
      ),
    );

    return Scaffold(
      body: LayoutBuilder(
        builder: (BuildContext context, BoxConstraints box) {
          final bool split = box.maxWidth >= kAuthSplitBreakpoint;
          final Widget formColumn = SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: EdgeInsetsDirectional.symmetric(
                  horizontal: split ? 40 : 16,
                  vertical: 24,
                ),
                child: ConstrainedBox(
                  constraints: BoxConstraints(maxWidth: formWidth),
                  child: form,
                ),
              ),
            ),
          );
          return Stack(
            children: <Widget>[
              if (split)
                Row(
                  children: <Widget>[
                    Expanded(flex: 5, child: formColumn),
                    const Expanded(flex: 6, child: _Showcase()),
                  ],
                )
              else
                formColumn,
              PositionedDirectional(
                top: 8,
                end: 12,
                child: SafeArea(child: Row(children: actions)),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// Brand showcase: big logo, value proposition, the live 3D holographic Medical ID card, trust badges.
class _Showcase extends StatelessWidget {
  const _Showcase();

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final TextTheme text = Theme.of(context).textTheme;
    final ShColors colors = context.shColors;
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';

    return DecoratedBox(
      decoration: BoxDecoration(
        color: colors.card.withValues(alpha: 0.45),
        border: BorderDirectional(start: BorderSide(color: colors.border)),
      ),
      child: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsetsDirectional.all(48),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 520),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    l10n.authShowcaseKicker,
                    style: text.labelMedium?.copyWith(color: colors.info),
                  ),
                  const SizedBox(height: 8),
                  Text(l10n.authShowcaseTitle, style: text.displaySmall),
                  const SizedBox(height: 12),
                  Text(
                    l10n.authShowcaseBody,
                    style: text.bodyLarge?.copyWith(
                      color: colors.mutedForeground,
                    ),
                  ),
                  const SizedBox(height: 32),
                  MedicalIdCard3D(
                    fullName: ar ? 'أحمد حسن' : 'Ahmed Hassan',
                    mrn: 'SH-EG-000102',
                    bloodType: 'O+',
                    allergies: <String>[ar ? 'بنسلين' : 'Penicillin'],
                    qrPayload: 'SHEC1.preview',
                  ),
                  const SizedBox(height: 28),
                  Wrap(
                    spacing: 10,
                    runSpacing: 10,
                    children: <Widget>[
                      ShStatusPill(
                        label: l10n.authTrustEncrypted,
                        icon: Icons.lock_outline,
                        tone: ShPillTone.success,
                      ),
                      ShStatusPill(
                        label: l10n.authTrustSigned,
                        icon: Icons.verified_outlined,
                        tone: ShPillTone.info,
                      ),
                      ShStatusPill(
                        label: l10n.authTrustAudit,
                        icon: Icons.fact_check_outlined,
                        tone: ShPillTone.warning,
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
