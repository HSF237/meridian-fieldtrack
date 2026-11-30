import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { WORK_AREA_RINGS } from './workArea';

const OUTER = WORK_AREA_RINGS[0];
const HOLES = WORK_AREA_RINGS.slice(1);

/** Kannur + Kasaragod, with a little room around the edge. */
export const AREA_BOUNDS = L.latLngBounds(OUTER).pad(0.06);

/**
 * A map that only shows Kannur and Kasaragod: it opens framed on the two districts, cannot be
 * scrolled or zoomed out beyond them, loads no tiles outside, and greys out everything else.
 */
export function createAreaMap(el: HTMLElement, opts: { interactiveClick?: boolean } = {}): L.Map {
  const m = L.map(el, {
    scrollWheelZoom: false,
    maxBounds: AREA_BOUNDS,
    maxBoundsViscosity: 1,
    zoomSnap: 0.25,
  });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    bounds: AREA_BOUNDS,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(m);

  m.fitBounds(AREA_BOUNDS);
  m.setMinZoom(m.getZoom());

  // Grey veil over everything outside the work area (Mahe included).
  const world: L.LatLngExpression[] = [
    [-89, -179],
    [-89, 179],
    [89, 179],
    [89, -179],
  ];
  const veil = { stroke: false, fillColor: '#0f172a', fillOpacity: 0.32, interactive: false };
  L.polygon([world, OUTER], veil).addTo(m);
  for (const h of HOLES) L.polygon(h, veil).addTo(m);
  L.polygon(OUTER, { color: '#1d4ed8', weight: 2, opacity: 0.7, dashArray: '6 5', fill: false, interactive: false }).addTo(m);

  // Keep the whole area in view if the box changes size (rotating the phone, desktop sidebar).
  m.on('resize', () => {
    const z = m.getBoundsZoom(AREA_BOUNDS);
    m.setMinZoom(z);
    if (m.getZoom() < z) m.setZoom(z);
  });

  if (opts.interactiveClick) el.style.cursor = 'crosshair';
  return m;
}

/** Zoom to these points, never wider than the work area. */
export function fitPoints(m: L.Map, pts: [number, number][], maxZoom = 15): void {
  if (pts.length === 0) {
    m.fitBounds(AREA_BOUNDS);
    return;
  }
  if (pts.length === 1) {
    m.setView(pts[0], Math.min(maxZoom + 1, 16));
    return;
  }
  m.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom });
}
