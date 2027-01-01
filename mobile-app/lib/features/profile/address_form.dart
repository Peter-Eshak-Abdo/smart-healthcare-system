import 'package:flutter/services.dart' show LengthLimitingTextInputFormatter, TextInputFormatter;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../care/care_data.dart';
import 'map_picker.dart';

const Json emptyAddress = <String, Object?>{
  'governorate': '', 'district': '', 'street': '', 'building': '', 'floor': '', 'apartment': '', 'landmark': '', 'geo': null,
};

bool isCompleteAddress(Json? a) => a != null && '${a['governorate']}'.isNotEmpty && '${a['district']}'.isNotEmpty && '${a['street']}'.trim().length >= 2;

/// Governorate first, then its districts.
class GeoSelects extends ConsumerWidget {
  const GeoSelects({super.key, required this.governorate, required this.district, required this.onChanged});

  final String governorate;
  final String district;
  final void Function(String governorate, String district) onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l = AppLocalizations.of(context);
    final String lang = langOf(context);
    final List<Governorate> all = ref.watch(countryProvider).value ?? const <Governorate>[];
    final Governorate? g = all.where((Governorate x) => x.id == governorate).firstOrNull;
    final List<Place> districts = g?.districts ?? const <Place>[];
    Widget select(String id, String label, List<Place> places, String value, ValueChanged<String>? onPick) => Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: DropdownButtonFormField<String>(
            // A new list needs a new field: the old value may not be in it.
            key: ValueKey<String>('$id ${places.length} ${places.firstOrNull?.id} $value'),
            isExpanded: true,
            initialValue: places.any((Place p) => p.id == value) ? value : null,
            hint: Text(l.addrChoose),
            decoration: InputDecoration(labelText: label),
            items: <DropdownMenuItem<String>>[for (final Place p in places) DropdownMenuItem<String>(value: p.id, child: Text(p.name(lang), overflow: TextOverflow.ellipsis))],
            onChanged: onPick == null ? null : (String? v) => onPick(v ?? ''),
          ),
        );
    return Column(
      children: <Widget>[
        KeyedSubtree(key: const Key('governorate'), child: select('gov', l.addrGov, all, governorate, (String v) => onChanged(v, ''))),
        KeyedSubtree(key: const Key('district'), child: select('district', l.addrDistrict, districts, district, g == null ? null : (String v) => onChanged(governorate, v))),
      ],
    );
  }
}

/// An address in the parts that a courier needs, with a pin. The first pin also fills in an empty governorate.
class AddressForm extends ConsumerStatefulWidget {
  const AddressForm({super.key, required this.value, required this.onChanged, this.locateAtStart = false});

  final Json value;
  final ValueChanged<Json> onChanged;
  final bool locateAtStart;

  @override
  ConsumerState<AddressForm> createState() => _AddressFormState();
}

class _AddressFormState extends ConsumerState<AddressForm> {
  late final Map<String, TextEditingController> _text = <String, TextEditingController>{
    for (final String k in const <String>['street', 'building', 'floor', 'apartment', 'landmark']) k: TextEditingController(text: '${widget.value[k] ?? ''}'),
  };

  @override
  void dispose() {
    for (final TextEditingController c in _text.values) {
      c.dispose();
    }
    super.dispose();
  }

  void _set(Json patch) => widget.onChanged(<String, Object?>{...widget.value, ...patch});

  Future<void> _pin(double lat, double lng) async {
    final List<Governorate> all = await ref.read(countryProvider.future);
    if (!mounted) return;
    final Json geo = <String, Object?>{'lat': lat, 'lng': lng};
    if ('${widget.value['governorate']}'.isNotEmpty) return _set(<String, Object?>{'geo': geo});
    final Governorate near = all.reduce((Governorate a, Governorate b) => distanceKm(lat, lng, a.lat, a.lng) <= distanceKm(lat, lng, b.lat, b.lng) ? a : b);
    _set(<String, Object?>{'geo': geo, 'governorate': near.id, 'district': ''});
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final Json a = widget.value;
    final Json? geo = a['geo'] == null ? null : jsonMap(a['geo']);
    final Governorate? g = ref.watch(countryProvider).value?.where((Governorate x) => x.id == a['governorate']).firstOrNull;
    Widget field(String id, String label, int max, {String? hint}) => Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: TextFormField(
            key: Key('address-$id'),
            controller: _text[id],
            inputFormatters: <TextInputFormatter>[LengthLimitingTextInputFormatter(max)],
            decoration: InputDecoration(labelText: label, helperText: hint),
            validator: id == 'street' ? (String? v) => (v ?? '').trim().length < 2 ? l.addrStreet : null : null,
            onChanged: (String v) => _set(<String, Object?>{id: v}),
          ),
        );
    return Column(
      key: const Key('address-form'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        MapPicker(
          value: geo == null ? null : ((geo['lat']! as num).toDouble(), (geo['lng']! as num).toDouble()),
          near: g,
          locateAtStart: widget.locateAtStart,
          onChanged: _pin,
        ),
        const SizedBox(height: 14),
        GeoSelects(governorate: '${a['governorate']}', district: '${a['district']}', onChanged: (String gov, String d) => _set(<String, Object?>{'governorate': gov, 'district': d})),
        field('street', l.addrStreet, 160),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Expanded(child: field('building', l.addrBuilding, 40)),
            const SizedBox(width: 8),
            Expanded(child: field('floor', l.addrFloor, 20)),
            const SizedBox(width: 8),
            Expanded(child: field('apartment', l.addrApartment, 20)),
          ],
        ),
        field('landmark', l.addrLandmark, 160, hint: l.addrLandmarkHint),
      ],
    );
  }
}
