import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { rows, supabase } from '../lib/supabase';
import { LIVE_STALE_AFTER_MIN } from '../lib/config';
import { formatTime, startOfToday, timeAgo } from '../lib/format';
import { mapsLink } from '../lib/geo';
import type { StaffLocation } from '../lib/types';
import { useProfiles } from '../lib/useProfiles';
import Avatar from '../components/Avatar';
import { Chip } from '../components/Badges';
import Icon from '../components/Icon';
import { rise } from '../components/Motion';
import { Empty, ErrorBox, PageHeader } from '../components/ui';

type Freshness = 'live' | 'stale' | 'off';

const COLORS: Record<Freshness, string> = { live: '#0f9d77', stale: '#c46a05', off: '#94a3b8' };

function freshness(l: StaffLocation): Freshness {
  if (!l.on_duty) return 'off';
  const ageMin = (Date.now() - new Date(l.updated_at).getTime()) / 60000;
  return ageMin <= LIVE_STALE_AFTER_MIN ? 'live' : 'stale';
}

/** Where everyone on duty is now, with today's trail for the selected person. */
export default function LiveMap() {
  const profiles = useProfiles();
  const [locs, setLocs] = useState<StaffLocation[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [trail, setTrail] = useState<[number, number][]>([]);
  const [error, setError] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  const line = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);

  const nameOf = useCallback((id: string) => profiles.find((p) => p.id === id)?.full_name ?? 'Staff', [profiles]);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from('staff_locations').select('*');
    if (err) {
      setError(err.message);
      return;
    }
    setError(null);
    setLocs(rows<StaffLocation>(data));
  }, []);

  useEffect(() => {
    void load();
    const channel = supabase
      .channel(`live-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'staff_locations' }, (payload) => {
        const row = payload.new as StaffLocation;
        if (!row?.staff_id) return;
        setLocs((prev) => [row, ...prev.filter((l) => l.staff_id !== row.staff_id)]);
      })
      .subscribe();
    // Fallback refresh, and keeps "x min ago" labels current.
    const t = setInterval(() => {
      setTick((n) => n + 1);
      void load();
    }, 60000);
    return () => {
      clearInterval(t);
      void supabase.removeChannel(channel);
    };
  }, [load]);

  // Today's trail for the selected person.
  useEffect(() => {
    if (!selected) {
      setTrail([]);
      return;
    }
    void supabase
      .from('location_pings')
      .select('lat, lng, created_at')
      .eq('staff_id', selected)
      .gte('created_at', startOfToday().toISOString())
      .order('created_at')
      .limit(2000)
      .then(({ data }) => setTrail(rows<{ lat: number; lng: number }>(data).map((p) => [p.lat, p.lng])));
  }, [selected, locs]);

  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { scrollWheelZoom: false }).setView([11.1, 75.9], 8);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(m);
    map.current = m;
    line.current = L.layerGroup().addTo(m);
    markers.current = L.layerGroup().addTo(m);
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  const placed = useMemo(() => locs.filter((l) => l.lat != null && l.lng != null), [locs]);

  useEffect(() => {
    const m = map.current;
    const group = markers.current;
    if (!m || !group) return;
    group.clearLayers();
    for (const l of placed) {
      const f = freshness(l);
      const label = document.createElement('div');
      // Text, not HTML: names come from user input.
      label.textContent = `${nameOf(l.staff_id)} · ${f === 'off' ? 'off duty' : `seen ${timeAgo(l.updated_at)}`}`;
      L.circleMarker([l.lat!, l.lng!], {
        radius: l.staff_id === selected ? 11 : 8,
        color: COLORS[f],
        fillColor: COLORS[f],
        fillOpacity: f === 'off' ? 0.35 : 0.85,
        weight: 3,
      })
        .bindTooltip(label, { direction: 'top', offset: [0, -8] })
        .on('click', () => setSelected(l.staff_id))
        .addTo(group);
    }
    const live = placed.filter((l) => l.on_duty);
    if (!fitted.current && live.length) {
      m.fitBounds(L.latLngBounds(live.map((l) => [l.lat!, l.lng!] as [number, number])), { padding: [40, 40], maxZoom: 15 });
      fitted.current = true;
    }
  }, [placed, selected, nameOf]);

  useEffect(() => {
    const group = line.current;
    if (!group) return;
    group.clearLayers();
    if (trail.length > 1) {
      L.polyline(trail, { color: '#2d5bff', weight: 4, opacity: 0.7 }).addTo(group);
      L.circleMarker(trail[0], { radius: 5, color: '#2d5bff', fillOpacity: 1 }).bindTooltip('Start of day').addTo(group);
    }
  }, [trail]);

  function focus(l: StaffLocation) {
    setSelected(l.staff_id === selected ? null : l.staff_id);
    if (l.lat != null && l.lng != null) map.current?.setView([l.lat, l.lng], 15);
  }

  const sorted = [...locs].sort((a, b) => {
    const order: Record<Freshness, number> = { live: 0, stale: 1, off: 2 };
    return order[freshness(a)] - order[freshness(b)] || b.updated_at.localeCompare(a.updated_at);
  });
  const onDuty = locs.filter((l) => l.on_duty).length;

  return (
    <>
      <PageHeader title="Live map" back="/" />
      <p className="small muted -mt-1 mb-3">
        {onDuty} on duty now. Locations update about once a minute while staff keep FieldTrack open.
      </p>
      <ErrorBox message={error} />
      <div className="card" style={{ padding: 8 }}>
        <div ref={el} className="map-box live" />
        <div className="legend">
          <span>
            <i style={{ background: COLORS.live }} />
            Live
          </span>
          <span>
            <i style={{ background: COLORS.stale }} />
            Not seen for {LIVE_STALE_AFTER_MIN}+ min
          </span>
          <span>
            <i style={{ background: COLORS.off }} />
            Off duty
          </span>
        </div>
      </div>

      <div className="mt-4">
        {sorted.length === 0 ? (
          <Empty title="Nobody has started duty yet" icon="nav">
            Staff tap Start duty on their Today screen when they head out.
          </Empty>
        ) : (
          <div className="list rise">
            {sorted.map((l, i) => {
              const f = freshness(l);
              return (
                <div key={l.staff_id} className={`row ${l.staff_id === selected ? 'selected' : ''}`} style={rise(i)}>
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => focus(l)}>
                    <Avatar name={nameOf(l.staff_id)} />
                    <span className="row-body">
                      <span className="row-title block">{nameOf(l.staff_id)}</span>
                      <span className="row-sub block">
                        {l.on_duty
                          ? `On duty since ${l.duty_started_at ? formatTime(l.duty_started_at) : '—'} · seen ${timeAgo(l.updated_at)}`
                          : `Off duty · last seen ${timeAgo(l.updated_at)}`}
                        {l.staff_id === selected && trail.length > 1 ? ' · trail shown' : ''}
                      </span>
                    </span>
                  </button>
                  <Chip tone={f === 'live' ? 'good' : f === 'stale' ? 'warn' : 'plain'} dot={f !== 'off'}>
                    {f === 'live' ? 'Live' : f === 'stale' ? 'Stale' : 'Off'}
                  </Chip>
                  {l.lat != null && l.lng != null && (
                    <a className="icon-btn" href={mapsLink(l.lat, l.lng)} target="_blank" rel="noreferrer" aria-label="Open in Google Maps">
                      <Icon name="nav" className="h-[18px] w-[18px]" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
