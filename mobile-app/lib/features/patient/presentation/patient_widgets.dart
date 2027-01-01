import 'package:intl/intl.dart' hide TextDirection;
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/describe_problem.dart';
import '../../../core/time/cairo_time.dart';
import '../../../core/widgets/sh_surfaces.dart';
import '../../../l10n/app_localizations.dart';

export '../data/patient_repository.dart' show Json, jsonList, jsonMap, patientRepositoryProvider;

/// Dates with 0-9 digits in Arabic too, like the rest of the app.
String formatDate(DateTime d, String pattern, String locale) =>
    (DateFormat(pattern, locale)..useNativeDigits = false).format(d);

String cairoFormat(BuildContext context, Object? iso, String pattern) {
  final DateTime? at = DateTime.tryParse('$iso');
  if (at == null) return '';
  final String lang = Localizations.localeOf(context).languageCode;
  return formatDate(toCairo(at), lang == 'en' ? pattern.replaceAll('،', ',') : pattern, lang);
}

/// Says what went wrong in the user's language.
void showProblem(BuildContext context, Object error) {
  final DescribedProblem p = describeProblem(error, AppLocalizations.of(context));
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(p.title)));
}

class PatientSection extends StatelessWidget {
  const PatientSection({super.key, required this.icon, required this.title, required this.children, this.action});

  final IconData icon;
  final String title;
  final Widget? action;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsetsDirectional.only(bottom: 16),
        child: ShGlassCard(
          // Lists and switches inside draw their touch effect on this.
          child: Material(
            type: MaterialType.transparency,
            child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Wrap(
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 8,
                runSpacing: 8,
                children: <Widget>[
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Icon(icon, color: Theme.of(context).colorScheme.primary),
                      const SizedBox(width: 8),
                      Flexible(child: Text(title, style: Theme.of(context).textTheme.titleMedium)),
                    ],
                  ),
                  ?action,
                ],
              ),
              const SizedBox(height: 12),
              ...children,
            ],
            ),
          ),
        ),
      );
}
