import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { CEO_SALUTATION } from '../lib/config';
import { dayLabel, dueLabel, formatMoney, formatTime, isOverdue, meetingTypeLabel, startOfMonth, timeAgo } from '../lib/format';
import type { DashboardSummary, Interest, MeetingType, Stage } from '../lib/types';
import Avatar from './Avatar';
import { Chip, InterestBadge, StageBadge } from './Badges';
import { rise } from './Motion';
import { Empty, Section } from './ui';

interface DeskMeeting {
  id: string;
  title: string;
  type: MeetingType;
  starts_at: string;
  school: { name: string } | null;
  owner: { full_name: string } | null;
}

interface DeskLead {
  id: string;
  contact_name: string;
  interest: Interest;
  stage: Stage;
  expected_value: number | null;
  next_step: string;
  next_step_at: string;
  school: { name: string } | null;
  owner: { full_name: string } | null;
}

interface WonLead {
  id: string;
  expected_value: number | null;
  won_at: string | null;
  school: { name: string } | null;
  owner: { full_name: string } | null;
}

const MEETING_SELECT =
  'meeting:meetings!inner(id, title, type, starts_at, status, school:schools(name), owner:profiles!meetings_owner_id_fkey(full_name))';

const LEAD_SELECT =
  'id, contact_name, interest, stage, expected_value, next_step, next_step_at, school:schools(name), owner:profiles!leads_owner_id_fkey(full_name)';

/** Money figures for the CEO hero, worked out from the dashboard summary. */
export function ceoFigures(summary: DashboardSummary | null) {
  const pipeline = summary?.pipeline ?? [];
  const open = pipeline.filter((p) => p.stage !== 'won' && p.stage !== 'lost');
  return {
    wonValue: Number(summary?.won_value_month ?? 0),
    wonCount: summary?.won_month ?? 0,
    openValue: open.reduce((sum, p) => sum + Number(p.value), 0),
    openCount: open.reduce((sum, p) => sum + p.count, 0),
    overdue: (summary?.staff ?? []).reduce((sum, s) => sum + s.overdue, 0),
  };
}

