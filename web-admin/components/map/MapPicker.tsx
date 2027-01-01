'use client';

import 'leaflet/dist/leaflet.css';
import type { GeoPoint } from '@smarthealth/contracts';
import { LocateFixed, MapPinOff, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { Beat } from '@/components/skeletons/HoloSkeleton';
import { defineText, useLang, useText } from '@/lib/i18n/text';
import { startMap, type MapEngine } from './engines';

const TEXT = defineText(
  {
    map: 'الخريطة', here: 'استخدم مكاني الحالي', search: 'دوّر على عنوان أو مكان', find: 'بحث', drag: 'اسحب العلامة أو دوس على الخريطة لتحديد المكان بالظبط.',
    denied: 'المتصفح مش سامح بالموقع. فعّله من إعدادات الموقع، أو حدد المكان على الخريطة.', far: 'مكانك الحالي بره مصر. حدد العنوان على الخريطة.',
    none: 'ملقيناش العنوان ده. جرّب اسم الشارع والمدينة.', trouble: 'صور الخريطة مش بتحمّل دلوقتي. اكتب العنوان بالتفصيل وهيوصل عادي.',
  },
  {
    map: 'Map', here: 'Use current location', search: 'Search for an address or place', find: 'Search', drag: 'Drag the pin or tap the map to mark the exact place.',
    denied: 'The browser does not allow the location. Turn it on in the site settings, or mark the place on the map.', far: 'You are outside Egypt now. Mark the address on the map.',
    none: 'That address was not found. Try the street and the city.', trouble: 'The pictures of the map do not load now. Write the address in detail and it still works.',
  },
);
const CAIRO: GeoPoint = { lat: 30.0444, lng: 31.2357 };
const inEgypt = (p: GeoPoint) => p.lat >= 21.5 && p.lat <= 32 && p.lng >= 24 && p.lng <= 37.5;
const round = (p: GeoPoint): GeoPoint => ({ lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6 });

/**
 * The location leaves the browser only as the small map pictures around it. A search sends what was typed, and
 * nothing about the person, to OpenStreetMap, and only when the button is pressed.
 */
export function MapPicker({ value, near, onChange, locateAtStart = false }: { value: GeoPoint | null; near?: GeoPoint | undefined; onChange?: (at: GeoPoint) => void; locateAtStart?: boolean }) {
  const t = useText(TEXT);
  const { locale } = useLang();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapEngine | null>(null);
  const change = useRef(onChange);
  change.current = onChange;
  const [note, setNote] = useState<keyof typeof t | null>(null);
  const [busy, setBusy] = useState(false);
  const [words, setWords] = useState('');
  const first = useRef({ at: value ?? near ?? CAIRO, zoom: value ? 16 : near ? 11 : 6 });

  useEffect(() => {
    let gone = false;
    void startMap({
      box: box.current!,
      ...first.current,
      onPick: change.current
        ? (at) => {
            if (!inEgypt(at)) return setNote('far');
            setNote(null);
            change.current?.(round(at));
          }
        : undefined,
      onTrouble: () => setNote('trouble'),
    })
      .then((m) => {
        if (gone) return m.destroy();
        map.current = m;
        box.current?.setAttribute('data-map', m.kind);
      })
      .catch(() => setNote('trouble'));
    return () => {
      gone = true;
      map.current?.destroy();
      map.current = null;
    };
  }, []);

  const [lat, lng] = [value?.lat ?? near?.lat, value?.lng ?? near?.lng];
  const exact = value !== null;
  useEffect(() => {
    if (lat !== undefined && lng !== undefined) map.current?.move({ lat, lng }, exact ? 16 : 11);
  }, [lat, lng, exact]);

  const locate = (quiet = false) => {
    if (!navigator.geolocation) return setNote('denied');
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setBusy(false);
        const at = { lat: coords.latitude, lng: coords.longitude };
        if (!inEgypt(at)) return setNote('far');
        setNote(null);
        onChange?.(round(at));
      },
      () => {
        setBusy(false);
        if (!quiet) setNote('denied');
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  };
  const asked = useRef(false);
  useEffect(() => {
    if (!locateAtStart || asked.current || value) return;
    asked.current = true;
    locate(true);
  });

  const search = async () => {
    if (words.trim().length < 3) return;
    setBusy(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=eg&accept-language=${locale}&q=${encodeURIComponent(words.trim())}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000), referrerPolicy: 'origin' });
      const [hit] = (await res.json()) as Array<{ lat: string; lon: string }>;
      if (!hit) setNote('none');
      else {
        setNote(null);
        onChange?.(round({ lat: Number(hit.lat), lng: Number(hit.lon) }));
      }
    } catch {
      setNote('none');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2" data-testid="map-picker" data-guide="map">
      {onChange ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" data-testid="use-location" className={BTN_SECONDARY} disabled={busy} onClick={() => locate()}>
            {busy ? <Beat /> : <LocateFixed className="h-4 w-4" aria-hidden="true" />}
            {t.here}
          </button>
          <div className="flex min-w-56 flex-1 gap-2">
            <input
              type="search"
              aria-label={t.search}
              placeholder={t.search}
              value={words}
              onChange={(e) => setWords(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                void search();
              }}
              className={FIELD}
            />
            <button type="button" aria-label={t.find} data-icon-only className={BTN_SECONDARY} disabled={busy} onClick={() => void search()}><Search className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        </div>
      ) : null}
      <div ref={box} dir="ltr" role="application" aria-label={t.map} className="relative z-0 h-64 w-full overflow-hidden rounded-2xl border border-border bg-muted" />
      {note ? (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-warning-surface p-3 text-sm text-foreground"><MapPinOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{t[note]}</p>
      ) : onChange ? <p className="text-xs text-muted-foreground">{t.drag}</p> : null}
    </div>
  );
}
