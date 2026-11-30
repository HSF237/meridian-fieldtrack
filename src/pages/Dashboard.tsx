import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { firstName, formatMoney, formatMoneyShort, formatTime, greeting, longDate, stageLabel } from '../lib/format';
import { formatDistance } from '../lib/geo';
import type { Activity, DashboardSummary, SiteUpdateWithRefs, Stage } from '../lib/types';
import { useWide } from '../lib/useWide';
import ActivityRow from '../components/ActivityRow';
import SiteUpdateCard, { SITE_UPDATE_SELECT } from '../components/SiteUpdateCard';
import Icon from '../components/Icon';
import { usePhotoUrls } from '../lib/photos';
import Avatar from '../components/Avatar';
import { Chip } from '../components/Badges';
import CheckinMap, { type MapPoint } from '../components/CheckinMap';
import CeoDesk, { ceoFigures } from '../components/CeoDesk';
import { GrowBar, rise } from '../components/Motion';
import { CEO_NAME, CEO_SALUTATION } from '../lib/config';
import NotificationBell from '../components/NotificationBell';
import { Empty, ErrorBox, Loading, Section, Stat } from '../components/ui';

const OPEN_STAGES: Stage[] = ['new', 'met', 'proposal', 'negotiation'];

/** "Live now" keeps this many; a phone shows the first 3, a desktop all of them. */
const LIVE_KEEP = 6;

interface LiveItem {
  item: Activity;
  fresh: boolean;
}

