import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { createAreaMap } from '../lib/areaMap';
import { WORK_AREA_NAME, insideWorkArea } from '../lib/workArea';
import { geoErrorMessage, getPosition, parseLatLng } from '../lib/geo';
import Icon from './Icon';
import { Button, ErrorBox, inputClass } from './ui';

export interface LatLng {
  lat: number;
  lng: number;
}

/** A pin drawn with CSS, so no marker image files are needed. */
export const pinIcon = (tone: 'brand' | 'hot' | 'good' = 'brand') =>
  L.divIcon({ className: `pin-icon ${tone}`, html: '<span></span>', iconSize: [30, 40], iconAnchor: [15, 38] });

/**
 * Set a site's location three ways: tap or drag the pin on the map, use this phone's GPS,
 * or paste a Google Maps link / coordinates.
 */
export default function PinPicker({ value, onChange }: { value: LatLng | null; onChange: (v: LatLng) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Sites must be inside Kannur + Kasaragod.
  const place = (v: LatLng): boolean => {
    if (!insideWorkArea(v.lat, v.lng)) {
      setError(`That spot is outside ${WORK_AREA_NAME}. Sites must be inside the two districts.`);
      return false;
    }
    setError(null);
    onChange(v);
    return true;
  };
  const placeRef = useRef(place);
  placeRef.current = place;
  const valueRef = useRef(value);
  valueRef.current = value;
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!el.current) return;
    const m = createAreaMap(el.current, { interactiveClick: true });
    if (value) m.setView([value.lat, value.lng], 17);
    m.on('click', (e: L.LeafletMouseEvent) => placeRef.current({ lat: e.latlng.lat, lng: e.latlng.lng }));
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
      marker.current = null;
    };
    // The map is created once; `value` changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !value) return;
    if (!marker.current) {
      marker.current = L.marker([value.lat, value.lng], { draggable: true, icon: pinIcon() })
        .on('dragend', (e) => {
          const mk = e.target as L.Marker;
          const p = mk.getLatLng();
          // Dragged outside the districts: snap back to where it was.
          const prev = valueRef.current;
          if (!placeRef.current({ lat: p.lat, lng: p.lng }) && prev) mk.setLatLng([prev.lat, prev.lng]);
        })
        .addTo(m);
    } else {
      marker.current.setLatLng([value.lat, value.lng]);
    }
    if (!m.getBounds().pad(-0.2).contains([value.lat, value.lng])) m.setView([value.lat, value.lng], Math.max(m.getZoom(), 16));
  }, [value]);

  async function pinFromGps() {
    setBusy(true);
    setError(null);
    try {
      const p = await getPosition();
      if (place({ lat: p.lat, lng: p.lng })) map.current?.setView([p.lat, p.lng], 18);
    } catch (e) {
      setError(geoErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function pinFromLink() {
    const p = parseLatLng(link);
    if (!p) {
      setError(
        link.includes('goo.gl')
          ? 'Short links hide the location. Open the link in Google Maps, copy the long address from the browser, or long-press the spot and copy its numbers.'
          : 'Could not find a location in that. Paste a Google Maps link or numbers like 12.1036, 75.2105.',
      );
      return;
    }
    if (!place(p)) return;
    setLink('');
    map.current?.setView([p.lat, p.lng], 18);
  }

  return (
    <div className="space-y-2.5">
      <div ref={el} className="map-box pin-map" />
      <p className="small muted">
        {value
          ? `Pinned at ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}. Drag the pin or tap the map to move it.`
          : 'Tap the map to drop the pin, or use one of the options below.'}
      </p>
      <Button variant="secondary" full busy={busy} onClick={() => void pinFromGps()}>
        <Icon name="target" />
        Use my current location
      </Button>
      <div className="flex gap-2">
        <input
          className={`${inputClass} min-w-0 flex-1`}
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="Paste a Google Maps link or 12.10, 75.21"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              pinFromLink();
            }
          }}
        />
        <Button variant="secondary" onClick={pinFromLink} disabled={!link.trim()}>
          Set
        </Button>
      </div>
      <ErrorBox message={error} />
    </div>
  );
}
