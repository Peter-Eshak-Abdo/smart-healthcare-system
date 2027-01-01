import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/providers/app_providers.dart';
import '../../core/widgets/holo_skeleton.dart';
import '../../core/widgets/page_tools.dart';
import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';
import '../care/care_data.dart';
import '../care/care_widgets.dart';
import '../patient/presentation/patient_widgets.dart' show PatientSection;
import '../profile/address_form.dart';
import '../profile/here.dart';

/// Pharmacies that take orders, those that reach the patient first.
class PharmaciesScreen extends ConsumerStatefulWidget {
  const PharmaciesScreen({super.key});

  @override
  ConsumerState<PharmaciesScreen> createState() => _PharmaciesScreenState();
}

class _PharmaciesScreenState extends ConsumerState<PharmaciesScreen> {
  String _governorate = '';
  String _district = '';
  (double, double)? _near;
  bool _delivers = false;
  bool _denied = false;
  bool _ready = false;

  @override
  void initState() {
    super.initState();
    _fromProfile();
  }

  Future<void> _fromProfile() async {
    try {
      final Json p = await ref.read(apiClientProvider).getJson('/v1/me/profile');
      final Json a = jsonMap(p['address']);
      _governorate = '${a['governorate'] ?? ''}';
      _district = '${a['district'] ?? ''}';
    } catch (_) {
      // Without an address the person chooses the place here.
    }
    if (mounted) setState(() => _ready = true);
  }

  Future<void> _nearest() async {
    final (double, double)? at = await ref.read(hereProvider)();
    if (mounted) {
      setState(() {
        _near = at;
        _denied = at == null;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final String lang = langOf(context);
    return CarePage(
      title: l.pharTitle,
      guide: const PageTools(guide: 'pharmacies'),
      children: <Widget>[
        PatientSection(
          icon: Icons.place_outlined,
          title: l.pharNear,
          children: <Widget>[
            GeoSelects(
              key: ValueKey<bool>(_ready),
              governorate: _governorate,
              district: _district,
              onChanged: (String g, String d) => setState(() {
                _governorate = g;
                _district = d;
              }),
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: <Widget>[
                FilterChip(key: const Key('delivers'), label: Text(l.pharDelivers), selected: _delivers, onSelected: (bool v) => setState(() => _delivers = v)),
                ActionChip(key: const Key('nearest'), avatar: const Icon(Icons.my_location), label: Text(l.mapHere), onPressed: _nearest),
              ],
            ),
            if (_denied) Padding(padding: const EdgeInsets.only(top: 10), child: NoteBox(l.pharDenied)),
          ],
        ),
        if (!_ready)
          const HoloLoader()
        else
          Live(
            path: '/v1/pharmacies',
            query: <String, Object?>{
              if (_governorate.isNotEmpty) 'governorate': _governorate,
              if (_district.isNotEmpty) 'district': _district,
              if (_near case (final double lat, final double lng)) ...<String, Object?>{'lat': lat, 'lng': lng},
              if (_delivers) 'delivers': 'true',
            },
            shape: HoloShape.list,
            builder: (BuildContext context, Json d, _) {
              final List<Json> all = jsonList(d['data']);
              if (all.isEmpty) return ShEmptyState(icon: Icons.local_pharmacy_outlined, title: l.pharEmpty, subtitle: l.pharHint);
              return Column(key: const Key('pharmacies'), children: <Widget>[for (final Json p in all) _card(l, lang, p)]);
            },
          ),
      ],
    );
  }

  Widget _card(AppLocalizations l, String lang, Json p) {
    final Json match = jsonMap(p['stock_match']);
    final num? fee = p['delivery_fee_egp'] as num?;
    return PatientSection(
      key: Key('pharmacy-${p['id']}'),
      icon: Icons.local_pharmacy_outlined,
      title: '${p['name']}',
      children: <Widget>[
        if (p['address'] != null) Text('${p['address']}'),
        const SizedBox(height: 8),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: <Widget>[
            ShStatusPill(
              label: p['always_open'] == true ? l.pharAlways : p['open_now'] == true ? l.pharOpen : l.pharClosed,
              icon: Icons.schedule,
              tone: p['open_now'] == true ? ShPillTone.success : ShPillTone.danger,
            ),
            if (p['distance_km'] != null) ShStatusPill(label: '${p['distance_km']} ${l.pharKm}', icon: Icons.near_me_outlined),
            if (p['delivery'] == true)
              ShStatusPill(
                label: fee != null
                    ? '${l.pharDelivery} ${fee == 0 ? l.pharFree : money(fee, lang)}${p['eta_minutes'] == null ? '' : ' · ${p['eta_minutes']} ${l.pharMin}'}'
                    : _district.isNotEmpty ? l.pharNotHere : l.pharDelivery,
                icon: Icons.delivery_dining_outlined,
                tone: fee == null && _district.isNotEmpty ? ShPillTone.warning : ShPillTone.info,
              ),
            if (p['pickup'] == true) ShStatusPill(label: l.pharPickup, icon: Icons.storefront_outlined),
          ],
        ),
        if ((match['wanted'] as num? ?? 0) > 0)
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Text('${match['available']} / ${match['wanted']} ${l.pharMatch}', style: const TextStyle(fontWeight: FontWeight.w700)),
          ),
        const SizedBox(height: 12),
        FilledButton(key: Key('order-from-${p['id']}'), onPressed: () => context.push('/p/pharmacies/${p['id']}'), child: Text(l.pharOrder)),
      ],
    );
  }
}