/** The CEO-only part of the dashboard: what needs his attention, the best leads and who is performing. */
export default function CeoDesk({ summary, refreshKey }: { summary: DashboardSummary; refreshKey: Date | null }) {
  const me = useMe();
  const [invites, setInvites] = useState<DeskMeeting[]>([]);
  const [today, setToday] = useState<DeskMeeting[]>([]);
  const [hot, setHot] = useState<DeskLead[]>([]);
  const [wins, setWins] = useState<WonLead[]>([]);
  const [issues, setIssues] = useState<{ id: string; site_id: string; issue: string; created_at: string; site: { name: string } | null; staff: { full_name: string } | null }[]>([]);

  useEffect(() => {
    let alive = true;
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    void Promise.all([
      supabase
        .from('meeting_attendees')
        .select(MEETING_SELECT)
        .eq('user_id', me.id)
        .eq('status', 'invited')
        .eq('meeting.status', 'scheduled')
        .gte('meeting.starts_at', now.toISOString()),
      supabase
        .from('meeting_attendees')
        .select(MEETING_SELECT)
        .eq('user_id', me.id)
        .eq('status', 'accepted')
        .eq('meeting.status', 'scheduled')
        .gte('meeting.starts_at', now.toISOString())
        .lte('meeting.starts_at', end.toISOString()),
      supabase
        .from('leads')
        .select(LEAD_SELECT)
        .eq('interest', 'hot')
        .not('stage', 'in', '(won,lost)')
        .order('expected_value', { ascending: false, nullsFirst: false })
        .limit(5),
      supabase
        .from('leads')
        .select('id, expected_value, won_at, school:schools(name), owner:profiles!leads_owner_id_fkey(full_name)')
        .eq('stage', 'won')
        .gte('won_at', startOfMonth().toISOString())
        .order('won_at', { ascending: false })
        .limit(5),
      supabase
        .from('site_updates')
        .select('id, site_id, issue, created_at, site:schools(name), staff:profiles!site_updates_staff_id_fkey(full_name)')
        .not('issue', 'is', null)
        .gte('created_at', new Date(Date.now() - 3 * 86400000).toISOString())
        .order('created_at', { ascending: false })
        .limit(5),
    ]).then(([inv, tod, hotLeads, won, iss]) => {
      if (!alive) return;
      const byTime = (a: DeskMeeting, b: DeskMeeting) => a.starts_at.localeCompare(b.starts_at);
      setInvites(rows<{ meeting: DeskMeeting }>(inv.data).map((r) => r.meeting).sort(byTime));
      setToday(rows<{ meeting: DeskMeeting }>(tod.data).map((r) => r.meeting).sort(byTime));
      setHot(rows<DeskLead>(hotLeads.data));
      setWins(rows<WonLead>(won.data));
      setIssues(rows<(typeof issues)[number]>(iss.data));
    });
    return () => {
      alive = false;
    };
  }, [me.id, refreshKey]);

  const performers = [...summary.staff]
    .filter((s) => s.role === 'staff' || s.role === 'head')
    .sort((a, b) => b.won_month - a.won_month || b.leads_month - a.leads_month)
    .slice(0, 5);
  const { overdue } = ceoFigures(summary);
  const quiet = summary.staff.filter((s) => s.role === 'staff' && s.visits_today === 0).length;
  const attention = issues.length + invites.length + (overdue > 0 ? 1 : 0) + (quiet > 0 ? 1 : 0);

  return (
    <div className="cols">
      <Section
        title={`Needs your attention, ${CEO_SALUTATION}`}
        action={attention > 0 ? <Chip tone="hot">{attention}</Chip> : <Chip tone="good" dot>All clear</Chip>}
      >
        <div className="list rise">
          {issues.map((u, i) => (
            <Link key={u.id} to={`/sites/${u.site_id}`} className="row" style={rise(i)}>
              <span className="row-body">
                <span className="row-title block">Issue at {u.site?.name ?? 'a site'}</span>
                <span className="row-sub block">
                  {u.issue} · {u.staff?.full_name ?? 'Staff'}, {timeAgo(u.created_at)}
                </span>
              </span>
              <Chip tone="hot" dot>
                Issue
              </Chip>
            </Link>
          ))}
          {invites.map((m, i) => (
            <Link key={m.id} to={`/meetings/${m.id}`} className="row" style={rise(i)}>
              <span className="row-body">
                <span className="row-title block">{m.title}</span>
                <span className="row-sub block">
                  {m.owner?.full_name ?? 'Someone'} invited you · {dayLabel(m.starts_at)}, {formatTime(m.starts_at)}
                  {m.school ? ` · ${m.school.name}` : ''}
                </span>
              </span>
              <Chip tone="warn" dot>
                Reply
              </Chip>
            </Link>
          ))}
          {overdue > 0 && (
            <Link to="/leads?tab=open" className="row">
              <span className="row-body">
                <span className="row-title block">
                  {overdue} overdue follow-up{overdue === 1 ? '' : 's'}
                </span>
                <span className="row-sub block">Leads whose next step date has passed</span>
              </span>
              <Chip tone="hot">Overdue</Chip>
            </Link>
          )}
          {quiet > 0 && (
            <Link to="/team" className="row">
              <span className="row-body">
                <span className="row-title block">
                  {quiet} staff with no visit yet today
                </span>
                <span className="row-sub block">See who has not checked in at a site</span>
              </span>
              <Chip tone="warn" dot>
                Team
              </Chip>
            </Link>
          )}
          {attention === 0 && (
            <p className="small muted px-4 py-4">Nothing is waiting on you right now, {CEO_SALUTATION}.</p>
          )}
        </div>
      </Section>

      <Section title="Your meetings today" action={<Link to="/meetings">All meetings</Link>}>
        {today.length === 0 ? (
          <Empty title="No more meetings today" icon="calendar" />
        ) : (
          <div className="list rise">
            {today.map((m, i) => (
              <Link key={m.id} to={`/meetings/${m.id}`} className="row" style={rise(i)}>
                <span className="small w-16 shrink-0 font-bold tabular-nums" style={{ color: 'var(--ink-2)' }}>
                  {formatTime(m.starts_at)}
                </span>
                <span className="row-body">
                  <span className="row-title block">{m.title}</span>
                  <span className="row-sub block">
                    {meetingTypeLabel(m.type)}
                    {m.school ? ` · ${m.school.name}` : ''}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </Section>

      <Section title="Biggest hot leads" action={<Link to="/leads?tab=open">All leads</Link>}>
        {hot.length === 0 ? (
          <Empty title="No hot leads open" icon="zap" />
        ) : (
          <div className="list rise">
            {hot.map((l, i) => (
              <Link key={l.id} to={`/leads/${l.id}`} className="row" style={rise(i)}>
                <span className="row-body">
                  <span className="row-title block">{l.school?.name ?? l.contact_name}</span>
                  <span className="row-sub block">
                    {l.owner?.full_name ?? '—'} · {l.next_step} ·{' '}
                    <span style={isOverdue(l.next_step_at) ? { color: 'var(--hot)', fontWeight: 700 } : undefined}>
                      {dueLabel(l.next_step_at)}
                    </span>
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {l.expected_value ? <b className="text-sm tabular-nums">{formatMoney(l.expected_value)}</b> : <InterestBadge value={l.interest} />}
                  <StageBadge value={l.stage} />
                </span>
              </Link>
            ))}
          </div>
        )}
      </Section>

      <Section title="Top performers this month" action={<Link to="/team">Team</Link>}>
        {performers.length === 0 ? (
          <Empty title="No team yet" icon="users" />
        ) : (
          <div className="list rise">
            {performers.map((p, i) => (
              <div key={p.id} className="row" style={rise(i)}>
                <span className="w-6 shrink-0 text-center font-bold tabular-nums" style={{ color: 'var(--ink-2)' }}>
                  {i + 1}
                </span>
                <Avatar name={p.name} />
                <span className="row-body">
                  <span className="row-title block">{p.name}</span>
                  <span className="row-sub block">
                    {p.leads_month} leads · {p.won_month} won this month
                  </span>
                </span>
                {i === 0 && p.won_month > 0 && (
                  <Chip tone="good" dot>
                    Top
                  </Chip>
                )}
              </div>
            ))}
          </div>
        )}
        {wins.length > 0 && (
          <div className="list mt-3">
            {wins.map((w) => (
              <Link key={w.id} to={`/leads/${w.id}`} className="row">
                <span className="row-body">
                  <span className="row-title block">Won · {w.school?.name ?? 'Site'}</span>
                  <span className="row-sub block">
                    {w.owner?.full_name ?? '—'}
                    {w.won_at ? ` · ${dayLabel(w.won_at)}` : ''}
                  </span>
                </span>
                {w.expected_value ? <Chip tone="good">{formatMoney(w.expected_value)}</Chip> : null}
              </Link>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}
