import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { siteStageLabel } from '../lib/config';
import { directionsLink, distanceM, formatDistance, geoErrorMessage, getPosition, type Position } from '../lib/geo';
import type { SiteStage } from '../lib/types';
import { Chip } from '../components/Badges';
import Icon from '../components/Icon';
import { rise } from '../components/Motion';
import SitesMap, { type SitePin } from '../components/SitesMap';
import { Empty, Loading, Notice, PageHeader, Tabs, Tile } from '../components/ui';

interface Row {
  id: string;
  name: string;
  district: string | null;
  status: 'prospect' | 'lead' | 'client';
  lat: number;
  lng: number;
  owner_id: string | null;
}

interface Latest {
  site_id: string;
  stage: SiteStage;
  progress: number;
  issue: string | null;
  created_at: string;
}

type Scope = 'mine' | 'all';

/** For field staff: where am I, which sites are closest, and one tap to get directions. */
export default function NearbyMap() {
  const me = useMe();
  const [scope, setScope] = useState<Scope>('all');
  const [pos, setPos] = useState<Position | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [sites, setSites] = useState<Row[]>([]);
  const [latest, setLatest] = useState<Record<string, Latest>>({});
  const [loading, setLoading] = useState(true);

  const locate = useCallback(async () => {
    setGeoError(null);
    try {
      setPos(await getPosition());
    } catch (e) {
      setGeoError(geoErrorMessage(e));
    }
  }, []);

  useEffect(() => {
    void locate();
    void Promise.all([
      supabase.from('schools').select('id, name, district, status, lat, lng, owner_id').not('lat', 'is', null).limit(1000),
      supabase.from('site_updates').select('site_id, stage, progress, issue, created_at').order('created_at', { ascending: false }).limit(1000),
    ]).then(([s, u]) => {
      setSites(rows<Row>(s.data));
      const map: Record<string, Latest> = {};
      for (const r of rows<Latest>(u.data)) if (!map[r.site_id]) map[r.site_id] = r;
      setLatest(map);
      setLoading(false);
    });
  }, [locate]);

  const here = useMemo(() => (pos ? { lat: pos.lat, lng: pos.lng } : null), [pos]);

  const list = useMemo(() => {
    const scoped = scope === 'mine' ? sites.filter((s) => s.owner_id === me.id) : sites;
    return scoped
      .map((s) => ({ ...s, meters: here ? distanceM(here, s) : null }))
      .sort((a, b) => (a.meters ?? 0) - (b.meters ?? 0) || a.name.localeCompare(b.name));
  }, [sites, scope, me.id, here]);

  const pins = useMemo<SitePin[]>(
    () =>
      list.map((s) => {
        const u = latest[s.id];
        return {
          id: s.id,
          name: s.name,
          lat: s.lat,
          lng: s.lng,
          detail: [s.meters != null ? `${formatDistance(s.meters)} away` : null, u ? `${siteStageLabel(u.stage)} · ${u.progress}%` : null]
            .filter(Boolean)
            .join(' · '),
          tone: u?.issue ? ('hot' as const) : s.status === 'client' ? ('brand' as const) : ('good' as const),
        };
      }),
    [list, latest],
  );

  const mine = sites.filter((s) => s.owner_id === me.id).length;

  return (
    <>
      <PageHeader title="Sites near me" back="/" />
      <Tabs
        value={scope}
        onChange={setScope}
        options={[
          { value: 'all', label: 'All sites', count: sites.length },
          { value: 'mine', label: 'My sites', count: mine },
        ]}
      />
      {geoError && (
        <div className="mt-3">
          <Notice tone="warning">
            {geoError}{' '}
            <button type="button" className="font-bold underline" onClick={() => void locate()}>
              Try again
            </button>
          </Notice>
        </div>
      )}

      {loading ? (
        <Loading />
      ) : (
        <>
          <div className="card mt-3" style={{ padding: 8 }}>
            <SitesMap pins={pins} me={here} focusNearest={here ? 5 : undefined} height={340} />
            <div className="legend">
              <span>
                <i style={{ background: 'var(--brand)', borderRadius: 99 }} />
                You
              </span>
              <span>
                <i style={{ background: 'var(--brand)' }} />
                Project
              </span>
              <span>
                <i style={{ background: 'var(--good)' }} />
                Enquiry
              </span>
              <span>
                <i style={{ background: 'var(--hot)' }} />
                Issue
              </span>
            </div>
          </div>

          {list.length === 0 ? (
            <div className="mt-4">
              <Empty title={scope === 'mine' ? 'No pinned sites with you yet' : 'No pinned sites yet'} icon="pin">
                Sites appear here once they have a pin.
              </Empty>
            </div>
          ) : (
            <div className="list rise mt-4">
              {list.slice(0, 40).map((s, i) => {
                const u = latest[s.id];
                return (
                  <div key={s.id} className="row" style={rise(Math.min(i, 10))}>
                    <Link to={`/sites/${s.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <Tile icon="school" tone={u?.issue ? 'hot' : s.status === 'client' ? 'brand' : 'good'} />
                      <span className="row-body">
                        <span className="row-title block">{s.name}</span>
                        <span className="row-sub block">
                          {[s.meters != null ? formatDistance(s.meters) : null, s.district, u ? `${siteStageLabel(u.stage)} ${u.progress}%` : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                    </Link>
                    {i === 0 && s.meters != null && s.meters <= 200 && (
                      <Chip tone="good" dot>
                        Here
                      </Chip>
                    )}
                    <a
                      className="icon-btn"
                      href={directionsLink(s.lat, s.lng)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Directions to ${s.name}`}
                      style={{ background: 'var(--brand-soft)', color: 'var(--brand)' }}
                    >
                      <Icon name="nav" className="h-[18px] w-[18px]" />
                    </a>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
