'use client';

import type { GeoPoint } from '@smarthealth/contracts';
import { GOOGLE_MAPS_KEY } from '@/lib/env';

/** One pin that can be dragged. The page does not know which of the two maps draws it. */
export interface MapEngine {
  kind: 'google' | 'osm';
  move(to: GeoPoint, zoom?: number): void;
  destroy(): void;
}
export interface MapStart {
  box: HTMLElement;
  at: GeoPoint;
  zoom: number;
  /** Left out: the map only shows the place. */
  onPick?: ((at: GeoPoint) => void) | undefined;
  /** The pictures of the map cannot be loaded. The address can still be written by hand. */
  onTrouble: () => void;
}
const PIN =
  '<svg viewBox="0 0 24 32" width="34" height="44" aria-hidden="true"><path d="M12 31C5 21 1 16.5 1 11.5a11 11 0 0 1 22 0C23 16.5 19 21 12 31z" style="fill:var(--primary);stroke:var(--card)" stroke-width="1.6"/><circle cx="12" cy="11.5" r="4.2" style="fill:var(--card)"/></svg>';

async function osm({ box, at, zoom, onPick, onTrouble }: MapStart): Promise<MapEngine> {
  const L = (await import('leaflet')).default;
  const map = L.map(box, { center: at, zoom, scrollWheelZoom: false, attributionControl: true });
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  let loaded = false;
  tiles.on('tileload', () => (loaded = true));
  tiles.on('tileerror', () => {
    if (!loaded) onTrouble();
  });
  const pin = L.marker(at, { draggable: Boolean(onPick), icon: L.divIcon({ className: '', html: PIN, iconSize: [34, 44], iconAnchor: [17, 43] }), alt: 'pin' }).addTo(map);
  if (onPick) {
    pin.on('dragend', () => onPick(pin.getLatLng()));
    map.on('click', (e) => {
      pin.setLatLng(e.latlng);
      onPick(e.latlng);
    });
  }
  const resize = new ResizeObserver(() => map.invalidateSize());
  resize.observe(box);
  return {
    kind: 'osm',
    move(to, z) {
      pin.setLatLng(to);
      map.setView(to, z ?? map.getZoom());
    },
    destroy() {
      resize.disconnect();
      map.remove();
    },
  };
}

interface GMaps {
  Map: new (box: HTMLElement, o: object) => { panTo(p: GeoPoint): void; setZoom(z: number): void; addListener(e: string, f: (e: GEvent) => void): void };
  Marker: new (o: object) => { setPosition(p: GeoPoint): void; addListener(e: string, f: (e: GEvent) => void): void };
}
interface GEvent {
  latLng: { lat(): number; lng(): number };
}
let google: Promise<GMaps> | null = null;
/** Rejects when the key is missing, refused or over its limit, or when Google cannot be reached. */
function loadGoogle(): Promise<GMaps> {
  google ??= new Promise<GMaps>((resolve, reject) => {
    if (!GOOGLE_MAPS_KEY) return reject(new Error('no_key'));
    const w = window as unknown as Record<string, unknown>;
    const stop = setTimeout(() => reject(new Error('timeout')), 8_000);
    w.gm_authFailure = () => {
      refused = true;
      window.dispatchEvent(new Event('sh:google-maps-refused'));
      reject(new Error('refused'));
    };
    w.shMapsReady = () => {
      clearTimeout(stop);
      resolve((w.google as { maps: GMaps }).maps);
    };
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_KEY)}&callback=shMapsReady&loading=async&region=EG`;
    script.onerror = () => reject(new Error('blocked'));
    document.head.append(script);
  });
  return google;
}
let refused = false;

/** Google when there is a working key, OpenStreetMap in every other case, also when Google refuses the key later. */
export async function startMap(start: MapStart): Promise<MapEngine> {
  const maps = refused ? null : await loadGoogle().catch(() => null);
  if (!maps) return osm(start);
  const map = new maps.Map(start.box, { center: start.at, zoom: start.zoom, streetViewControl: false, mapTypeControl: false, gestureHandling: 'cooperative' });
  const pin = new maps.Marker({ map, position: start.at, draggable: Boolean(start.onPick) });
  const pick = (e: GEvent) => {
    const at = { lat: e.latLng.lat(), lng: e.latLng.lng() };
    pin.setPosition(at);
    start.onPick?.(at);
  };
  if (start.onPick) {
    pin.addListener('dragend', pick);
    map.addListener('click', pick);
  }
  let instead: MapEngine | null = null;
  let gone = false;
  const fall = () => {
    start.box.replaceChildren();
    void osm(start).then((m) => (gone ? m.destroy() : (instead = m)));
  };
  window.addEventListener('sh:google-maps-refused', fall);
  return {
    kind: 'google',
    move(to, z) {
      if (instead) return instead.move(to, z);
      pin.setPosition(to);
      map.panTo(to);
      if (z) map.setZoom(z);
    },
    destroy() {
      gone = true;
      window.removeEventListener('sh:google-maps-refused', fall);
      instead?.destroy();
      start.box.replaceChildren();
    },
  };
}
