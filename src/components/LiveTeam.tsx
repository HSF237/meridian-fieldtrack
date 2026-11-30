import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { useNavigate } from 'react-router-dom';
import { createAreaMap, fitPoints } from '../lib/areaMap';
import { pinIcon } from './PinPicker';
import { rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { LIVE_STALE_AFTER_MIN } from '../lib/config';
import { ROLE_LABEL, formatTime, startOfToday, timeAgo } from '../lib/format';
import { mapsLink } from '../lib/geo';
import { WORK_AREA_NAME, insideWorkArea } from '../lib/workArea';
import type { Profile, StaffLocation } from '../lib/types';
import { teamOf, useProfiles } from '../lib/useProfiles';
import Avatar from './Avatar';
import { Chip } from './Badges';
import Icon from './Icon';
import { rise } from './Motion';
import { ErrorBox } from './ui';

type Freshness = 'live' | 'stale' | 'outside' | 'off' | 'none';

const COLORS: Record<Exclude<Freshness, 'none'>, string> = { live: '#0f9d77', stale: '#c46a05', outside: '#7c3aed', off: '#94a3b8' };

function freshness(l: StaffLocation | undefined): Freshness {
  if (!l) return 'none';
  if (!l.on_duty) return 'off';
  if (l.outside_area) return 'outside';
  const ageMin = (Date.now() - new Date(l.updated_at).getTime()) / 60000;
  return ageMin <= LIVE_STALE_AFTER_MIN ? 'live' : 'stale';
}

const ORDER: Record<Freshness, number> = { live: 0, stale: 1, outside: 2, off: 3, none: 4 };

interface SiteDot {
  id: string;
  name: string;
  lat: number;
  lng: number;
  status: 'prospect' | 'lead' | 'client';
  district: string | null;
}

/** Extra numbers to show under each name (from the dashboard summary). */
export type TeamStats = Record<string, { visits_today: number; leads_today: number }>;

/**
 * The live map plus every team member by name: on duty, stale, off duty or not started.
 * `compact` is the version for the CEO's home screen; the full page adds today's route.
 */
export default function LiveTeam({
  compact = false,
  home = false,
  showSites = false,
  stats,
}: {
  compact?: boolean;
  /** The CEO's home screen: a tall map first, with "Mark a site". */
  home?: boolean;
  /** Also draw every pinned site; tapping one opens it. */
  showSites?: boolean;
  stats?: TeamStats;
}) {
  compact = compact || home;
  const me = useMe();
  const navigate = useNavigate();
  const [sites, setSites] = useState<SiteDot[]>([]);
  const [marking, setMarking] = useState(false);
  const [markError, setMarkError] = useState<string | null>(null);
  const markingRef = useRef(false);
  markingRef.current = marking;
  const sitesLayer = useRef<L.LayerGroup | null>(null);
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

  // Field people only: staff and heads (the CEO and admins are not tracked).
  const team = useMemo<Profile[]>(
    () => teamOf(me, profiles).filter((p) => p.role === 'staff' || p.role === 'head'),
    [me, profiles],
  );
  const byId = useMemo(() => Object.fromEntries(locs.map((l) => [l.staff_id, l])), [locs]);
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
    if (!showSites) return;
    void supabase
      .from('schools')
      .select('id, name, lat, lng, status, district')
      .not('lat', 'is', null)
      .limit(1000)
      .then(({ data }) => setSites(rows<SiteDot>(data)));
  }, [showSites]);

  useEffect(() => {
    void load();
    const channel = supabase
      .channel(`live-team-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'staff_locations' }, (payload) => {
        const row = payload.new as StaffLocation;
        if (!row?.staff_id) return;
        setLocs((prev) => [row, ...prev.filter((l) => l.staff_id !== row.staff_id)]);
      })
      .subscribe();
    // Fallback refresh; also keeps "x min ago" labels and colours current.
    const t = setInterval(() => {
      setTick((n) => n + 1);
      void load();
    }, 60000);
    return () => {
      clearInterval(t);
      void supabase.removeChannel(channel);
    };
  }, [load]);

  // Today's route for the selected person.
  useEffect(() => {
    if (!selected) {
      setTrail([]);
      return;
    }
    void supabase
      .from('location_pings')
      .select('lat, lng')
      .eq('staff_id', selected)
      .gte('created_at', startOfToday().toISOString())
      .order('created_at')
      .limit(2000)
      .then(({ data }) => setTrail(rows<{ lat: number; lng: number }>(data).map((p) => [p.lat, p.lng])));
  }, [selected, locs]);

  useEffect(() => {
    if (!el.current) return;
    // Kannur + Kasaragod only; zooms in once someone is on duty.
    const m = createAreaMap(el.current);
    map.current = m;
    sitesLayer.current = L.layerGroup().addTo(m);
    line.current = L.layerGroup().addTo(m);
    markers.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => {
      if (!markingRef.current) return;
      const { lat, lng } = e.latlng;
      if (!insideWorkArea(lat, lng)) {
        setMarkError(`That spot is outside ${WORK_AREA_NAME}.`);
        return;
      }
      setMarking(false);
      navigate(`/sites/new?lat=${lat.toFixed(6)}&lng=${lng.toFixed(6)}`);
    });
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const group = sitesLayer.current;
    if (!group) return;
    group.clearLayers();
    for (const st of sites) {
      const label = document.createElement('div');
      label.textContent = st.name; // text, not HTML
      L.marker([st.lat, st.lng], { icon: pinIcon(st.status === 'client' ? 'brand' : 'good'), riseOnHover: true })
        .bindTooltip(label, { direction: 'top', offset: [0, -34] })
        .on('click', () => navigate(`/sites/${st.id}`))
        .addTo(group);
    }
  }, [sites, navigate]);

  const placed = useMemo(() => locs.filter((l) => l.lat != null && l.lng != null && !(l.on_duty && l.outside_area)), [locs]);

  useEffect(() => {
    const m = map.current;
    const group = markers.current;
    if (!m || !group) return;
    group.clearLayers();
    for (const l of placed) {
      const f = freshness(l) as Exclude<Freshness, 'none'>;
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
        .bindTooltip(label, { direction: 'top', offset: [0, -8], permanent: f === 'live' && compact })
        .on('click', () => setSelected(l.staff_id))
        .addTo(group);
    }
    const onDuty = placed.filter((l) => l.on_duty);
    if (!fitted.current && onDuty.length) {
      fitPoints(m, onDuty.map((l) => [l.lat!, l.lng!] as [number, number]), 15);
      fitted.current = true;
    }
  }, [placed, selected, nameOf, compact]);

  useEffect(() => {
    const group = line.current;
    if (!group) return;
    group.clearLayers();
    if (trail.length > 1) {
      L.polyline(trail, { color: '#2d5bff', weight: 4, opacity: 0.7 }).addTo(group);
      L.circleMarker(trail[0], { radius: 5, color: '#2d5bff', fillOpacity: 1 }).bindTooltip('Start of day').addTo(group);
    }
  }, [trail]);

  function focus(id: string) {
    const l = byId[id];
    setSelected(id === selected ? null : id);
    if (l?.lat != null && l.lng != null) map.current?.setView([l.lat, l.lng], 15);
  }

  const people = [...team].sort(
    (a, b) =>
      ORDER[freshness(byId[a.id])] - ORDER[freshness(byId[b.id])] ||
      (byId[b.id]?.updated_at ?? '').localeCompare(byId[a.id]?.updated_at ?? '') ||
      a.full_name.localeCompare(b.full_name),
  );
  const onDutyCount = team.filter((p) => byId[p.id]?.on_duty).length;

  return (
    <div className={`live-team ${compact ? 'compact' : ''}`}>
      <ErrorBox message={error} />
      <div className="live-team-grid">
        <div className="card map-card" style={{ padding: 8 }}>
          <div ref={el} className={`map-box live ${home ? 'home' : ''} ${marking ? 'marking' : ''}`} />
          {home && (
            <div className="map-actions">
              {marking ? (
                <>
                  <span className="map-hint">Tap the map where the site is</span>
                  <button type="button" className="map-btn" onClick={() => { setMarking(false); setMarkError(null); }}>
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="map-btn primary" onClick={() => { setMarking(true); setMarkError(null); }}>
                    <Icon name="pin" className="h-4 w-4" />
                    Mark a site
                  </button>
                  <button type="button" className="map-btn" onClick={() => navigate('/live')}>
                    <Icon name="map" className="h-4 w-4" />
                    Full map
                  </button>
                </>
              )}
            </div>
          )}
          {markError && <p className="small px-2 pt-2 font-bold" style={{ color: 'var(--hot)' }}>{markError}</p>}
          <div className="legend">
            <span>
              <i style={{ background: COLORS.live }} />
              Live
            </span>
            <span>
              <i style={{ background: COLORS.stale }} />
              {LIVE_STALE_AFTER_MIN}+ min ago
            </span>
            <span>
              <i style={{ background: COLORS.off }} />
              Off duty
            </span>
            {showSites && (
              <>
                <span>
                  <i style={{ background: 'var(--brand)' }} />
                  Project
                </span>
                <span>
                  <i style={{ background: 'var(--good)' }} />
                  Enquiry
                </span>
              </>
            )}
            <span className="muted">Only {WORK_AREA_NAME}, Mon–Sat 9–6</span>
          </div>
        </div>

        <div className="list live-team-list rise">
          <div className="live-team-head">
            <b>Team</b>
            <span className="small muted">
              {onDutyCount} of {team.length} on duty
            </span>
          </div>
          {people.length === 0 ? (
            <p className="small muted px-4 py-4">Add your team on the Team page; their names show here.</p>
          ) : (
            people.map((p, i) => {
              const l = byId[p.id];
              const f = freshness(l);
              const s = stats?.[p.id];
              const sub =
                f === 'outside'
                  ? `On duty · outside ${WORK_AREA_NAME} since ${formatTime(l!.updated_at)}, location not shared`
                  : f === 'live' || f === 'stale'
                  ? `On duty since ${l?.duty_started_at ? formatTime(l.duty_started_at) : '—'} · seen ${timeAgo(l!.updated_at)}`
                  : f === 'off'
                    ? `Off duty · last seen ${timeAgo(l!.updated_at)}`
                    : 'Has not started duty yet';
              return (
                <div key={p.id} className={`row ${p.id === selected ? 'selected' : ''}`} style={rise(Math.min(i, 10))}>
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => focus(p.id)}>
                    <Avatar name={p.full_name} />
                    <span className="row-body">
                      <span className="row-title block">
                        {p.full_name}
                        {p.role === 'head' ? <span className="muted font-normal"> · {ROLE_LABEL.head}</span> : null}
                      </span>
                      <span className="row-sub block">
                        {sub}
                        {s ? ` · ${s.visits_today} visit${s.visits_today === 1 ? '' : 's'} today` : ''}
                        {p.id === selected && trail.length > 1 ? ' · route shown' : ''}
                      </span>
                    </span>
                  </button>
                  <Chip tone={f === 'live' ? 'good' : f === 'stale' ? 'warn' : f === 'outside' ? 'hot' : 'plain'} dot={f === 'live' || f === 'stale'}>
                    {f === 'live' ? 'Live' : f === 'stale' ? 'Away' : f === 'outside' ? 'Outside area' : f === 'off' ? 'Off' : '—'}
                  </Chip>
                  {!compact && l?.lat != null && l.lng != null && (
                    <a className="icon-btn" href={mapsLink(l.lat, l.lng)} target="_blank" rel="noreferrer" aria-label="Open in Google Maps">
                      <Icon name="nav" className="h-[18px] w-[18px]" />
                    </a>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
