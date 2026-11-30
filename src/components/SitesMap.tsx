import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { pinIcon } from './PinPicker';

export interface SitePin {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** Shown under the name in the label. */
  detail?: string;
  tone?: 'brand' | 'hot' | 'good';
}

/** Pinned sites on a map; tapping a pin's label opens the site. */
export default function SitesMap({
  pins,
  height,
  me,
  focusNearest,
}: {
  pins: SitePin[];
  height?: number;
  /** "You are here" dot. */
  me?: { lat: number; lng: number } | null;
  /** Zoom to me and this many nearest pins instead of all pins. */
  focusNearest?: number;
}) {
  const navigate = useNavigate();
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { scrollWheelZoom: false }).setView([12.1, 75.2], 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(m);
    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    const group = layer.current;
    if (!m || !group) return;
    group.clearLayers();
    for (const p of pins) {
      // Built from text nodes: site names come from user input.
      const box = document.createElement('button');
      box.type = 'button';
      box.className = 'pin-popup';
      const b = document.createElement('b');
      b.textContent = p.name;
      box.appendChild(b);
      if (p.detail) {
        const s = document.createElement('span');
        s.textContent = p.detail;
        box.appendChild(s);
      }
      const open = document.createElement('span');
      open.className = 'open';
      open.textContent = 'Open site →';
      box.appendChild(open);
      box.addEventListener('click', () => navigate(`/sites/${p.id}`));
      L.marker([p.lat, p.lng], { icon: pinIcon(p.tone ?? 'brand') }).bindPopup(box).addTo(group);
    }
    if (me) {
      L.circleMarker([me.lat, me.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#2d5bff', fillOpacity: 1 })
        .bindTooltip('You are here')
        .addTo(group);
    }
    const focus = me && focusNearest ? pins.slice(0, focusNearest) : pins;
    const pts = [...focus.map((p) => [p.lat, p.lng] as [number, number]), ...(me ? [[me.lat, me.lng] as [number, number]] : [])];
    if (pts.length === 1) m.setView(pts[0], 16);
    else if (pts.length > 1) m.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 16 });
  }, [pins, navigate, me, focusNearest]);

  return <div ref={el} className="map-box" style={height ? { height } : undefined} />;
}
