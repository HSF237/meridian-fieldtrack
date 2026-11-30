import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { dayLabel, formatTime, isManagerRole } from '../lib/format';
import type { InviteStatus, Meeting } from '../lib/types';
import Avatar from '../components/Avatar';
import { Chip, InviteBadge, MeetingStatusBadge } from '../components/Badges';
import Icon from '../components/Icon';
import { rise } from '../components/Motion';
import { Empty, ErrorBox, Loading, PageHeader, Tabs } from '../components/ui';

type Tab = 'upcoming' | 'requests' | 'past';

interface MeetingRow extends Meeting {
  school: { name: string } | null;
  owner: { full_name: string } | null;
  attendees: { user_id: string; status: InviteStatus; user: { full_name: string } | null }[];
}

const SELECT = [
  '*',
  'school:schools(name)',
  'owner:profiles!meetings_owner_id_fkey(full_name)',
  'attendees:meeting_attendees(user_id, status, user:profiles!meeting_attendees_user_id_fkey(full_name))',
].join(', ');

export default function Meetings() {
  const me = useMe();
  const manager = isManagerRole(me.role);
  const [tab, setTab] = useState<Tab>('upcoming');
  const [mineOnly, setMineOnly] = useState(false);
  const [list, setList] = useState<MeetingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const now = new Date();

    async function load(): Promise<MeetingRow[]> {
      if (tab === 'requests') {
        const { data, error: err } = await supabase
          .from('meeting_attendees')
          .select(`meeting:meetings!inner(${SELECT})`)
          .eq('user_id', me.id)
          .eq('status', 'invited')
          .eq('meeting.status', 'scheduled')
          .gte('meeting.starts_at', now.toISOString());
        if (err) throw err;
        return rows<{ meeting: MeetingRow }>(data)
          .map((r) => r.meeting)
          .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
      }
      if (tab === 'upcoming') {
        const { data, error: err } = await supabase
          .from('meetings')
          .select(SELECT)
          .eq('status', 'scheduled')
          .gte('starts_at', new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString())
          .order('starts_at', { ascending: true })
          .limit(100);
        if (err) throw err;
        return rows<MeetingRow>(data);
      }
      const { data, error: err } = await supabase
        .from('meetings')
        .select(SELECT)
        .lt('starts_at', now.toISOString())
        .order('starts_at', { ascending: false })
        .limit(50);
      if (err) throw err;
      return rows<MeetingRow>(data);
    }

    load()
      .then((result) => {
        if (!alive) return;
        setList(result);
        setError(null);
      })
      .catch((e: { message?: string }) => {
        if (alive) setError(e.message ?? 'Could not load meetings');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [tab, me.id]);

  const shown =
    manager && mineOnly ? list.filter((m) => m.owner_id === me.id || m.attendees.some((a) => a.user_id === me.id)) : list;

  const groups: { label: string; items: MeetingRow[] }[] = [];
  for (const m of shown) {
    const label = dayLabel(m.starts_at);
    const g = groups.find((x) => x.label === label);
    if (g) g.items.push(m);
    else groups.push({ label, items: [m] });
  }

  let n = 0;

  return (
    <>
      <PageHeader
        title="Meetings"
        actions={
          <Link to="/meetings/new" className="icon-btn filled" aria-label="Schedule a meeting">
            <Icon name="plus" />
          </Link>
        }
      />
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'upcoming', label: 'Upcoming' },
          { value: 'requests', label: 'Requests' },
          { value: 'past', label: 'Past' },
        ]}
      />
      {manager && tab !== 'requests' && (
        <label className="check-row mb-3">
          <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
          Only meetings I am in
        </label>
      )}

      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : shown.length === 0 ? (
        <Empty title={tab === 'requests' ? 'No meeting requests' : 'No meetings here'} icon="calendar">
          {tab === 'upcoming' ? 'Use the blue button below to schedule one.' : undefined}
        </Empty>
      ) : (
        <div className="rise">
          {groups.map((g, gi) => (
            <div key={g.label}>
              <div className="sec" style={{ ...rise(n++), marginTop: gi === 0 ? 4 : 22 }}>
                <h2>{g.label}</h2>
              </div>
              <div className="grid gap-2.5 lg:grid-cols-2 lg:gap-3.5">
                {g.items.map((m) => {
                  const d = new Date(m.starts_at);
                  const [time, ampm] = formatTime(m.starts_at).split(/\s+/);
                  const mine = m.attendees.find((a) => a.user_id === me.id);
                  const outcomeMissing = m.status === 'scheduled' && d.getTime() < Date.now();
                  const people = m.attendees.filter((a) => a.status !== 'declined').slice(0, 4);
                  return (
                    <Link
                      key={m.id}
                      to={`/meetings/${m.id}`}
                      className="card flex gap-3.5"
                      style={{ ...rise(n++), margin: 0 }}
                    >
                      <div className="w-14 shrink-0">
                        <div style={{ fontFamily: 'var(--display)', fontSize: 20, fontWeight: 700 }}>{time}</div>
                        <div className="small muted font-semibold">{ampm}</div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold leading-snug">{m.title}</p>
                        <p className="small muted mt-0.5 truncate">
                          {[m.location || m.school?.name, m.owner_id !== me.id && m.owner ? `By ${m.owner.full_name}` : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span className="stack">
                            {people.map((a) => (
                              <Avatar key={a.user_id} name={a.user?.full_name ?? '?'} />
                            ))}
                          </span>
                          {outcomeMissing ? (
                            <Chip tone="warn" dot>
                              Log outcome
                            </Chip>
                          ) : mine && m.owner_id !== me.id && mine.status !== 'accepted' ? (
                            <InviteBadge value={mine.status} />
                          ) : (
                            <MeetingStatusBadge value={m.status} />
                          )}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
