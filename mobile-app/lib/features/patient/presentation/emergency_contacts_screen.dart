import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/security/confirm_identity.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/problem_card.dart';
import '../../../core/widgets/sh_bdi.dart';
import '../../../l10n/app_localizations.dart';
import '../data/patient_repository.dart';

/// Normalises an Egyptian mobile (`01001234567`, `+20 100…`, `00201…`) to E.164 (`+201001234567`).
/// Returns null when it isn't a plausible number.
String? normalizePhoneE164(String raw) {
  final String digits = raw.replaceAll(RegExp(r'[^\d+]'), '');
  if (RegExp(r'^01[0125]\d{8}$').hasMatch(digits)) return '+2$digits';
  if (RegExp(r'^0020\d{10}$').hasMatch(digits)) return '+${digits.substring(2)}';
  if (RegExp(r'^\+[1-9]\d{6,14}$').hasMatch(digits)) return digits;
  return null;
}

/// Emergency contacts the paramedics can call (+ the large-font accessibility switch).
class EmergencyContactsScreen extends ConsumerStatefulWidget {
  const EmergencyContactsScreen({super.key});

  @override
  ConsumerState<EmergencyContactsScreen> createState() => _EmergencyContactsScreenState();
}

class _EmergencyContactsScreenState extends ConsumerState<EmergencyContactsScreen> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _nameCtrl = TextEditingController();
  final TextEditingController _phoneCtrl = TextEditingController();
  String _relationship = 'spouse';
  bool _share = true;
  bool _saving = false;
  bool _loading = true;
  Object? _error;
  List<Map<String, Object?>> _contacts = const <Map<String, Object?>>[];

  static const List<String> _relationships = <String>[
    'spouse', 'mother', 'father', 'parent', 'sibling', 'child', 'relative', 'friend', 'guardian', 'other',
  ];

  PatientRepository get _repo => PatientRepository(
        api: ref.read(apiClientProvider),
        encryptedStorage: ref.read(encryptedStorageProvider),
      );

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    super.dispose();
  }

  String _relLabel(String r, AppLocalizations l) => switch (r) {
        'spouse' => l.relSpouse,
        'mother' => l.relMother,
        'father' => l.relFather,
        'parent' => l.relParent,
        'sibling' => l.relSibling,
        'child' => l.relChild,
        'relative' => l.relRelative,
        'friend' => l.relFriend,
        'guardian' => l.relGuardian,
        _ => l.relOther,
      };

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final Map<String, Object?> res = await _repo.listEmergencyContacts();
      final Object? raw = res['data'];
      if (!mounted) return;
      setState(() {
        _contacts = raw is List
            ? raw
                .whereType<Map<Object?, Object?>>()
                .map((Map<Object?, Object?> m) => m.map((Object? k, Object? v) => MapEntry<String, Object?>(k.toString(), v)))
                .toList()
            : const <Map<String, Object?>>[];
        _loading = false;
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = e;
        });
      }
    }
  }

  Future<void> _add() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final String phone = normalizePhoneE164(_phoneCtrl.text)!;
    setState(() => _saving = true);
    try {
      await _repo.addEmergencyContact(
        fullName: _nameCtrl.text.trim(),
        relationship: _relationship,
        phone: phone,
        priority: (_contacts.length + 1).clamp(1, 5),
        shareWithEmergency: _share,
      );
      _nameCtrl.clear();
      _phoneCtrl.clear();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(AppLocalizations.of(context).contactAdded)));
      }
      await _load();
    } catch (e) {
      if (mounted) await showProblemSheet(context, e, onRetry: _add);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _delete(Map<String, Object?> c) async {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final bool? ok = await showDialog<bool>(
      context: context,
      builder: (BuildContext ctx) => AlertDialog(
        title: Text(l10n.contactDeleteTitle),
        content: Text(c['full_name']?.toString() ?? ''),
        actions: <Widget>[
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(l10n.commonCancel)),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: context.shColors.danger),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: Text(l10n.contactDeleteYes),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await _repo.deleteEmergencyContact(c['id']?.toString() ?? '');
      await _load();
    } catch (e) {
      if (mounted) await showProblemSheet(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;

    return ListView(
      key: const Key('contacts-screen'),
      padding: const EdgeInsets.all(16),
      children: <Widget>[
        SwitchListTile(
          title: Text(l10n.patientLargeFont),
          value: ref.watch(largeFontProvider),
          onChanged: (bool val) => ref.read(largeFontProvider.notifier).state = val,
        ),
        const Divider(),
        Text(l10n.patientEmergencyContacts, style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 12),
        if (_error != null) ShProblemCard(error: _error!, onRetry: _load),
        Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              TextFormField(
                key: const Key('contact-name'),
                controller: _nameCtrl,
                decoration: InputDecoration(labelText: l10n.authFullName, hintText: l10n.contactNameHint),
                validator: (String? v) => (v == null || v.trim().length < 2) ? l10n.authErrRequired : null,
              ),
              const SizedBox(height: 10),
              TextFormField(
                key: const Key('contact-phone'),
                controller: _phoneCtrl,
                keyboardType: TextInputType.phone,
                textDirection: TextDirection.ltr,
                decoration: InputDecoration(labelText: l10n.authPhone, hintText: l10n.contactPhoneHint),
                validator: (String? v) => normalizePhoneE164(v ?? '') == null ? l10n.authErrPhone : null,
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                key: const Key('contact-relationship'),
                initialValue: _relationship,
                decoration: InputDecoration(labelText: l10n.contactRelationship),
                items: <DropdownMenuItem<String>>[
                  for (final String r in _relationships)
                    DropdownMenuItem<String>(value: r, child: Text(_relLabel(r, l10n))),
                ],
                onChanged: (String? v) => setState(() => _relationship = v ?? 'other'),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: _share,
                onChanged: (bool v) => setState(() => _share = v),
                title: Text(l10n.contactShareWithEr),
              ),
              FilledButton.icon(
                key: const Key('contact-add'),
                onPressed: _saving ? null : _add,
                icon: _saving
                    ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Icon(Icons.person_add_alt_1),
                label: Text(l10n.contactAdd),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        if (_loading) const Center(child: CircularProgressIndicator()),
        if (!_loading && _contacts.isEmpty && _error == null)
          Text(l10n.contactNone, style: TextStyle(color: colors.mutedForeground)),
        for (final Map<String, Object?> c in _contacts)
          Card(
            child: ListTile(
              leading: CircleAvatar(
                backgroundColor: colors.primary.withValues(alpha: 0.12),
                child: Text('${c['priority'] ?? ''}', style: TextStyle(color: colors.primary, fontWeight: FontWeight.w800)),
              ),
              title: Text(c['full_name']?.toString() ?? ''),
              subtitle: Row(
                children: <Widget>[
                  Text('${_relLabel(c['relationship']?.toString() ?? '', l10n)} · '),
                  ShBdi(c['phone']?.toString() ?? ''),
                  if (c['share_with_emergency'] == true) ...<Widget>[
                    const SizedBox(width: 6),
                    Icon(Icons.local_hospital_outlined, size: 16, color: colors.success),
                  ],
                ],
              ),
              trailing: IconButton(
                icon: Icon(Icons.delete_outline, color: colors.danger),
                onPressed: () => _delete(c),
              ),
            ),
          ),
      ],
    );
  }
}