export default function Dashboard({ ceo = false }: { ceo?: boolean }) {
  const me = useMe();
  const liveShown = useWide() ? LIVE_KEEP : 3;
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [live, setLive] = useState<LiveItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [siteUpdates, setSiteUpdates] = useState<SiteUpdateWithRefs[]>([]);
  const [onDuty, setOnDuty] = useState(0);

  const load = useCallback(async () => {
    const [result, feed, updates, duty] = await Promise.all([
      supabase.rpc('dashboard_summary'),
      supabase.from('activity').select('*').order('created_at', { ascending: false }).limit(LIVE_KEEP),
      supabase.from('site_updates').select(SITE_UPDATE_SELECT).order('created_at', { ascending: false }).limit(4),
      supabase.from('staff_locations').select('staff_id', { count: 'exact', head: true }).eq('on_duty', true),
    ]);
    setSiteUpdates(rows<SiteUpdateWithRefs>(updates.data));
    setOnDuty(duty.count ?? 0);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    setError(null);
    setSummary(result.data as DashboardSummary);
    setUpdatedAt(new Date());
    setLive((prev) => (prev.length ? prev : rows<Activity>(feed.data).map((item) => ({ item, fresh: false }))));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // New team activity slides into "Live now" and refreshes the numbers (batched, so a burst refreshes once).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase
      .channel(`dashboard-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity' }, (payload) => {
        const item = payload.new as Activity;
        setLive((prev) => [{ item, fresh: true }, ...prev.filter((p) => p.item.id !== item.id)].slice(0, LIVE_KEEP));
        clearTimeout(timer);
        timer = setTimeout(() => void load(), 1500);
      })
      .subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const points = useMemo<MapPoint[]>(
    () =>
      (summary?.checkins ?? []).map((c) => ({
        id: c.id,
        lat: c.lat,
        lng: c.lng,
        verified: c.verified,
        label: `${c.staff} · ${c.school} · ${formatTime(c.at)}`,
      })),
    [summary],
  );

  const updatePhotos = usePhotoUrls(siteUpdates.flatMap((u) => u.photos.slice(0, 3)));
  const pipeline = summary?.pipeline ?? [];
  const openRows = OPEN_STAGES.map((stage) => pipeline.find((p) => p.stage === stage) ?? { stage, count: 0, value: 0 });
  const maxCount = Math.max(1, ...openRows.map((r) => r.count));
  const openValue = openRows.reduce((sum, r) => sum + Number(r.value), 0);

  return (
    <>
      <div className="hero">
        <div className="hero-top">
          <div>
            <p className="hero-date">{longDate()}</p>
            <h1>
              {greeting()}, {ceo ? CEO_NAME : firstName(me.full_name)}
            </h1>
            {ceo && <p className="hero-sub">Here is where Meridian stands today, {CEO_SALUTATION}.</p>}
            <span className="live-chip">
              <span className="pulse" />
              Live{updatedAt ? ` · updated ${formatTime(updatedAt.toISOString())}` : ''}
            </span>
          </div>
          <div className="flex items-center gap-0.5">
            <NotificationBell />
            <Link to="/me" aria-label="Me">
              <Avatar name={me.full_name} size="sm" />
            </Link>
          </div>
        </div>
        {ceo && (
          <div className="hero-stats">
            <div>
              <b className="money">{formatMoneyShort(ceoFigures(summary).wonValue)}</b>
              <span>Won this month</span>
            </div>
            <div>
              <b className="money">{formatMoneyShort(ceoFigures(summary).openValue)}</b>
              <span>Open pipeline</span>
            </div>
            <div>
              <b>{ceoFigures(summary).wonCount}</b>
              <span>Deals won</span>
            </div>
          </div>
        )}
      </div>

      {!summary ? (
        <div className="overlap card">{error ? <ErrorBox message={error} /> : <Loading />}</div>
      ) : (
        <>
          <div className="overlap kpis rise">
            <div style={rise(0)}>
              <Stat label="Visits today" value={summary.visits_today} icon="pin" tone="brand" />
            </div>
            <div style={rise(1)}>
              <Stat label="New leads" value={summary.leads_today} icon="plus" tone="cold" />
            </div>
            <div style={rise(2)}>
              <Stat
                label="Hot leads"
                value={summary.hot_today}
                icon="zap"
                tone="hot"
                emphasis={summary.hot_today > 0 ? 'hot' : undefined}
              />
            </div>
            <div style={rise(3)}>
              <Stat label="Meetings" value={summary.meetings_today} icon="calendar" tone="good" />
            </div>
          </div>

          {error && (
            <div className="mt-3">
              <ErrorBox message={error} />
            </div>
          )}

          {ceo && <CeoDesk summary={summary} refreshKey={updatedAt} />}

          <div className="cols">
            <Section title="Latest from sites" action={<Link to="/sites">All sites</Link>}>
              {siteUpdates.length === 0 ? (
                <Empty title="No site updates yet" icon="camera">
                  Staff post them from a site with stage, % done and photos.
                </Empty>
              ) : (
                <div className="grid gap-3">
                  {siteUpdates.map((u) => (
                    <SiteUpdateCard key={u.id} u={{ ...u, photos: u.photos.slice(0, 3) }} urls={updatePhotos} showSite />
                  ))}
                </div>
              )}
            </Section>

            <Section title="Staff on duty" action={<Link to="/live">Live map</Link>}>
              <Link to="/live" className="card flex items-center gap-3">
                <span className={`duty-dot ${onDuty ? 'on' : ''}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <b className="block">{onDuty} on duty now</b>
                  <span className="small muted">See where everyone is and today&apos;s routes</span>
                </span>
                <Icon name="map" className="h-5 w-5" />
              </Link>
            </Section>
          </div>

          {/* On a desktop: map and pipeline on the left, live activity and the team on the right. */}
          <div className="cols">
            <Section title="Today's check-ins" action={<Link to="/live">Live map</Link>}>
              {points.length === 0 ? (
                <Empty title="No check-ins yet today" icon="pin" />
              ) : (
                <div className="card">
                  <CheckinMap points={points} />
                  <div className="legend">
                    <span>
                      <i style={{ background: 'var(--brand)' }} />
                      At the site
                    </span>
                    <span>
                      <i style={{ background: 'var(--warn)' }} />
                      Far from the site
                    </span>
                  </div>
                  <div className="mt-2">
                    {summary.checkins.slice(0, 8).map((c) => (
                      <Link key={c.id} to={`/sites/${c.school_id}`} className="row" style={{ padding: '10px 0' }}>
                        <span className="small w-16 shrink-0 font-bold tabular-nums" style={{ color: 'var(--ink-2)' }}>
                          {formatTime(c.at)}
                        </span>
                        <span className="row-body text-sm">
                          <span className="font-bold">{c.staff}</span> · {c.school}
                        </span>
                        {c.verified === false && <Chip tone="warn">{formatDistance(c.distance_m)} off</Chip>}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </Section>

            <Section title="Live now" action={<Link to="/feed">See all</Link>}>
              <div className="list">
                {live.length === 0 ? (
                  <p className="small muted px-4 py-4">Check-ins, leads and meetings appear here as they happen.</p>
                ) : (
                  live.slice(0, liveShown).map(({ item, fresh }) => <ActivityRow key={item.id} activity={item} fresh={fresh} />)
                )}
              </div>
            </Section>

            <Section title="Open pipeline" action={<span className="small font-bold">{formatMoney(openValue)}</span>}>
              <div className="card">
                <div className="bars">
                  {openRows.map((r) => (
                    <Link key={r.stage} to="/leads?tab=open" className="block">
                      <div className="bar-label">
                        {stageLabel(r.stage)}
                        <span>
                          {r.count} · {formatMoney(Number(r.value))}
                        </span>
                      </div>
                      <GrowBar percent={(r.count / maxCount) * 100} />
                    </Link>
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3.5" style={{ borderColor: 'var(--line)' }}>
                  <span className="small muted font-semibold">Won this month</span>
                  <Chip tone="good" dot>
                    {summary.won_month} {summary.won_month === 1 ? 'deal' : 'deals'}
                    {summary.won_value_month > 0 ? ` · ${formatMoney(summary.won_value_month)}` : ''}
                  </Chip>
                </div>
              </div>
            </Section>

            <Section title="Team today">
              {summary.staff.length === 0 ? (
                <Empty title="No staff yet" icon="users">
                  Add people on the Team page (Me → Team).
                </Empty>
              ) : (
                <div className="list rise">
                  {summary.staff.map((p, i) => (
                    <div className="row" style={rise(i)} key={p.id}>
                      <Avatar name={p.name} />
                      <span className="row-body">
                        <span className="row-title block">{p.name}</span>
                        <span className="row-sub block">
                          {p.visits_today} visits · {p.leads_today} new leads · {p.won_month} won this month
                        </span>
                      </span>
                      {p.visits_today === 0 ? (
                        <Chip tone="warn" dot>
                          No visit yet
                        </Chip>
                      ) : p.overdue > 0 ? (
                        <Chip tone="hot">{p.overdue} overdue</Chip>
                      ) : (
                        <Chip tone="good" dot>
                          On track
                        </Chip>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Section>
          </div>
        </>
      )}
    </>
  );
}
