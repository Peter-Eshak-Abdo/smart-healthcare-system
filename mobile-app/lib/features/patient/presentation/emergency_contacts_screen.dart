import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/widgets/holo_skeleton.dart';
import '../../../core/security/confirm_identity.dart';
import '../../../core/theme/sh_colors.dart';
import '../../../core/widgets/problem_card.dart';
import '../../../core/widgets/sh_bdi.dart';
import '../../../core/widgets/sh_motion.dart';
import '../../../core/widgets/sh_surfaces.dart';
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

/// Moves the item at [from] to [to] and returns a new list. [to] is the index *after* the item is
/// removed — exactly what `ReorderableListView.onReorderItem` reports.
List<T> moveItem<T>(List<T> items, int from, int to) {
  final List<T> out = List<T>.of(items);
  out.insert(to.clamp(0, out.length - 1), out.removeAt(from));
  return out;
}

/// Priority patches needed to make [ordered] the new 1..n order: `id -> new priority`, changed ones only.
Map<String, int> priorityChanges(List<Map<String, Object?>> ordered) {
  final Map<String, int> out = <String, int>{};
  for (int i = 0; i < ordered.length; i++) {
    final String id = ordered[i]['id']?.toString() ?? '';
    final int want = i + 1;
    if (id.isNotEmpty && ordered[i]['priority'] != want) out[id] = want;
  }
  return out;
}

/// Emergency contacts the paramedics call, in priority order 1–5. Reorder by dragging the handle or
/// with the ▲/▼ buttons (keyboard / screen-reader friendly). Every change is saved to the API and the
/// encrypted offline emergency card is re-synced so it never shows a stale order.
class EmergencyContactsScreen extends ConsumerStatefulWidget {
  const EmergencyContactsScreen({super.key});

  @override
  ConsumerState<EmergencyContactsScreen> createState() => _EmergencyContactsScreenState();
}

class _EmergencyContactsScreenState extends ConsumerState<EmergencyContactsScreen> {
  static const int _max = 5;
  static const List<String> _relationships = <String>[
    'spouse', 'mother', 'father', 'parent', 'sibling', 'child', 'relative', 'friend', 'guardian', 'other',
  ];

  bool _loading = true;
  bool _busy = false;
  Object? _error;
  List<Map<String, Object?>> _contacts = const <Map<String, Object?>>[];

  PatientRepository get _repo => PatientRepository(
        api: ref.read(apiClientProvider),
        encryptedStorage: ref.read(encryptedStorageProvider),
      );

  bool get _ar => Localizations.localeOf(context).languageCode == 'ar';

