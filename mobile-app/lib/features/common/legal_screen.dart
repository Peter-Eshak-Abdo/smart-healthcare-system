import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme/sh_colors.dart';
import '../../l10n/app_localizations.dart';
import '../../core/widgets/sh_surfaces.dart';

enum LegalDoc { terms, privacy }

/// Readable terms of use / privacy policy (same copy as the web portal).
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

    return Scaffold(
      key: Key(terms ? 'terms-screen' : 'privacy-screen'),
      appBar: AppBar(title: Text(title)),
      body: ShAdaptiveBody(
        child: SafeArea(
          child: ListView(
            padding: const EdgeInsetsDirectional.fromSTEB(20, 16, 20, 32),
            children: <Widget>[
              Row(
                children: <Widget>[
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                      color: colors.primary.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Icon(
                      terms
                          ? Icons.description_outlined
                          : Icons.verified_user_outlined,
                      color: colors.primary,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          title,
                          style: text.headlineSmall?.copyWith(
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        Text(
                          l.legalUpdated,
                          style: text.bodySmall?.copyWith(
                            color: colors.mutedForeground,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              Text(
                terms ? l.legalTermsIntro : l.legalPrivacyIntro,
                style: text.bodyLarge?.copyWith(height: 1.7),
              ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: colors.danger.withValues(alpha: 0.10),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: colors.danger.withValues(alpha: 0.30),
                  ),
                ),
                child: Row(
                  children: <Widget>[
                    Icon(
                      Icons.phone_in_talk_rounded,
                      color: colors.danger,
                      size: 18,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        l.statusEmergency,
                        style: TextStyle(
                          color: colors.danger,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              for (final (String h, String p) in _sections(l))
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: colors.card,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: colors.border),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        h,
                        style: text.titleMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        p,
                        style: text.bodyMedium?.copyWith(
                          color: colors.mutedForeground,
                          height: 1.7,
                        ),
                      ),
                    ],
                  ),
                ),
              const SizedBox(height: 8),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Icon(
                    Icons.info_outline_rounded,
                    size: 16,
                    color: colors.mutedForeground,
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      l.legalDraftNote,
                      style: text.bodySmall?.copyWith(
                        color: colors.mutedForeground,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                children: <Widget>[
                  OutlinedButton.icon(
                    onPressed: () =>
                        context.pushReplacement(terms ? '/privacy' : '/terms'),
                    icon: Icon(
                      terms
                          ? Icons.verified_user_outlined
                          : Icons.description_outlined,
                    ),
                    label: Text(terms ? l.legalReadPrivacy : l.legalReadTerms),
                  ),
                  FilledButton(
                    onPressed: () => context.canPop()
                        ? context.pop()
                        : context.go('/register'),
                    child: Text(l.legalBack),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
