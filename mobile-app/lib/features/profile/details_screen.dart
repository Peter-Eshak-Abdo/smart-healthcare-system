import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/services.dart' show LengthLimitingTextInputFormatter, TextInputFormatter;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/brand/role_icon.dart';
import '../../core/config/firebase_config.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/sh_colors.dart';
import '../../core/widgets/holo_skeleton.dart';
import '../../core/widgets/page_tools.dart';
import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';
import '../auth/presentation/role_selector.dart' show roleName;
import '../care/care_data.dart';
import '../care/care_widgets.dart';
import '../patient/presentation/emergency_contacts_screen.dart' show relationLabel, relationships;
import '../patient/presentation/patient_widgets.dart' show PatientSection;
import '../payments/payment_screen.dart' show imageDataUrl, isIpa;
import 'sign_ins.dart';
import 'address_form.dart';

/// Where "home" is for each role.
String homeOf(String? role) => switch (role) {
      'patient' || null => '/p/home',
      'paramedic' => '/er/scan',
      'pharmacist' => '/rx/scan',
      _ => '/web-only',
    };

/// Name, picture, phones and address of whoever is signed in. The same page for every role.
class DetailsScreen extends StatelessWidget {
  const DetailsScreen({super.key});

  @override
  Widget build(BuildContext context) => CarePage(
        title: AppLocalizations.of(context).homeActProfile,
        home: homeOf(activeRole.value),
        guide: const PageTools(guide: 'details'),
        children: <Widget>[
          Live(
            path: '/v1/me/profile',
            shape: HoloShape.form,
            builder: (BuildContext context, Json p, LiveState page) => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[_Head(p: p, page: page), const _Work(), _Form(p: p, page: page), const SizedBox(height: 16), const SignIns()],
            ),
          ),
        ],
      );
}

class _Head extends ConsumerStatefulWidget {
  const _Head({required this.p, required this.page});
  final Json p;
  final LiveState page;

  @override
  ConsumerState<_Head> createState() => _HeadState();
}

class _HeadState extends ConsumerState<_Head> with Sends {
  Uint8List? _picture;
  bool _bad = false;

  @override
  void initState() {
    super.initState();
    if (widget.p['has_photo'] == true) _load();
  }

  Future<void> _load() async {
    try {
      final Json d = await ref.read(apiClientProvider).getJson('/v1/me/photo', query: <String, Object?>{'v': widget.p['photo_version']});
      final String? url = d['image'] as String?;
      if (mounted && url != null) setState(() => _picture = base64Decode(url.substring(url.indexOf(',') + 1)));
    } catch (_) {
      // The initials stay.
    }
  }

  Future<void> _pick() async {
    final XFile? f = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 320, maxHeight: 320, imageQuality: 80);
    if (f == null) return;
    final Uint8List bytes = await f.readAsBytes();
    final String? url = imageDataUrl(bytes, maxChars: 160000);
    if (!mounted) return;
    setState(() => _bad = url == null);
    if (url != null && await send('/v1/me/photo', method: 'PUT', body: <String, Object?>{'image': url}) != null && mounted) {
      setState(() => _picture = bytes);
      await widget.page.reload();
    }
  }

  Future<void> _remove() async {
    if (await send('/v1/me/photo', method: 'DELETE') != null && mounted) {
      setState(() => _picture = null);
      await widget.page.reload();
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ShColors c = context.shColors;
    final String name = '${widget.p['full_name']}';
    final int done = (widget.p['completeness']! as num).toInt();
    final Iterable<String> words = name.replaceAll(RegExp(r'^(د\.|Dr\.?)\s*'), '').split(' ').where((String w) => w.isNotEmpty).take(2);
    return ShGlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              CircleAvatar(
                key: const Key('avatar'),
                radius: 38,
                backgroundColor: c.primary.withValues(alpha: 0.18),
                foregroundImage: _picture == null ? null : MemoryImage(_picture!),
                child: Text(words.map((String w) => w.characters.first).join(' '), style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: c.primary)),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(name, style: Theme.of(context).textTheme.titleLarge),
                    if (activeRole.value case final String role) ShStatusPill(label: roleName(l, role), icon: Icons.badge_outlined),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: <Widget>[
              OutlinedButton.icon(key: const Key('change-photo'), onPressed: busy ? null : _pick, icon: const Icon(Icons.photo_camera_outlined), label: Text(l.profChange)),
              if (_picture != null) TextButton.icon(onPressed: busy ? null : _remove, icon: Icon(Icons.delete_outline, color: c.danger), label: Text(l.profRemove, style: TextStyle(color: c.danger))),
            ],
          ),
          const SizedBox(height: 6),
          Text(l.profPhotoHint, style: Theme.of(context).textTheme.bodySmall),
          if (_bad) Padding(padding: const EdgeInsets.only(top: 8), child: NoteBox(l.profBadPhoto, tone: ShPillTone.danger)),
          if (problem != null) ShProblemNote(problem!),
          const SizedBox(height: 14),
          Text('${l.profComplete} $done%', key: const Key('completeness'), style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 6),
          ClipRRect(borderRadius: BorderRadius.circular(99), child: LinearProgressIndicator(value: done / 100, minHeight: 8, color: done >= 80 ? c.success : c.warning)),
          const SizedBox(height: 4),
        ],
      ),
    );
  }
}

