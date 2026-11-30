import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { rows, supabase } from '../lib/supabase';
import { siteStageLabel } from '../lib/config';
import { timeAgo } from '../lib/format';
import type { SiteStage } from '../lib/types';
import { Chip } from '../components/Badges';
import Icon from '../components/Icon';
import { GrowBar, rise } from '../components/Motion';
import { Empty, ErrorBox, LinkButton, Loading, PageHeader, SearchInput, Tabs, Tile } from '../components/ui';
import SitesMap, { type SitePin } from '../components/SitesMap';

type Tab = 'active' | 'leads' | 'all';

interface SiteRow {
  id: string;
  name: string;
  district: string | null;
  board: string | null;
  status: 'prospect' | 'lead' | 'client';
  lat: number | null;
  lng: number | null;
  owner: { full_name: string } | null;
}

interface Latest {
  site_id: string;
  stage: SiteStage;
  progress: number;
  issue: string | null;
  created_at: string;
}

export default function Sites() {
  const [tab, setTab] = useState<Tab>('active');
  const [search, setSearch] = useState('');
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [latest, setLatest] = useState<Record<string, Latest>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all([
      supabase
        .from('schools')
        .select('id, name, district, board, status, lat, lng, owner:profiles!schools_owner_id_fkey(full_name)')
        .order('name')
        .limit(500),
      supabase
        .from('site_updates')
        .select('site_id, stage, progress, issue, created_at')
        .order('created_at', { ascending: false })
        .limit(1000),
    ]).then(([s, u]) => {
      if (!alive) return;
      if (s.error) setError(s.error.message);
      setSites(rows<SiteRow>(s.data));
      const map: Record<string, Latest> = {};
      for (const r of rows<Latest>(u.data)) if (!map[r.site_id]) map[r.site_id] = r;
      setLatest(map);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return sites
      .filter((s) => (tab === 'active' ? s.status === 'client' : tab === 'leads' ? s.status !== 'client' : true))
      .filter((s) => !term || s.name.toLowerCase().includes(term) || (s.district ?? '').toLowerCase().includes(term))
      .sort((a, b) => (latest[b.id]?.created_at ?? '').localeCompare(latest[a.id]?.created_at ?? '') || a.name.localeCompare(b.name));
  }, [sites, latest, tab, search]);

  const pins = useMemo<SitePin[]>(
    () =>
      shown
        .filter((s) => s.lat != null && s.lng != null)
        .map((s) => {
          const u = latest[s.id];
          return {
            id: s.id,
            name: s.name,
            lat: s.lat!,
            lng: s.lng!,
            detail: u ? `${siteStageLabel(u.stage)} · ${u.progress}%${u.issue ? ' · Issue' : ''}` : s.status === 'client' ? 'Project' : 'Enquiry',
            tone: u?.issue ? ('hot' as const) : s.status === 'client' ? ('brand' as const) : ('good' as const),
          };
        }),
    [shown, latest],
  );
  const unpinned = shown.filter((s) => s.lat == null || s.lng == null).length;

  const counts = {
    active: sites.filter((s) => s.status === 'client').length,
    leads: sites.filter((s) => s.status !== 'client').length,
  };

  return (
    <>
      <PageHeader
        title="Sites"
        actions={
          <div className="flex gap-2">
            <LinkButton to="/sites/new" size="sm" variant="secondary">
              <Icon name="pin" className="h-4 w-4" />
              Add site
            </LinkButton>
            <LinkButton to="/updates/new" size="sm">
              <Icon name="camera" className="h-4 w-4" />
              Update
            </LinkButton>
          </div>
        }
      />
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'active', label: 'Projects', count: counts.active },
          { value: 'leads', label: 'Enquiries', count: counts.leads },
          { value: 'all', label: 'All' },
        ]}
      />
      <div className="mt-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search sites or places" />
      </div>
      {!loading && pins.length > 0 && (
        <div className="card mt-3" style={{ padding: 8 }}>
          <SitesMap pins={pins} height={280} />
          <div className="legend">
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
            {unpinned > 0 && <span className="muted">{unpinned} not pinned yet</span>}
          </div>
        </div>
      )}
      <ErrorBox message={error} />

      {loading ? (
        <Loading />
      ) : shown.length === 0 ? (
        <div className="mt-4">
          <Empty title={tab === 'active' ? 'No active projects yet' : 'No sites here yet'} icon="school">
            {tab === 'active' ? 'A site becomes a project with its first progress update.' : 'Check in at a site to add it.'}
          </Empty>
        </div>
      ) : (
        <div className="list rise mt-4">
          {shown.map((s, i) => {
            const u = latest[s.id];
            return (
              <Link key={s.id} to={`/sites/${s.id}`} className="row" style={rise(Math.min(i, 12))}>
                <Tile icon="school" tone={u?.issue ? 'hot' : s.status === 'client' ? 'brand' : 'plain'} />
                <span className="row-body">
                  <span className="row-title block">{s.name}</span>
                  <span className="row-sub block">
                    {[s.district, s.owner?.full_name, u ? `updated ${timeAgo(u.created_at)}` : s.board].filter(Boolean).join(' · ')}
                  </span>
                  {u && (
                    <span className="mt-1.5 block">
                      <GrowBar percent={u.progress} />
                    </span>
                  )}
                </span>
                {u ? (
                  u.issue ? (
                    <Chip tone="hot" dot>
                      Issue
                    </Chip>
                  ) : (
                    <Chip tone="brand">
                      {siteStageLabel(u.stage)} · {u.progress}%
                    </Chip>
                  )
                ) : s.lat == null ? (
                  <Chip tone="warn">No pin</Chip>
                ) : (
                  <Chip>{s.status === 'client' ? 'Project' : 'Enquiry'}</Chip>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
