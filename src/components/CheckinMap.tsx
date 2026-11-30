import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  label: string;
  /** false = checked in far from the school's saved location */
  verified: boolean | null;
}

/** Today's check-ins on a free OpenStreetMap map. */
export default function CheckinMap({ points }: { points: MapPoint[] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { scrollWheelZoom: false }).setView([20.6, 78.9], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(m);
    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    return () => {
      m.remove();
      map.current = null;
      layer.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    const group = layer.current;
    if (!m || !group) return;
    group.clearLayers();
    for (const p of points) {
      // Text node, not HTML: school and staff names come from user input.
      const popup = document.createElement('div');
      popup.textContent = p.label;
      L.circleMarker([p.lat, p.lng], {
        radius: 8,
        color: p.verified === false ? '#c46a05' : '#2d5bff',
        fillOpacity: 0.85,
        weight: 2,
      })
        .bindPopup(popup)
        .addTo(group);
    }
    if (points.length) {
      m.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])), { padding: [30, 30], maxZoom: 14 });
    }
  }, [points]);

  return <div ref={el} className="map-box" />;
}
