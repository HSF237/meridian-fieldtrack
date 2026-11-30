import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { one, rows, supabase } from '../lib/supabase';
import { siteStageLabel } from '../lib/config';
import { formatDate } from '../lib/format';
import { mapsLink, mapsSearch } from '../lib/geo';
import { usePhotoUrls } from '../lib/photos';
import type { Site, SiteUpdateWithRefs } from '../lib/types';
import { Chip } from '../components/Badges';
import Icon from '../components/Icon';
import { GrowBar, rise } from '../components/Motion';
import SiteUpdateCard, { SITE_UPDATE_SELECT } from '../components/SiteUpdateCard';
import SitesMap from '../components/SitesMap';
import { Empty, ErrorBox, LinkButton, Loading, Notice, PageHeader, Section, Tile } from '../components/ui';

interface SiteWithOwner extends Site {
  owner: { full_name: string } | null;
}

export default function SiteDetail() {
  const { id } = useParams();
  const [site, setSite] = useState<SiteWithOwner | null>(null);
  const [updates, setUpdates] = useState<SiteUpdateWithRefs[]>([]);
  const [leadCount, setLeadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    void Promise.all([
      supabase.from('schools').select('*, owner:profiles!schools_owner_id_fkey(full_name)').eq('id', id).maybeSingle(),
      supabase.from('site_updates').select(SITE_UPDATE_SELECT).eq('site_id', id).order('created_at', { ascending: false }).limit(50),
      supabase.from('leads').select('id', { count: 'exact', head: true }).eq('school_id', id),
    ]).then(([s, u, l]) => {
      if (!alive) return;
      if (s.error) setError(s.error.message);
      setSite(one<SiteWithOwner>(s.data));
      setUpdates(rows<SiteUpdateWithRefs>(u.data));
      setLeadCount(l.count ?? 0);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [id]);

  const paths = useMemo(() => updates.flatMap((u) => u.photos), [updates]);
  const urls = usePhotoUrls(paths);

  if (loading) return <Loading />;
  if (!site) {
    return (
      <>
        <PageHeader title="Site" back="/sites" />
        <ErrorBox message={error ?? 'This site does not exist or you cannot see it.'} />
      </>
    );
  }

  const last = updates[0];
  const issues = updates.filter((u) => u.issue).length;
  const directions = site.lat != null && site.lng != null ? mapsLink(site.lat, site.lng) : mapsSearch(site.name);

  return (
    <>
      <PageHeader
        title="Site"
        back="/sites"
        actions={
          <LinkButton to={`/sites/${site.id}/edit`} variant="ghost" size="sm">
            <Icon name="edit" className="h-4 w-4" />
            Edit
          </LinkButton>
        }
      />
      <div className="card rise">
        <div className="flex items-start gap-3" style={rise(0)}>
          <Tile icon="school" tone={last?.issue ? 'hot' : 'brand'} className="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-tight">{site.name}</h2>
            <p className="small muted mt-0.5">
              {[site.district, site.board, site.students ? `${site.students.toLocaleString('en-IN')} sq ft` : null]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p className="small muted mt-0.5">
              {site.owner ? `With ${site.owner.full_name}` : 'No owner yet'} · added {formatDate(site.created_at)}
            </p>
          </div>
          <Chip tone={site.status === 'client' ? 'good' : 'plain'} dot>
            {site.status === 'client' ? 'Project' : 'Enquiry'}
          </Chip>
        </div>

        {last ? (
          <div className="mt-4" style={rise(1)}>
            <div className="bar-label">
              {siteStageLabel(last.stage)}
              <span>{last.progress}% done</span>
            </div>
            <GrowBar percent={last.progress} />
            <p className="small muted mt-2">
              {updates.length} update{updates.length === 1 ? '' : 's'}
              {issues ? ` · ${issues} with issues` : ''}
            </p>
          </div>
        ) : (
          <p className="small muted mt-4">No progress updates yet.</p>
        )}

        <div className="round-actions mt-4" style={rise(2)}>
          {site.phone && (
            <a className="round green" href={`tel:${site.phone}`}>
              <span>
                <Icon name="phone" />
              </span>
              Call
            </a>
          )}
          <a className="round blue" href={directions} target="_blank" rel="noreferrer">
            <span>
              <Icon name="nav" />
            </span>
            Directions
          </a>
          <Link className="round" to={`/leads?school=${site.id}&tab=all`}>
            <span>
              <Icon name="list" />
            </span>
            Leads ({leadCount})
          </Link>
        </div>
      </div>

      <div className="card mt-3" style={{ padding: 8 }}>
        {site.lat != null && site.lng != null ? (
          <>
            <SitesMap pins={[{ id: site.id, name: site.name, lat: site.lat, lng: site.lng, detail: site.district ?? undefined }]} height={220} />
            <div className="flex items-center justify-between gap-2 px-2 pb-1 pt-2.5">
              <span className="small muted">
                Pinned at {site.lat.toFixed(5)}, {site.lng.toFixed(5)}
              </span>
              <Link to={`/sites/${site.id}/edit`} className="small font-bold" style={{ color: 'var(--brand)' }}>
                Move pin
              </Link>
            </div>
          </>
        ) : (
          <div className="space-y-2.5 p-2">
            <Notice tone="warning">This site has no location yet. Pin it so check-ins can be verified and it shows on the map.</Notice>
            <LinkButton to={`/sites/${site.id}/edit`} full>
              <Icon name="pin" />
              Pin location
            </LinkButton>
          </div>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <LinkButton to={`/updates/new?site=${site.id}`} full>
          <Icon name="camera" />
          Post update
        </LinkButton>
        <LinkButton to={`/leads/new?school=${site.id}`} variant="secondary" full>
          <Icon name="plus" />
          Mark a lead
        </LinkButton>
      </div>

      <Section title="Progress timeline">
        {updates.length === 0 ? (
          <Empty title="No updates yet" icon="camera">
            Post the first update with photos from the site.
          </Empty>
        ) : (
          <div className="rise grid gap-3">
            {updates.map((u, i) => (
              <SiteUpdateCard key={u.id} u={u} urls={urls} style={rise(Math.min(i, 8))} />
            ))}
          </div>
        )}
      </Section>
    </>
  );
}
