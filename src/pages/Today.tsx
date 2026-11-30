import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import {
  endOfToday,
  firstName,
  formatDateTime,
  formatTime,
  greeting,
  isOverdue,
  longDate,
  startOfMonth,
  startOfToday,
  untilLabel,
} from '../lib/format';
import { mapsSearch } from '../lib/geo';
import type { Interest, InviteStatus } from '../lib/types';
import Avatar from '../components/Avatar';
import { Chip } from '../components/Badges';
import Icon from '../components/Icon';
import { CountUp, rise } from '../components/Motion';
import NotificationBell, { useNotifications } from '../components/NotificationBell';
import { Button, Empty, ErrorBox, LinkButton, Loading, Section, Tile } from '../components/ui';
import DutyCard from '../components/DutyCard';

interface MeetingRow {
  status: InviteStatus;
  meeting: {
    id: string;
    title: string;
    starts_at: string;
    duration_min: number;
    location: string | null;
    school: { name: string } | null;
    owner: { full_name: string } | null;
    lead: { contact_name: string; contact_phone: string | null } | null;
  };
}

interface FollowUp {
  id: string;
  next_step: string;
  next_step_at: string;
  interest: Interest;
  contact_phone: string | null;
  school: { name: string } | null;
}

const MEETING_SELECT =
  'status, meeting:meetings!inner(id, title, starts_at, duration_min, location, status, school:schools(name), owner:profiles!meetings_owner_id_fkey(full_name), lead:leads(contact_name, contact_phone))';

function NextUp({ row }: { row: MeetingRow }) {
  const m = row.meeting;
  const place = m.location || m.school?.name || '';
  const phone = m.lead?.contact_phone ?? null;
  return (
    <div className="card" style={rise(0)}>
      <div className="flex items-center justify-between gap-2">
        <Chip tone="brand" dot>
          Next up · {untilLabel(m.starts_at)}
        </Chip>
        <span className="small muted font-bold">{formatTime(m.starts_at)}</span>
      </div>
      <h3 className="mt-3">{m.title}</h3>
      <p className="small muted mt-1">
        {[place, m.lead ? `with ${m.lead.contact_name}` : null].filter(Boolean).join(' · ')}
      </p>
      <div className="qa-row">
        <a className={`qa ${place ? '' : 'off'}`} href={place ? mapsSearch(place) : undefined} target="_blank" rel="noreferrer">
          <Icon name="nav" />
          Directions
        </a>
        <a className={`qa green ${phone ? '' : 'off'}`} href={phone ? `tel:${phone}` : undefined}>
          <Icon name="phone" />
          Call
        </a>
        <Link className="qa" to={`/meetings/${m.id}`}>
          <Icon name="chevron-right" />
          Details
        </Link>
      </div>
    </div>
  );
}

