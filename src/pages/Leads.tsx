import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { teamOf, useProfiles } from '../lib/useProfiles';
import { INTEREST_LABEL, dayLabel, formatMoney, formatTime, isManagerRole, isOverdue, isToday } from '../lib/format';
import type { Interest, LeadWithRefs } from '../lib/types';
import { Chip, InterestBadge, StageBadge } from '../components/Badges';
import Icon from '../components/Icon';
import { rise } from '../components/Motion';
import { Empty, ErrorBox, Loading, Notice, PageHeader, SearchInput, Tabs, Tile } from '../components/ui';

type Tab = 'open' | 'overdue' | 'won' | 'lost' | 'all';

const TABS: { value: Tab; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
  { value: 'all', label: 'All' },
];

const INTERESTS: Interest[] = ['hot', 'warm', 'cold'];

function shortDue(iso: string): string {
  if (isOverdue(iso)) return 'Overdue';
  return isToday(iso) ? formatTime(iso) : dayLabel(iso);
}

export default function Leads() {
  const me = useMe();
  const manager = isManagerRole(me.role);
  const team = teamOf(me, useProfiles());
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const tab: Tab = TABS.some((t) => t.value === tabParam) ? (tabParam as Tab) : 'open';
  const schoolFilter = params.get('school');

  const [interest, setInterest] = useState<Interest | ''>('');
  const [owner, setOwner] = useState('');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [leads, setLeads] = useState<LeadWithRefs[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    let q = supabase
      .from('leads')
      .select('*, school:schools!inner(id, name, district), owner:profiles!leads_owner_id_fkey(id, full_name)');
    if (tab === 'open') q = q.not('stage', 'in', '(won,lost)');
    if (tab === 'overdue') q = q.not('stage', 'in', '(won,lost)').lt('next_step_at', new Date().toISOString());
    if (tab === 'won') q = q.eq('stage', 'won');
    if (tab === 'lost') q = q.eq('stage', 'lost');
    if (interest) q = q.eq('interest', interest);
    if (owner) q = q.eq('owner_id', owner);
    if (schoolFilter) q = q.eq('school_id', schoolFilter);
    if (term) q = q.ilike('school.name', `%${term}%`);
    const sorted =
      tab === 'open' || tab === 'overdue'
        ? q.order('next_step_at', { ascending: true })
        : q.order('updated_at', { ascending: false });

    void sorted.limit(200).then(({ data, error: err }) => {
      if (!alive) return;
      if (err) setError(err.message);
      else {
        setError(null);
        setLeads(rows<LeadWithRefs>(data));
      }
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [tab, interest, owner, schoolFilter, term]);

  function setTab(value: Tab) {
    setParams((p) => {
      const next = new URLSearchParams(p);
      next.set('tab', value);
      return next;
    });
  }

  return (
    <>
      <PageHeader
        title="Leads"
        actions={
          <Link to="/leads/new" className="icon-btn filled" aria-label="New lead">
            <Icon name="plus" />
          </Link>
        }
      />

      <div className="tools">
        <div className="mb-3 lg:mb-0">
          <SearchInput value={search} onChange={setSearch} placeholder="Search schools" />
        </div>
        <Tabs value={tab} onChange={setTab} options={TABS} />
      </div>

      <div className="chips mb-3.5">
        {INTERESTS.map((i) => (
          <button
            key={i}
            type="button"
            className="pick"
            aria-pressed={interest === i}
            onClick={() => setInterest(interest === i ? '' : i)}
          >
            <span className="dot" style={{ color: `var(--${i})` }} />
            {INTEREST_LABEL[i]}
          </button>
        ))}
        {manager && team.length > 1 && (
          <select className="pick" value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Filter by person">
            <option value="">Everyone</option>
            {team.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </select>
        )}
      </div>

      {schoolFilter && (
        <div className="mb-3">
          <Notice>
            Showing one school.{' '}
            <button
              type="button"
              className="font-bold underline"
              onClick={() =>
                setParams((p) => {
                  const next = new URLSearchParams(p);
                  next.delete('school');
                  return next;
                })
              }
            >
              Show all
            </button>
          </Notice>
        </div>
      )}

      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : leads.length === 0 ? (
        <Empty title={tab === 'overdue' ? 'Nothing is overdue' : 'No leads here'}>
          {tab === 'overdue' ? 'Every follow-up is on time.' : 'Mark a lead after a school visit.'}
        </Empty>
      ) : (
        <div className="list rise">
          {leads.map((l, i) => {
            const open = l.stage !== 'won' && l.stage !== 'lost';
            return (
              <Link key={l.id} to={`/leads/${l.id}`} className="row" style={rise(i)}>
                <Tile icon="school" tone={l.interest} />
                <span className="row-body">
                  <span className="row-title block">{l.school?.name}</span>
                  <span className="row-sub block">
                    {[open ? l.next_step : l.school?.district, manager && l.owner ? l.owner.full_name : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                {/* Desktop columns: who to talk to, and where the deal stands. */}
                <span className="hidden w-48 shrink-0 lg:block">
                  <span className="row-title block text-sm">{l.contact_name}</span>
                  <span className="row-sub block">{l.contact_role ?? ''}</span>
                </span>
                <span className="hidden w-60 shrink-0 gap-1.5 lg:flex">
                  <InterestBadge value={l.interest} />
                  <StageBadge value={l.stage} />
                </span>
                <span className="grid shrink-0 justify-items-end gap-1.5 lg:w-28">
                  {open ? (
                    <Chip tone={isOverdue(l.next_step_at) ? 'hot' : 'plain'}>{shortDue(l.next_step_at)}</Chip>
                  ) : (
                    <span className="lg:hidden">
                      <StageBadge value={l.stage} />
                    </span>
                  )}
                  {l.expected_value != null && <span className="small muted font-bold">{formatMoney(l.expected_value)}</span>}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
