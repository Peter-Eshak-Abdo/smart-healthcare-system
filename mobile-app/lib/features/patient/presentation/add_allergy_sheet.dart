import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../l10n/app_localizations.dart';
import 'patient_widgets.dart';

/// Records an allergy. A name picked from the list is stored as a code; anything else is kept as
/// written, and the safety checks read both. Pops `true` once saved.
class AddAllergySheet extends ConsumerStatefulWidget {
  const AddAllergySheet({super.key});

  @override
  ConsumerState<AddAllergySheet> createState() => _AddAllergySheetState();
}

class _AddAllergySheetState extends ConsumerState<AddAllergySheet> {
  final TextEditingController _name = TextEditingController();
  final TextEditingController _reaction = TextEditingController();
  Timer? _debounce;
  int _ticket = 0;
  List<Json> _options = const <Json>[];
  Json? _picked;
  String? _severity;
  bool _saving = false;

  String get _lang => Localizations.localeOf(context).languageCode == 'en' ? 'en' : 'ar';
  String _label(Json allergen) => (allergen['name']! as Map<Object?, Object?>)[_lang].toString();

  @override
  void dispose() {
    _debounce?.cancel();
    _name.dispose();
    _reaction.dispose();
    super.dispose();
  }

  void _typed(String text) {
    setState(() => _picked = null);
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 300), () => _suggest(text.trim()));
  }

  Future<void> _suggest(String text) async {
    final int ticket = ++_ticket;
    List<Json> found = const <Json>[];
    if (text.length >= 2) {
      try {
        found = await ref.read(patientRepositoryProvider).searchAllergens(text);
      } catch (_) {
        // The list only helps with spelling: the typed name can still be saved without it.
      }
    }
    if (mounted && ticket == _ticket) setState(() => _options = found);
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await ref.read(patientRepositoryProvider).addAllergy(
            type: _picked?['type']?.toString() ?? 'other',
            code: _picked?['code']?.toString(),
            freeText: _picked == null ? _name.text.trim() : null,
            severity: _severity!,
            reaction: _reaction.text.trim(),
          );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      showProblem(context, e);
      setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final Map<String, String> severities = <String, String>{
      'mild': l.severityMild,
      'moderate': l.severityModerate,
      'severe': l.severitySevere,
      'anaphylaxis': l.severityAnaphylaxis,
    };
    return SafeArea(
      child: Padding(
        padding: EdgeInsetsDirectional.fromSTEB(20, 0, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Text(l.allergyAdd, style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 12),
              TextField(
                key: const Key('allergy-name'),
                controller: _name,
                maxLength: 300,
                onChanged: _typed,
                decoration: InputDecoration(labelText: l.allergyName, hintText: l.allergyPlaceholder),
              ),
              if (_picked == null && _options.isNotEmpty)
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: <Widget>[
                    for (final Json o in _options)
                      ActionChip(
                        label: Text(_label(o)),
                        onPressed: () => setState(() {
                          _picked = o;
                          _name.text = _label(o);
                        }),
                      ),
                  ],
                ),
              const SizedBox(height: 12),
              Text(l.allergySeverity),
              const SizedBox(height: 6),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: <Widget>[
                  for (final MapEntry<String, String> s in severities.entries)
                    ChoiceChip(
                      label: Text(s.value),
                      selected: _severity == s.key,
                      onSelected: (_) => setState(() => _severity = s.key),
                    ),
                ],
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _reaction,
                maxLength: 300,
                decoration: InputDecoration(labelText: l.allergyReaction),
              ),
              FilledButton(
                key: const Key('allergy-save'),
                onPressed: _name.text.trim().isNotEmpty && _severity != null && !_saving ? _save : null,
                child: Text(l.medSave),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