export default function Today() {
  const me = useMe();
  const { toast } = useNotifications();
  const [meetings, setMeetings] = useState<MeetingRow[]>([]);
  const [requests, setRequests] = useState<MeetingRow[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [stats, setStats] = useState({ visits: 0, leads: 0, won: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [responding, setResponding] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const load = useCallback(async () => {
    setError(null);
    const d0 = startOfToday().toISOString();
    const d1 = endOfToday().toISOString();
    const m0 = startOfMonth().toISOString();
    const [today, invites, due, visits, leads, won] = await Promise.all([
      supabase
        .from('meeting_attendees')
        .select(MEETING_SELECT)
        .eq('user_id', me.id)
        .eq('status', 'accepted')
        .eq('meeting.status', 'scheduled')
        .gte('meeting.starts_at', d0)
        .lt('meeting.starts_at', d1),
      supabase
        .from('meeting_attendees')
        .select(MEETING_SELECT)
        .eq('user_id', me.id)
        .eq('status', 'invited')
        .eq('meeting.status', 'scheduled')
        .gte('meeting.starts_at', new Date().toISOString()),
      supabase
        .from('leads')
        .select('id, next_step, next_step_at, interest, contact_phone, school:schools(name)')
        .eq('owner_id', me.id)
        .not('stage', 'in', '(won,lost)')
        .lt('next_step_at', d1)
        .order('next_step_at'),
      supabase.from('visits').select('id', { count: 'exact', head: true }).eq('staff_id', me.id).gte('created_at', m0),
      supabase.from('leads').select('id', { count: 'exact', head: true }).eq('owner_id', me.id).gte('created_at', m0),
      supabase
        .from('leads')
        .select('id', { count: 'exact', head: true })
        .eq('owner_id', me.id)
        .eq('stage', 'won')
        .gte('won_at', m0),
    ]);
    const failed = [today, invites, due, visits, leads, won].find((r) => r.error);
    if (failed?.error) {
      setError(failed.error.message);
      setLoading(false);
      return;
    }
    const byTime = (a: MeetingRow, b: MeetingRow) => a.meeting.starts_at.localeCompare(b.meeting.starts_at);
    setMeetings(rows<MeetingRow>(today.data).sort(byTime));
    setRequests(rows<MeetingRow>(invites.data).sort(byTime));
    setFollowUps(rows<FollowUp>(due.data));
    setStats({ visits: visits.count ?? 0, leads: leads.count ?? 0, won: won.count ?? 0 });
    setLoading(false);
  }, [me.id]);

  useEffect(() => {
    void load();
  }, [load]);

  // Keep "in 35 min" labels fresh.
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60000);
    return () => clearInterval(t);
  }, []);

  async function respond(meetingId: string, status: 'accepted' | 'declined') {
    setResponding(meetingId);
    const { error: err } = await supabase
      .from('meeting_attendees')
      .update({ status, responded_at: new Date().toISOString() })
      .eq('meeting_id', meetingId)
      .eq('user_id', me.id);
    setResponding(null);
    if (err) {
      setError(err.message);
      return;
    }
    toast(status === 'accepted' ? 'Accepted · the organiser was told' : 'Declined · the organiser was told');
    void load();
  }

  if (loading) return <Loading />;

  const next = meetings.find((r) => new Date(r.meeting.starts_at).getTime() + r.meeting.duration_min * 60000 > Date.now());

  return (
    <>
      <div className="hero">
        <div className="hero-top">
          <div>
            <p className="hero-date">{longDate()}</p>
            <h1>
              {greeting()}, {firstName(me.full_name)}
            </h1>
          </div>
          <div className="flex items-center gap-0.5">
            <NotificationBell />
            <Link to="/me" aria-label="Me">
              <Avatar name={me.full_name} size="sm" />
            </Link>
          </div>
        </div>
        <div className="hero-stats" aria-label="This month">
          <div>
            <b>
              <CountUp value={stats.visits} />
            </b>
            <span>visits this month</span>
          </div>
          <div>
            <b>
              <CountUp value={stats.leads} />
            </b>
            <span>new leads</span>
          </div>
          <div>
            <b>
              <CountUp value={stats.won} />
            </b>
            <span>won</span>
          </div>
        </div>
      </div>

      <div className="overlap next-grid rise">
        <DutyCard style={rise(0)} />
        <Link to="/nearby" className="card flex items-center gap-3" style={rise(0)}>
          <Tile icon="map" tone="brand" />
          <span className="min-w-0 flex-1">
            <b className="block">Sites near me</b>
            <span className="small muted">Map of the closest sites, with directions</span>
          </span>
          <Icon name="chevron-right" className="h-5 w-5 opacity-60" />
        </Link>
        {next ? (
          <NextUp row={next} />
        ) : (
          <div className="card" style={rise(0)}>
            <h3>Nothing else on your calendar today</h3>
            <p className="small muted mt-1">A good time to visit a site nearby.</p>
            <LinkButton to="/check-in" full className="mt-4">
              <Icon name="pin" />
              Check in at a site
            </LinkButton>
          </div>
        )}
        {requests.map((r, i) => (
          <div className="card" style={rise(i + 1)} key={r.meeting.id}>
            <div className="flex items-start gap-3">
              <Avatar name={r.meeting.owner?.full_name ?? 'Someone'} />
              <div className="min-w-0 flex-1">
                <p className="small muted font-semibold">{r.meeting.owner?.full_name ?? 'Someone'} invited you</p>
                <h3 className="mt-0.5">{r.meeting.title}</h3>
                <p className="small muted mt-1">
                  {formatDateTime(r.meeting.starts_at)}
                  {r.meeting.location ? ` · ${r.meeting.location}` : ''}
                </p>
              </div>
            </div>
            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <Button size="sm" busy={responding === r.meeting.id} onClick={() => void respond(r.meeting.id, 'accepted')}>
                Accept
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={responding === r.meeting.id}
                onClick={() => void respond(r.meeting.id, 'declined')}
              >
                Decline
              </Button>
            </div>
          </div>
        ))}
      </div>

      {error && (
        <div className="mt-4">
          <ErrorBox message={error} />
        </div>
      )}

      <div className="cols">
        <Section title="Follow-ups due" action={<Link to="/leads?tab=overdue">See all</Link>}>
          {followUps.length === 0 ? (
            <Empty title="Nothing due today" icon="check">
              You are up to date.
            </Empty>
          ) : (
            <div className="list rise">
              {followUps.map((f, i) => {
                const overdue = isOverdue(f.next_step_at);
                return (
                  <div className="row" style={rise(i)} key={f.id}>
                    <Link to={`/leads/${f.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <Tile icon="school" tone={f.interest} />
                      <span className="row-body">
                        <span className="row-title block">{f.school?.name}</span>
                        <span className="row-sub block">{f.next_step}</span>
                      </span>
                    </Link>
                    <Chip tone={overdue ? 'hot' : 'plain'}>{overdue ? 'Overdue' : formatTime(f.next_step_at)}</Chip>
                    {f.contact_phone && (
                      <a
                        href={`tel:${f.contact_phone}`}
                        className="icon-btn"
                        style={{ background: 'var(--good-soft)', color: 'var(--good)' }}
                        aria-label={`Call about ${f.school?.name ?? 'this lead'}`}
                      >
                        <Icon name="phone" className="h-[18px] w-[18px]" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Section>

        <Section title="Today's schedule" action={<Link to="/meetings">All meetings</Link>}>
          {meetings.length === 0 ? (
            <Empty title="No meetings today" icon="calendar" />
          ) : (
            <div className="rise">
              {meetings.map(({ meeting }, i) => (
                <Link key={meeting.id} to={`/meetings/${meeting.id}`} className="tl-item" style={rise(i)}>
                  <span className="tl-time">{formatTime(meeting.starts_at)}</span>
                  <span className="tl-rail">
                    <i />
                  </span>
                  <span className="tl-card">
                    <b>{meeting.title}</b>
                    <span className="small muted">{meeting.location || meeting.school?.name || ''}</span>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Section>
      </div>
    </>
  );
}
