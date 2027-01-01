import 'package:dio/dio.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/widgets/sh_surfaces.dart';
import '../../l10n/app_localizations.dart';
import '../care/care_data.dart';
import '../care/care_widgets.dart';
import 'here.dart';

/// Marks an exact place. The map is OpenStreetMap, which needs no key, so it also works when a paid map would not.
/// A search sends what was typed, and nothing about the person, and only when the button is pressed.
class MapPicker extends ConsumerStatefulWidget {
  const MapPicker({super.key, required this.value, this.near, required this.onChanged, this.locateAtStart = false});

  final (double, double)? value;
  final Governorate? near;
  final void Function(double lat, double lng) onChanged;
  final bool locateAtStart;

  @override
  ConsumerState<MapPicker> createState() => _MapPickerState();
}

class _MapPickerState extends ConsumerState<MapPicker> {
  final MapController _map = MapController();
  final TextEditingController _words = TextEditingController();
  bool _ready = false;
  bool _busy = false;
  String? _note;

  LatLng get _center => switch ((widget.value, widget.near)) {
        ((final double lat, final double lng), _) => LatLng(lat, lng),
        (_, final Governorate g) => LatLng(g.lat, g.lng),
        _ => const LatLng(30.0444, 31.2357),
      };
  double get _zoom => widget.value != null ? 16 : widget.near != null ? 11 : 6;

  @override
  void initState() {
    super.initState();
    if (widget.locateAtStart && widget.value == null) WidgetsBinding.instance.addPostFrameCallback((_) => _locate(quiet: true));
  }

  @override
  void didUpdateWidget(MapPicker old) {
    super.didUpdateWidget(old);
    if (_ready && (old.value != widget.value || old.near?.id != widget.near?.id)) _map.move(_center, _zoom);
  }

  @override
  void dispose() {
    _map.dispose();
    _words.dispose();
    super.dispose();
  }

  void _pick(double lat, double lng) {
    final bool ok = inEgypt(lat, lng);
    setState(() => _note = ok ? null : AppLocalizations.of(context).mapFar);
    if (ok) widget.onChanged((lat * 1e6).round() / 1e6, (lng * 1e6).round() / 1e6);
  }

  Future<void> _locate({bool quiet = false}) async {
    setState(() => _busy = true);
    final (double, double)? at = await ref.read(hereProvider)();
    if (!mounted) return;
    setState(() => _busy = false);
    if (at != null) return _pick(at.$1, at.$2);
    if (!quiet) setState(() => _note = AppLocalizations.of(context).mapDenied);
  }

  Future<void> _search() async {
    final String words = _words.text.trim();
    if (words.length < 3) return;
    final String none = AppLocalizations.of(context).mapNone;
    setState(() => _busy = true);
    try {
      final Response<List<Object?>> r = await Dio(BaseOptions(connectTimeout: const Duration(seconds: 10), receiveTimeout: const Duration(seconds: 10))).get<List<Object?>>(
        'https://nominatim.openstreetmap.org/search',
        queryParameters: <String, Object?>{'format': 'jsonv2', 'limit': 1, 'countrycodes': 'eg', 'accept-language': langOf(context), 'q': words},
      );
      final Json? hit = jsonList(r.data).firstOrNull;
      if (!mounted) return;
      if (hit == null) {
        setState(() => _note = none);
      } else {
        _pick(double.parse('${hit['lat']}'), double.parse('${hit['lon']}'));
      }
    } catch (_) {
      if (mounted) setState(() => _note = none);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _trouble() {
    if (_note != null) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() => _note ??= AppLocalizations.of(context).mapTrouble);
    });
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l = AppLocalizations.of(context);
    final ColorScheme scheme = Theme.of(context).colorScheme;
    return Column(
      key: const Key('map-picker'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        OutlinedButton.icon(key: const Key('use-location'), onPressed: _busy ? null : _locate, icon: const Icon(Icons.my_location), label: Text(l.mapHere)),
        const SizedBox(height: 8),
        TextField(
          key: const Key('map-search'),
          controller: _words,
          textInputAction: TextInputAction.search,
          onSubmitted: (_) => _search(),
          decoration: InputDecoration(labelText: l.mapSearch, suffixIcon: IconButton(tooltip: l.mapFind, onPressed: _busy ? null : _search, icon: const Icon(Icons.search))),
        ),
        const SizedBox(height: 8),
        ClipRRect(
          borderRadius: BorderRadius.circular(18),
          child: SizedBox(
            height: 240,
            child: Semantics(
              label: l.mapMap,
              child: FlutterMap(
                mapController: _map,
                options: MapOptions(
                  initialCenter: _center,
                  initialZoom: _zoom,
                  minZoom: 5,
                  maxZoom: 18,
                  backgroundColor: scheme.surfaceContainerHighest,
                  interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
                  onMapReady: () => _ready = true,
                  onTap: (_, LatLng at) => _pick(at.latitude, at.longitude),
                ),
                children: <Widget>[
                  TileLayer(
                    urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                    userAgentPackageName: 'app.smarthealth.smarthealth_mobile',
                    errorTileCallback: (_, _, _) => _trouble(),
                  ),
                  if (widget.value case (final double lat, final double lng))
                    DragPin(at: LatLng(lat, lng), color: scheme.error, onDrop: (LatLng p) => _pick(p.latitude, p.longitude)),
                  const Align(
                    alignment: AlignmentDirectional.bottomEnd,
                    child: ColoredBox(color: Color(0xCCFFFFFF), child: Padding(padding: EdgeInsets.symmetric(horizontal: 4), child: Text('© OpenStreetMap', style: TextStyle(fontSize: 11, color: Color(0xFF1F2937))))),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 8),
        if (_note != null) NoteBox(_note!, key: const Key('map-note'), tone: ShPillTone.warning) else Text(l.mapDrag, style: Theme.of(context).textTheme.bodySmall),
      ],
    );
  }
}

/// The pin. It follows the finger and reports the place where it is let go.
class DragPin extends StatefulWidget {
  const DragPin({super.key, required this.at, required this.color, required this.onDrop});

  final LatLng at;
  final Color color;
  final ValueChanged<LatLng> onDrop;

  @override
  State<DragPin> createState() => _DragPinState();
}

class _DragPinState extends State<DragPin> {
  Offset _moved = Offset.zero;

  @override
  Widget build(BuildContext context) {
    final MapCamera camera = MapCamera.of(context);
    final Offset tip = camera.latLngToScreenOffset(widget.at) + _moved;
    return Stack(
      children: <Widget>[
        Positioned(
          left: tip.dx - 24,
          top: tip.dy - 46,
          child: GestureDetector(
            key: const Key('map-pin'),
            onPanUpdate: (DragUpdateDetails d) => setState(() => _moved += d.delta),
            onPanEnd: (_) {
              final LatLng at = camera.screenOffsetToLatLng(camera.latLngToScreenOffset(widget.at) + _moved);
              setState(() => _moved = Offset.zero);
              widget.onDrop(at);
            },
            child: Icon(Icons.location_on, size: 48, color: widget.color),
          ),
        ),
      ],
    );
  }
}