/// Licence and workplace. Prices, hours and delivery areas are changed in the web portal.
class _Work extends StatelessWidget {
  const _Work();

  @override
  Widget build(BuildContext context) => Live(
        path: '/v1/me',
        quiet: true,
        builder: (BuildContext context, Json me, _) {
          final AppLocalizations l = AppLocalizations.of(context);
          final String lang = langOf(context);
          final Json? pro = me['practitioner'] == null ? null : jsonMap(me['practitioner']);
          final Json? job = me['employment'] == null ? null : jsonMap(me['employment']);
          if (pro == null && job == null) return const SizedBox(height: 14);
          final String? settings = switch (me['role']) {
            'doctor' => '/doctor/clinic/settings',
            'pharmacy_manager' => '/pharmacy/settings',
            _ => null,
          };
          return Padding(
            padding: const EdgeInsets.only(top: 14),
            child: PatientSection(
              key: const Key('work'),
              icon: Icons.work_outline,
              title: l.profWork,
              children: <Widget>[
                if (pro != null) AmountRow(label: l.profLicense, value: '${pro['license_number']}'),
                if (pro?['specialty'] != null) AmountRow(label: l.profSpecialty, value: '${jsonMap(jsonMap(pro!['specialty'])['name'])[lang]}'),
                AmountRow(label: l.profPlace, value: '${job?['employer_name'] ?? jsonList(pro?['facilities']).map((Json f) => f['name']).join(' · ')}'),
                if (settings != null)
                  OutlinedButton.icon(
                    onPressed: () => launchUrl(Uri.parse('${FirebaseConfig.webPortalUrl}${lang == 'en' ? '/en' : ''}$settings'), mode: LaunchMode.externalApplication),
                    icon: const Icon(Icons.open_in_new),
                    label: Text(me['role'] == 'doctor' ? l.profClinic : l.profPharmacy),
                  ),
              ],
            ),
          );
        },
      );
}

class _Form extends ConsumerStatefulWidget {
  const _Form({required this.p, required this.page});
  final Json p;
  final LiveState page;

  @override
  ConsumerState<_Form> createState() => _FormState();
}

class _FormState extends ConsumerState<_Form> with Sends {
  final GlobalKey<FormState> _form = GlobalKey<FormState>();
  late final Json? _was = widget.p['backup_contact'] == null ? null : jsonMap(widget.p['backup_contact']);
  late final Map<String, TextEditingController> _text = <String, TextEditingController>{
    'name-ar': TextEditingController(text: '${widget.p['full_name_ar'] ?? ''}'),
    'name-en': TextEditingController(text: '${widget.p['full_name_en'] ?? ''}'),
    'nid': TextEditingController(),
    'phone': TextEditingController(text: localPhone(widget.p['phone'])),
    'phone-2': TextEditingController(text: localPhone(widget.p['phone_secondary'])),
    'backup-name': TextEditingController(text: '${_was?['name'] ?? ''}'),
    'backup-phone': TextEditingController(text: localPhone(_was?['phone'])),
    'ipa': TextEditingController(text: '${widget.p['refund_ipa'] ?? ''}'),
  };
  late String _relation = '${_was?['relationship'] ?? 'spouse'}';
  late bool _backup = _was != null;
  late Json? _address = widget.p['address'] == null ? null : jsonMap(widget.p['address']);
  bool _saved = false;

  @override
  void dispose() {
    for (final TextEditingController c in _text.values) {
      c.dispose();
    }
    super.dispose();
  }

  String _of(String id) => _text[id]!.text.trim();
  String? _some(String id) => _of(id).isEmpty ? null : _of(id);