  @override
  void initState() {
    super.initState();
    _load();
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
      final List<Map<String, Object?>> list = raw is List
          ? raw
              .whereType<Map<Object?, Object?>>()
              .map((Map<Object?, Object?> m) => m.map((Object? k, Object? v) => MapEntry<String, Object?>(k.toString(), v)))
              .toList()
          : <Map<String, Object?>>[];
      list.sort((Map<String, Object?> a, Map<String, Object?> b) =>
          ((a['priority'] as num?) ?? 9).compareTo((b['priority'] as num?) ?? 9));
      if (!mounted) return;
      setState(() {
        _contacts = list;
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

  void _toast(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(msg)));
  }

  /// Persists a new order: PATCH changed priorities, then refresh the encrypted offline card.
  Future<void> _applyOrder(List<Map<String, Object?>> ordered) async {
    if (_busy) return;
    final Map<String, int> changes = priorityChanges(ordered);
    final List<Map<String, Object?>> before = _contacts;
    setState(() {
      _busy = true;
      _contacts = <Map<String, Object?>>[
        for (int i = 0; i < ordered.length; i++) <String, Object?>{...ordered[i], 'priority': i + 1},
      ]; // optimistic
    });
    try {
      final PatientRepository repo = _repo;
      for (final MapEntry<String, int> e in changes.entries) {
        await repo.updateEmergencyContact(e.key, priority: e.value);
      }
      await _syncCard(repo);
      _toast(_ar ? 'اتحفظ — وكارت الطوارئ اتحدّث.' : 'Saved — your emergency card is updated.');
    } catch (e) {
      if (mounted) {
        setState(() => _contacts = before); // roll back
        await showProblemSheet(context, e);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// Refreshes the signed card and writes it to the local encrypted Hive box. Offline-safe: a failure
  /// here must not undo the saved contact change, so it is reported but not rethrown.
  Future<void> _syncCard(PatientRepository repo) async {
    try {
      await repo.syncEmergencyCard();
    } catch (_) {
      _toast(_ar ? 'اتحفظ، بس كارت الطوارئ هيتحدّث لما النت يرجع.' : 'Saved; the offline card will refresh when you are back online.');
    }
  }

  Future<void> _move(int index, int delta) {
    final int to = index + delta;
    if (to < 0 || to >= _contacts.length) return Future<void>.value();
    final List<Map<String, Object?>> next = List<Map<String, Object?>>.of(_contacts);
    next.insert(to, next.removeAt(index));
    return _applyOrder(next);
  }

  Future<void> _toggleShare(Map<String, Object?> c, bool v) async {
    if (_busy) return;
    final int i = _contacts.indexOf(c);
    setState(() {
      _busy = true;
      _contacts = List<Map<String, Object?>>.of(_contacts)..[i] = <String, Object?>{...c, 'share_with_emergency': v};
    });
    try {
      final PatientRepository repo = _repo;
      await repo.updateEmergencyContact(c['id'].toString(), shareWithEmergency: v);
      await _syncCard(repo);
      _toast(_ar ? 'اتحفظ — وكارت الطوارئ اتحدّث.' : 'Saved — your emergency card is updated.');
    } catch (e) {
      if (mounted) {
        await _load();
        if (mounted) await showProblemSheet(context, e);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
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
    if (ok != true || !mounted) return;
    setState(() => _busy = true);
    try {
      final PatientRepository repo = _repo;
      await repo.deleteEmergencyContact(c['id']?.toString() ?? '');
      // Close the gap so priorities stay 1..n.
      final List<Map<String, Object?>> rest = _contacts.where((Map<String, Object?> x) => x['id'] != c['id']).toList();
      for (final MapEntry<String, int> e in priorityChanges(rest).entries) {
        await repo.updateEmergencyContact(e.key, priority: e.value);
      }
      await _syncCard(repo);
      await _load();
      _toast(_ar ? 'اتحفظ — وكارت الطوارئ اتحدّث.' : 'Saved — your emergency card is updated.');
    } catch (e) {
      if (mounted) await showProblemSheet(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _openEditor({Map<String, Object?>? existing}) async {
    final Map<String, Object?>? result = await showShSheet<Map<String, Object?>>(
      context,
      builder: (BuildContext ctx) => _ContactEditorSheet(
        existing: existing,
        relationships: _relationships,
        relLabel: (String r) => _relLabel(r, AppLocalizations.of(ctx)),
      ),
    );
    if (result == null || !mounted) return;
    setState(() => _busy = true);
    try {
      final PatientRepository repo = _repo;
      if (existing == null) {
        await repo.addEmergencyContact(
          fullName: result['full_name']! as String,
          relationship: result['relationship']! as String,
          phone: result['phone']! as String,
          priority: (_contacts.length + 1).clamp(1, _max),
          shareWithEmergency: result['share_with_emergency']! as bool,
        );
      } else {
        await repo.updateEmergencyContact(
          existing['id'].toString(),
          fullName: result['full_name']! as String,
          relationship: result['relationship']! as String,
          phone: result['phone']! as String,
          shareWithEmergency: result['share_with_emergency']! as bool,
        );
      }
      await _syncCard(repo);
      await _load();
      _toast(_ar ? 'اتحفظ — وكارت الطوارئ اتحدّث.' : 'Saved — your emergency card is updated.');
    } catch (e) {
      if (mounted) await showProblemSheet(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShColors colors = context.shColors;
    final bool ar = _ar;
    final bool full = _contacts.length >= _max;

    return ListView(
      key: const Key('contacts-screen'),
      padding: const EdgeInsets.all(16),
      children: <Widget>[
        ListTile(
          key: const Key('profile-settings'),
          leading: Icon(Icons.accessibility_new, color: colors.primary),
          title: Text(l10n.setTitle),
          trailing: const Icon(Icons.arrow_forward),
          onTap: () => context.push('/settings'),
        ),
        const Divider(),
        Text(l10n.patientEmergencyContacts, style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 4),
        Text(
          ar
              ? 'الإسعاف بيكلّم الأرقام بالترتيب. اسحب المقبض أو استخدم ▲ ▼ عشان تغيّر الأولوية.'
              : 'Paramedics call in this order. Drag the handle or use ▲ ▼ to change priority.',
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: colors.mutedForeground),
        ),
        const SizedBox(height: 12),
        if (_error != null) ShProblemCard(error: _error!, onRetry: _load),
        if (_loading) const HoloLoader(rows: 2),
        if (!_loading && _contacts.isEmpty && _error == null)
          ShEmptyState(
            icon: Icons.contact_phone_outlined,
            title: ar ? 'مفيش أرقام طوارئ لسه' : 'No emergency contacts yet',
            subtitle: l10n.contactNone,
            compact: true,
          ),
        if (_contacts.isNotEmpty)
          ReorderableListView.builder(
            key: const Key('contacts-list'),
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            buildDefaultDragHandles: false,
            itemCount: _contacts.length,
            onReorderItem: (int from, int to) => _applyOrder(moveItem(_contacts, from, to)),
            itemBuilder: (BuildContext ctx, int i) {
              final Map<String, Object?> c = _contacts[i];
              return Padding(
                key: ValueKey<String>('contact-${c['id']}'),
                padding: const EdgeInsets.only(bottom: 10),
                child: _ContactTile(
                  index: i,
                  count: _contacts.length,
                  contact: c,
                  relationship: _relLabel(c['relationship']?.toString() ?? '', l10n),
                  busy: _busy,
                  arabic: ar,
                  onUp: () => _move(i, -1),
                  onDown: () => _move(i, 1),
                  onShare: (bool v) => _toggleShare(c, v),
                  onEdit: () => _openEditor(existing: c),
                  onDelete: () => _delete(c),
                ),
              );
            },
          ),
        const SizedBox(height: 8),
        FilledButton.icon(
          key: const Key('contact-add'),
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
          onPressed: (_busy || full) ? null : () => _openEditor(),
          icon: const Icon(Icons.person_add_alt_1),
          label: Text(full ? (ar ? 'وصلت للحد الأقصى (٥)' : 'Maximum reached (5)') : l10n.contactAdd),
        ),
      ],
    );
  }
}

class _ContactTile extends StatelessWidget {
  const _ContactTile({
    required this.index,
    required this.count,
    required this.contact,
    required this.relationship,
    required this.busy,
    required this.arabic,
    required this.onUp,
    required this.onDown,
    required this.onShare,
    required this.onEdit,
    required this.onDelete,
  });

  final int index;
  final int count;
  final Map<String, Object?> contact;
  final String relationship;
  final bool busy;
  final bool arabic;
  final VoidCallback onUp;
  final VoidCallback onDown;
  final ValueChanged<bool> onShare;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final ShColors c = context.shColors;
    final TextTheme t = Theme.of(context).textTheme;
    final bool shared = contact['share_with_emergency'] == true;
    final int rank = index + 1;
    return ShGlassCard(
      padding: const EdgeInsetsDirectional.fromSTEB(12, 12, 8, 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Semantics(
                label: arabic ? 'الأولوية $rank' : 'Priority $rank',
                excludeSemantics: true,
                child: Container(
                  key: Key('priority-badge-$rank'),
                  width: 40,
                  height: 40,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: LinearGradient(colors: <Color>[c.primary, c.ai]),
                  ),
                  child: Text('$rank', style: t.titleMedium?.copyWith(color: c.primaryForeground, fontWeight: FontWeight.w800)),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(contact['full_name']?.toString() ?? '', style: t.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis),
                    Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 6,
                      children: <Widget>[
                        Text(relationship, style: t.bodySmall),
                        ShBdi(contact['phone']?.toString() ?? ''),
                      ],
                    ),
                  ],
                ),
              ),
              Column(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  IconButton(
                    key: Key('contact-up-$rank'),
                    tooltip: arabic ? 'حرّك لفوق' : 'Move up',
                    constraints: const BoxConstraints.tightFor(width: 44, height: 36),
                    padding: EdgeInsets.zero,
                    onPressed: (busy || index == 0) ? null : onUp,
                    icon: const Icon(Icons.keyboard_arrow_up),
                  ),
                  IconButton(
                    key: Key('contact-down-$rank'),
                    tooltip: arabic ? 'حرّك لتحت' : 'Move down',
                    constraints: const BoxConstraints.tightFor(width: 44, height: 36),
                    padding: EdgeInsets.zero,
                    onPressed: (busy || index == count - 1) ? null : onDown,
                    icon: const Icon(Icons.keyboard_arrow_down),
                  ),
                ],
              ),
              ReorderableDragStartListener(
                index: index,
                child: Tooltip(
                  message: arabic ? 'اسحب لتغيير الترتيب' : 'Drag to reorder',
                  child: const SizedBox(width: 40, height: 48, child: Icon(Icons.drag_indicator)),
                ),
              ),
            ],
          ),
          Row(
            children: <Widget>[
              Icon(shared ? Icons.local_hospital_outlined : Icons.visibility_off_outlined, size: 18, color: shared ? c.success : c.mutedForeground),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  shared
                      ? (arabic ? 'ظاهر للإسعاف' : 'Visible to paramedics')
                      : (arabic ? 'مخفي عن الإسعاف' : 'Hidden from paramedics'),
                  style: t.bodySmall,
                ),
              ),
              Switch(
                key: Key('contact-share-$rank'),
                value: shared,
                onChanged: busy ? null : onShare,
              ),
              IconButton(
                key: Key('contact-edit-$rank'),
                tooltip: arabic ? 'عدّل' : 'Edit',
                onPressed: busy ? null : onEdit,
                icon: const Icon(Icons.edit_outlined),
              ),
              IconButton(
                key: Key('contact-delete-$rank'),
                tooltip: arabic ? 'امسح' : 'Delete',
                onPressed: busy ? null : onDelete,
                icon: Icon(Icons.delete_outline, color: c.danger),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _ContactEditorSheet extends StatefulWidget {
  const _ContactEditorSheet({required this.existing, required this.relationships, required this.relLabel});

  final Map<String, Object?>? existing;
  final List<String> relationships;
  final String Function(String) relLabel;

  @override
  State<_ContactEditorSheet> createState() => _ContactEditorSheetState();
}

class _ContactEditorSheetState extends State<_ContactEditorSheet> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameCtrl = TextEditingController(text: widget.existing?['full_name']?.toString() ?? '');
  late final TextEditingController _phoneCtrl = TextEditingController(text: widget.existing?['phone']?.toString() ?? '');
  late String _relationship = widget.existing?['relationship']?.toString() ?? 'spouse';
  late bool _share = widget.existing == null ? true : widget.existing?['share_with_emergency'] == true;

  @override
  void dispose() {
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    super.dispose();
  }

  void _submit() {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    Navigator.of(context).pop(<String, Object?>{
      'full_name': _nameCtrl.text.trim(),
      'relationship': _relationship,
      'phone': normalizePhoneE164(_phoneCtrl.text)!,
      'share_with_emergency': _share,
    });
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final bool ar = Localizations.localeOf(context).languageCode == 'ar';
    final bool editing = widget.existing != null;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 4, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Text(
                editing ? (ar ? 'تعديل جهة الاتصال' : 'Edit contact') : l10n.contactAdd,
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 14),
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
                initialValue: widget.relationships.contains(_relationship) ? _relationship : 'other',
                decoration: InputDecoration(labelText: l10n.contactRelationship),
                items: <DropdownMenuItem<String>>[
                  for (final String r in widget.relationships) DropdownMenuItem<String>(value: r, child: Text(widget.relLabel(r))),
                ],
                onChanged: (String? v) => setState(() => _relationship = v ?? 'other'),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: _share,
                onChanged: (bool v) => setState(() => _share = v),
                title: Text(l10n.contactShareWithEr),
              ),
              const SizedBox(height: 6),
              FilledButton(
                key: const Key('contact-save'),
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                onPressed: _submit,
                child: Text(ar ? 'حفظ' : 'Save'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
