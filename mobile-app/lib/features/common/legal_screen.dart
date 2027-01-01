import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/sh_colors.dart';
import '../../core/widgets/page_tools.dart';
import '../../core/widgets/sh_motion.dart';
import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';
import '../auth/presentation/auth_layout.dart' show LatticePainter;

enum LegalDoc { terms, privacy }

/// Readable terms of use / privacy policy (same copy as the web portal), laid out as numbered glass
/// cards over the Egyptian lattice so a long legal text stays scannable and calm in RTL.
class LegalScreen extends StatelessWidget {
  const LegalScreen({super.key, required this.doc});

  final LegalDoc doc;

  List<(String, String)> _sections(AppLocalizations l) => doc == LegalDoc.terms
      ? <(String, String)>[
          (l.legalTermsS1H, l.legalTermsS1P),
          (l.legalTermsS2H, l.legalTermsS2P),
          (l.legalTermsS3H, l.legalTermsS3P),
          (l.legalTermsS4H, l.legalTermsS4P),
          (l.legalTermsS5H, l.legalTermsS5P),
          (l.legalTermsS6H, l.legalTermsS6P),
          (l.legalTermsS7H, l.legalTermsS7P),
          (l.legalTermsS8H, l.legalTermsS8P),
        ]
      : <(String, String)>[
          (l.legalPrivacyS1H, l.legalPrivacyS1P),
          (l.legalPrivacyS2H, l.legalPrivacyS2P),
          (l.legalPrivacyS3H, l.legalPrivacyS3P),
          (l.legalPrivacyS4H, l.legalPrivacyS4P),
          (l.legalPrivacyS5H, l.legalPrivacyS5P),
          (l.legalPrivacyS6H, l.legalPrivacyS6P),
          (l.legalPrivacyS7H, l.legalPrivacyS7P),
          (l.legalPrivacyS8H, l.legalPrivacyS8P),
        ];

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final TextTheme text = Theme.of(context).textTheme;
    final bool terms = doc == LegalDoc.terms;
    final String title = terms ? l.legalTermsTitle : l.legalPrivacyTitle;
    final List<(String, String)> sections = _sections(l);

    return Scaffold(
      key: Key(terms ? 'terms-screen' : 'privacy-screen'),
      appBar: AppBar(title: Text(title), actions: <Widget>[PageTools(guide: terms ? 'terms' : 'privacy')]),
      body: Stack(
        children: <Widget>[
          Positioned.fill(
            child: IgnorePointer(child: CustomPaint(painter: LatticePainter(colors.primary))),
          ),
          ShAdaptiveBody(
            child: SafeArea(
              child: ListView(
                padding: const EdgeInsetsDirectional.fromSTEB(20, 16, 20, 32),
                children: <Widget>[
                  ShStaggerIn(
                    index: 0,
                    child: ShGlassCard(
                      holographic: true,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Row(
                            children: <Widget>[
                              Container(
                                width: 52,
                                height: 52,
                                decoration: BoxDecoration(
                                  gradient: LinearGradient(colors: <Color>[colors.primary, colors.ai]),
                                  borderRadius: BorderRadius.circular(16),
                                ),
                                child: Icon(
                                  terms ? Icons.description_outlined : Icons.verified_user_outlined,
                                  color: colors.primaryForeground,
                                ),
                              ),
                              const SizedBox(width: 14),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: <Widget>[
                                    Text(title, style: text.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
                                    Text(l.legalUpdated, style: text.bodySmall?.copyWith(color: colors.mutedForeground)),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          Text(terms ? l.legalTermsIntro : l.legalPrivacyIntro, style: text.bodyLarge?.copyWith(height: 1.8)),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  ShStaggerIn(
                    index: 1,
                    child: Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: colors.dangerSurface,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: colors.danger.withValues(alpha: 0.45)),
                      ),
                      child: Row(
                        children: <Widget>[
                          Icon(Icons.phone_in_talk_rounded, color: colors.danger, size: 22),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              l.statusEmergency,
                              style: TextStyle(color: colors.danger, fontWeight: FontWeight.w800, height: 1.5),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  for (int i = 0; i < sections.length; i++)
                    ShStaggerIn(
                      index: i + 2,
                      child: Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: ShGlassCard(
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Container(
                                key: Key('legal-section-${i + 1}'),
                                width: 34,
                                height: 34,
                                alignment: Alignment.center,
                                decoration: BoxDecoration(
                                  color: colors.primary.withValues(alpha: 0.14),
                                  shape: BoxShape.circle,
                                ),
                                child: Icon(Icons.bookmark_border_rounded, size: 18, color: colors.primary),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: <Widget>[
                                    // The copy already numbers its headings ("1. …"), so it is shown verbatim.
                                    Text(sections[i].$1, style: text.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                                    const SizedBox(height: 6),
                                    Text(
                                      sections[i].$2,
                                      style: text.bodyMedium?.copyWith(color: colors.mutedForeground, height: 1.8),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  const SizedBox(height: 4),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Icon(Icons.info_outline_rounded, size: 16, color: colors.mutedForeground),
                      const SizedBox(width: 6),
                      Expanded(child: Text(l.legalDraftNote, style: text.bodySmall?.copyWith(color: colors.mutedForeground))),
                    ],
                  ),
                  const SizedBox(height: 18),
                  FilledButton(
                    key: const Key('legal-back'),
                    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)),
                    onPressed: () => context.canPop() ? context.pop() : context.go('/register'),
                    child: Text(l.legalBack),
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    key: const Key('legal-switch'),
                    style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                    onPressed: () => context.pushReplacement(terms ? '/privacy' : '/terms'),
                    icon: Icon(terms ? Icons.verified_user_outlined : Icons.description_outlined),
                    label: Text(terms ? l.legalReadPrivacy : l.legalReadTerms),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