  Future<void> _save() async {
    setState(() => _saved = false);
    if (!_form.currentState!.validate()) return;
    final String nid = westernDigits(_of('nid')).replaceAll(' ', '');
    final Json? now = await send('/v1/me/profile', method: 'PUT', body: <String, Object?>{
      'full_name_ar': _some('name-ar'),
      'full_name_en': _some('name-en'),
      if (nid.isNotEmpty) 'national_id': nid,
      'phone': _some('phone'),
      'phone_secondary': _some('phone-2'),
      'backup_contact': _backup ? <String, Object?>{'name': _of('backup-name'), 'relationship': _relation, 'phone': _of('backup-phone')} : null,
      'address': isCompleteAddress(_address) ? _address : null,
      'refund_ipa': _some('ipa')?.toLowerCase(),
    });
    if (now == null || !mounted) return;
    _text['nid']!.clear();
    setState(() => _saved = true);
    widget.page.show(now);
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    Widget field(String id, String label, {String? hint, String? placeholder, int max = 120, TextInputType? type, TextDirection? direction, String? Function(String v)? wrong}) => Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: TextFormField(
            key: Key('me-$id'),
            controller: _text[id],
            keyboardType: type,
            textDirection: direction,
            autocorrect: false,
            inputFormatters: <TextInputFormatter>[LengthLimitingTextInputFormatter(max)],
            decoration: InputDecoration(labelText: label, helperText: hint, helperMaxLines: 3, hintText: placeholder),
            validator: (String? v) => wrong?.call((v ?? '').trim()),
          ),
        );
    String? name(String v) => v.isEmpty || v.length >= 3 ? null : l.profIdentity;
    String? phone(String v) => v.isEmpty || egyptMobile(v) != null ? null : l.profPhoneHint;
    const TextDirection ltr = TextDirection.ltr;
    final String masked = '${widget.p['national_id_masked'] ?? ''}';
    return Form(
      key: _form,
      child: Column(
        key: const Key('details-form'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          PatientSection(
            icon: Icons.badge_outlined,
            title: l.profIdentity,
            children: <Widget>[
              field('name-ar', l.profAr, direction: TextDirection.rtl, wrong: name),
              field('name-en', l.profEn, direction: ltr, wrong: name),
              field(
                'nid', l.profNid,
                hint: masked.isEmpty ? l.profNidHint : l.profNidSaved, placeholder: masked, max: 20, type: TextInputType.number, direction: ltr,
                wrong: (String v) => v.isEmpty || RegExp(r'^[23]\d{13}$').hasMatch(westernDigits(v).replaceAll(' ', '')) ? null : l.profNidBad,
              ),
            ],
          ),
          PatientSection(
            icon: Icons.phone_outlined,
            title: l.profPhones,
            children: <Widget>[
              field('phone', l.profPhone, hint: l.profPhoneHint, max: 20, type: TextInputType.phone, direction: ltr, wrong: phone),
              field('phone-2', l.profSecond, max: 20, type: TextInputType.phone, direction: ltr, wrong: phone),
            ],
          ),
          PatientSection(
            icon: Icons.contact_phone_outlined,
            title: l.profBackup,
            children: <Widget>[
              if (!_backup)
                OutlinedButton(key: const Key('add-backup'), onPressed: () => setState(() => _backup = true), child: Text(l.profBackupOn))
              else ...<Widget>[
                field('backup-name', l.profBackupName, wrong: (String v) => v.length >= 2 ? null : l.profBackupName),
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: DropdownButtonFormField<String>(
                    isExpanded: true,
                    initialValue: _relation,
                    decoration: InputDecoration(labelText: l.profRelation),
                    items: <DropdownMenuItem<String>>[for (final String r in relationships) DropdownMenuItem<String>(value: r, child: Text(relationLabel(r, l)))],
                    onChanged: (String? v) => _relation = v ?? _relation,
                  ),
                ),
                field('backup-phone', l.profBackupPhone, max: 20, type: TextInputType.phone, direction: ltr, wrong: (String v) => egyptMobile(v) != null ? null : l.profPhoneHint),
                TextButton(onPressed: () => setState(() => _backup = false), child: Text(l.profClear, style: TextStyle(color: context.shColors.danger))),
              ],
            ],
          ),
          PatientSection(
            icon: Icons.place_outlined,
            title: l.profAddress,
            children: <Widget>[
              if (_address == null)
                OutlinedButton(key: const Key('add-address'), onPressed: () => setState(() => _address = emptyAddress), child: Text(l.profAddAddress))
              else ...<Widget>[
                AddressForm(value: _address!, locateAtStart: widget.p['address'] == null, onChanged: (Json a) => setState(() => _address = a)),
                if (!isCompleteAddress(_address)) Text('${l.addrGov} · ${l.addrDistrict} · ${l.addrStreet}', key: const Key('address-missing'), style: TextStyle(color: context.shColors.warning, fontWeight: FontWeight.w700)),
              ],
            ],
          ),
          PatientSection(
            icon: Icons.account_balance_wallet_outlined,
            title: l.profMoney,
            children: <Widget>[
              field('ipa', l.profIpa, hint: l.profIpaHint, max: 80, direction: ltr, wrong: (String v) => v.isEmpty || isIpa(v.toLowerCase()) ? null : 'name@instapay'),
            ],
          ),
          if (problem != null) ShProblemNote(problem!),
          const SizedBox(height: 8),
          FilledButton(key: const Key('save-details'), onPressed: busy || (_address != null && !isCompleteAddress(_address)) ? null : _save, child: Text(l.profSave)),
          if (_saved) Padding(padding: const EdgeInsets.only(top: 10), child: NoteBox(l.profSaved, key: const Key('details-saved'), tone: ShPillTone.success)),
        ],
      ),
    );
  }
}
