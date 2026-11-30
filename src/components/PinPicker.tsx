import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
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
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!el.current) return;
    const start = value ?? { lat: 12.1, lng: 75.2 };
    const m = L.map(el.current, { scrollWheelZoom: false }).setView([start.lat, start.lng], value ? 17 : 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => onChangeRef.current({ lat: e.latlng.lat, lng: e.latlng.lng }));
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
          const p = (e.target as L.Marker).getLatLng();
          onChangeRef.current({ lat: p.lat, lng: p.lng });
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
      onChange({ lat: p.lat, lng: p.lng });
      map.current?.setView([p.lat, p.lng], 18);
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
    setError(null);
    setLink('');
    onChange(p);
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
