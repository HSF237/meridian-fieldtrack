import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { one, rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { teamOf, useProfiles } from '../lib/useProfiles';
import { CONTACT_ROLES, LOST_REASONS, PROGRAMS } from '../lib/config';
import {
  MEETING_STATUS_LABEL,
  STAGES,
  dueLabel,
  formatDateTime,
  formatMoney,
  formatMonth,
  fromInputValue,
  isManagerRole,
  isOverdue,
  timeAgo,
  toInputValue,
  whatsappLink,
} from '../lib/format';
import { formatDistance, mapsSearch } from '../lib/geo';
import type { Interest, LeadWithRefs, MeetingStatus, Stage } from '../lib/types';
import Avatar from '../components/Avatar';
import { Chip, ChipPicker, InterestBadge, InterestPicker, StageBadge } from '../components/Badges';
import Icon, { type IconName } from '../components/Icon';
import { rise } from '../components/Motion';
import { useNotifications } from '../components/NotificationBell';
import { Button, ErrorBox, Field, LinkButton, Loading, PageHeader, Section, Tile, inputClass, type Tone } from '../components/ui';

interface VisitRow {
  id: string;
  created_at: string;
  distance_m: number | null;
  verified: boolean | null;
  photo_path: string | null;
  note: string | null;
  staff: { full_name: string } | null;
}

interface MeetingRow {
  id: string;
  title: string;
  starts_at: string;
  status: MeetingStatus;
  outcome: string | null;
}

interface ActivityRow {
  id: number;
  kind: string;
  summary: string;
  created_at: string;
}

interface TimelineItem {
  key: string;
  at: string;
  icon: IconName;
  tone: Tone;
  title: string;
  detail?: string;
  photo?: string;
  to?: string;
}

type Panel = 'none' | 'next' | 'stage' | 'edit' | 'owner';
type Save = (patch: Record<string, unknown>, message?: string) => Promise<boolean>;

const TRACK: [Stage, string][] = [
  ['new', 'New'],
  ['met', 'Met'],
  ['proposal', 'Proposal'],
  ['negotiation', 'Talks'],
  ['won', 'Won'],
];

const ACTIVITY_LOOK: Record<string, { icon: IconName; tone: Tone }> = {
  lead_created: { icon: 'plus', tone: 'brand' },
  stage_changed: { icon: 'chart', tone: 'brand' },
  deal_won: { icon: 'check', tone: 'good' },
  interest_changed: { icon: 'zap', tone: 'hot' },
  reassigned: { icon: 'users', tone: 'plain' },
};

function Stepper({ stage }: { stage: Stage }) {
  const now = TRACK.findIndex(([v]) => v === stage);
  return (
    <div className="stepper" aria-label={`Stage: ${stage}`}>
      {TRACK.map(([v, label], i) => (
        <div key={v} className={`step ${i < now ? 'done' : i === now ? 'now' : ''}`} style={rise(i)}>
          <i>{i < now && <Icon name="check" className="h-3 w-3" />}</i>
          {label}
        </div>
      ))}
    </div>
  );
}

export default function LeadDetail() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const { toast } = useNotifications();
  const manager = isManagerRole(me.role);
  const team = teamOf(me, useProfiles());

  const [lead, setLead] = useState<LeadWithRefs | null>(null);
  const [visits, setVisits] = useState<VisitRow[]>([]);
  const [meetings, setMeetings] = useState<MeetingRow[]>([]);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>('none');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const { data, error: err } = await supabase
      .from('leads')
      .select('*, school:schools(id, name, district), owner:profiles!leads_owner_id_fkey(id, full_name)')
      .eq('id', id)
      .maybeSingle();
    if (err) {
      setError(err.message);
      setLoading(false);
      return;
    }
    const l = one<LeadWithRefs>(data);
    setLead(l);
    if (!l) {
      setLoading(false);
      return;
    }

    const [v, m, a] = await Promise.all([
      supabase
        .from('visits')
        .select('id, created_at, distance_m, verified, photo_path, note, staff:profiles!visits_staff_id_fkey(full_name)')
        .eq('school_id', l.school_id)
        .order('created_at', { ascending: false })
        .limit(30),
      supabase.from('meetings').select('id, title, starts_at, status, outcome').eq('lead_id', l.id).order('starts_at', { ascending: false }),
      supabase
        .from('activity')
        .select('id, kind, summary, created_at')
        .eq('lead_id', l.id)
        .in('kind', ['lead_created', 'stage_changed', 'deal_won', 'interest_changed', 'reassigned'])
        .order('created_at', { ascending: false }),
    ]);
    const vs = rows<VisitRow>(v.data);
    setVisits(vs);
    setMeetings(rows<MeetingRow>(m.data));
    setActivity(rows<ActivityRow>(a.data));

    const paths = vs.map((x) => x.photo_path).filter((p): p is string => Boolean(p));
    if (paths.length) {
      const { data: signed } = await supabase.storage.from('visit-photos').createSignedUrls(paths, 3600);
      const map: Record<string, string> = {};
      for (const s of signed ?? []) if (s.path && s.signedUrl) map[s.path] = s.signedUrl;
      setPhotos(map);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const save: Save = async (patch, message) => {
    if (!lead) return false;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.from('leads').update(patch).eq('id', lead.id);
    setBusy(false);
    if (err) {
      setError(err.message);
      return false;
    }
    setPanel('none');
    if (message) toast(message);
    await load();
    return true;
  };

  if (loading) return <Loading />;
  if (!lead) {
    return (
      <>
        <PageHeader title="Lead" back="/leads" />
        <ErrorBox message={error ?? 'This lead does not exist, or it belongs to someone outside your team.'} />
      </>
    );
  }

  const open = lead.stage !== 'won' && lead.stage !== 'lost';
  const canReassign = manager && team.length > 1;
  const phone = lead.contact_phone;
  const email = lead.contact_email;
  const overdue = open && isOverdue(lead.next_step_at);
  const toggle = (p: Panel) => setPanel(panel === p ? 'none' : p);

  const timeline: TimelineItem[] = [
    ...visits.map(
      (v): TimelineItem => ({
        key: `v${v.id}`,
        at: v.created_at,
        icon: 'pin',
        tone: v.verified === false ? 'warn' : v.verified ? 'good' : 'plain',
        title: `${v.staff?.full_name ?? 'Someone'} checked in`,
        detail: [
          v.verified === true ? `At the school · ${formatDistance(v.distance_m)}` : null,
          v.verified === false ? `Far from the school · ${formatDistance(v.distance_m)}` : null,
          v.note,
        ]
          .filter(Boolean)
          .join(' · '),
        photo: v.photo_path ? photos[v.photo_path] : undefined,
      }),
    ),
    ...meetings.map(
      (m): TimelineItem => ({
        key: `m${m.id}`,
        at: m.starts_at,
        icon: 'calendar',
        tone: 'cold',
        title: m.title,
        detail: `${MEETING_STATUS_LABEL[m.status]}${m.outcome ? ` · ${m.outcome}` : ''}`,
        to: `/meetings/${m.id}`,
      }),
    ),
    ...activity.map((a): TimelineItem => {
      const look = ACTIVITY_LOOK[a.kind] ?? { icon: 'activity' as IconName, tone: 'plain' as Tone };
      return { key: `a${a.id}`, at: a.created_at, icon: look.icon, tone: look.tone, title: a.summary };
    }),
  ].sort((x, y) => y.at.localeCompare(x.at));

  return (
    <>
      <PageHeader
        title="Lead"
        back="/leads"
        actions={
          <button type="button" className="icon-btn" onClick={() => toggle('edit')} aria-label="Edit details">
            <Icon name="edit" className="h-[18px] w-[18px]" />
          </button>
        }
      />

      {/* On a desktop the history sits beside the lead instead of below it. */}
      <div className="split">
        <div>
          <div className="rise">
            <div className="card" style={rise(0)}>
              <div className="flex items-center gap-3">
                <Tile icon="school" tone={lead.interest} className="lg" />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate">{lead.school?.name ?? 'School'}</h3>
                  <p className="small muted truncate">
                    {[lead.school?.district, lead.owner ? lead.owner.full_name : null].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <InterestBadge value={lead.interest} />
                <StageBadge value={lead.stage} />
                {lead.expected_value != null && <Chip>{formatMoney(lead.expected_value)}</Chip>}
                {lead.expected_month && <Chip>Decides {formatMonth(lead.expected_month)}</Chip>}
              </div>
              {lead.stage === 'lost' && lead.lost_reason && <p className="small muted mt-2">Lost: {lead.lost_reason}</p>}

              <div className="mt-4 flex items-center gap-3 border-t pt-3.5" style={{ borderColor: 'var(--line)' }}>
                <Avatar name={lead.contact_name} />
                <div className="min-w-0">
                  <p className="truncate font-bold">{lead.contact_name}</p>
                  <p className="small muted truncate">{[lead.contact_role, phone].filter(Boolean).join(' · ')}</p>
                </div>
              </div>
              <div className="round-actions">
                <a className={`round green ${phone ? '' : 'off'}`} href={phone ? `tel:${phone}` : undefined}>
                  <span>
                    <Icon name="phone" />
                  </span>
                  Call
                </a>
                <a
                  className={`round green ${phone ? '' : 'off'}`}
                  href={phone ? whatsappLink(phone) : undefined}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>
                    <Icon name="message" />
                  </span>
                  WhatsApp
                </a>
                <a className={`round ${email ? '' : 'off'}`} href={email ? `mailto:${email}` : undefined}>
                  <span>
                    <Icon name="mail" />
                  </span>
                  Email
                </a>
                <a className="round blue" href={mapsSearch(lead.school?.name ?? '')} target="_blank" rel="noreferrer">
                  <span>
                    <Icon name="nav" />
                  </span>
                  Directions
                </a>
              </div>

              {lead.programs.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {lead.programs.map((p) => (
                    <Chip key={p} tone="brand">
                      {p}
                    </Chip>
                  ))}
                </div>
              )}
              {lead.notes && <p className="mt-3 whitespace-pre-line text-sm" style={{ color: 'var(--ink-2)' }}>{lead.notes}</p>}
            </div>

            {panel === 'edit' && (
              <div className="card" style={rise(1)}>
                <EditPanel lead={lead} busy={busy} onSave={save} />
              </div>
            )}

            <div className="card" style={rise(1)}>
              <div className="flex items-center justify-between">
                <span className="label-caps">Stage</span>
                <Button variant="soft" size="sm" onClick={() => toggle('stage')}>
                  {panel === 'stage' ? 'Close' : 'Move'}
                </Button>
              </div>
              <Stepper stage={lead.stage} />
              {panel === 'stage' && (
                <div className="mt-4 border-t pt-4" style={{ borderColor: 'var(--line)' }}>
                  <StagePanel lead={lead} busy={busy} onSave={save} />
                </div>
              )}
            </div>

            {open && (
              <div className="card" style={rise(2)}>
                <span className="label-caps">Next step</span>
                <h3 className="mt-1.5">{lead.next_step}</h3>
                <p className={`small mt-0.5 ${overdue ? 'font-bold' : 'muted'}`} style={overdue ? { color: 'var(--hot)' } : undefined}>
                  {dueLabel(lead.next_step_at)}
                </p>
                <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                  <LinkButton to={`/meetings/new?lead=${lead.id}`} size="sm">
                    <Icon name="calendar" className="h-[18px] w-[18px]" />
                    Schedule
                  </LinkButton>
                  <Button variant="secondary" size="sm" onClick={() => toggle('next')}>
                    {panel === 'next' ? 'Close' : 'Update'}
                  </Button>
                </div>
                {panel === 'next' && <NextStepPanel lead={lead} busy={busy} onSave={save} />}
              </div>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2.5" style={rise(3)}>
              <Button variant="secondary" size="sm" onClick={() => toggle('edit')}>
                <Icon name="edit" className="h-[18px] w-[18px]" />
                Edit details
              </Button>
              {canReassign ? (
                <Button variant="secondary" size="sm" onClick={() => toggle('owner')}>
                  <Icon name="users" className="h-[18px] w-[18px]" />
                  Reassign
                </Button>
              ) : (
                <LinkButton to="/check-in" variant="secondary" size="sm">
                  <Icon name="pin" className="h-[18px] w-[18px]" />
                  Check in
                </LinkButton>
              )}
            </div>

            {panel === 'owner' && (
              <div className="card mt-3 space-y-3" style={rise(4)}>
                <OwnerPanel lead={lead} busy={busy} onSave={save} people={team.map((p) => ({ id: p.id, name: p.full_name }))} />
              </div>
            )}
          </div>

          {error && (
            <div className="mt-3">
              <ErrorBox message={error} />
            </div>
          )}
        </div>

        <Section title="History">
          {timeline.length === 0 ? (
            <p className="card small muted">Nothing yet.</p>
          ) : (
            <ol className="card hist rise">
              {timeline.map((item, i) => {
                const body = (
                  <div className="hist-item">
                    <Tile icon={item.icon} tone={item.tone} className="round" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold">{item.title}</p>
                      {item.detail && <p className="small muted">{item.detail}</p>}
                      <p className="small muted" style={{ opacity: 0.8 }} title={formatDateTime(item.at)}>
                        {new Date(item.at).getTime() > Date.now() ? formatDateTime(item.at) : timeAgo(item.at)}
                      </p>
                      {item.photo && (
                        <a href={item.photo} target="_blank" rel="noreferrer">
                          <img src={item.photo} alt="Visit" className="mt-2 h-32 w-48 rounded-xl object-cover" />
                        </a>
                      )}
                    </div>
                  </div>
                );
                return (
                  <li key={item.key} style={rise(i)}>
                    {item.to ? <Link to={item.to}>{body}</Link> : body}
                  </li>
                );
              })}
            </ol>
          )}
        </Section>
      </div>
    </>
  );
}

// ---------- Panels ----------

function NextStepPanel({ lead, busy, onSave }: { lead: LeadWithRefs; busy: boolean; onSave: Save }) {
  const [text, setText] = useState(lead.next_step);
  const [when, setWhen] = useState(toInputValue(lead.next_step_at));
  return (
    <div className="mt-4 space-y-3 border-t pt-4" style={{ borderColor: 'var(--line)' }}>
      <Field label="Next step" required>
        <input className={inputClass} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <Field label="When" required>
        <input className={inputClass} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
      </Field>
      <Button
        busy={busy}
        disabled={!text.trim() || !when}
        full
        onClick={() => void onSave({ next_step: text.trim(), next_step_at: fromInputValue(when) }, 'Next step updated')}
      >
        Save next step
      </Button>
    </div>
  );
}

function StagePanel({ lead, busy, onSave }: { lead: LeadWithRefs; busy: boolean; onSave: Save }) {
  const [stage, setStage] = useState<Stage>(lead.stage);
  const [reason, setReason] = useState(lead.lost_reason ?? LOST_REASONS[0]);
  return (
    <div className="space-y-3">
      <Field label="Move to">
        <select className={inputClass} value={stage} onChange={(e) => setStage(e.target.value as Stage)}>
          {STAGES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </Field>
      {stage === 'lost' && (
        <Field label="Why was it lost?" required>
          <select className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)}>
            {LOST_REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
      )}
      {stage === 'won' && lead.stage !== 'won' && (
        <p className="small font-bold" style={{ color: 'var(--good)' }}>
          The whole team gets an alert when you save a win.
        </p>
      )}
      <Button
        busy={busy}
        disabled={stage === lead.stage && (stage !== 'lost' || reason === lead.lost_reason)}
        full
        onClick={() =>
          void onSave({ stage, lost_reason: stage === 'lost' ? reason : null }, stage === 'won' ? 'Deal won · the team was told' : 'Stage updated')
        }
      >
        Save stage
      </Button>
    </div>
  );
}

function EditPanel({ lead, busy, onSave }: { lead: LeadWithRefs; busy: boolean; onSave: Save }) {
  const [f, setF] = useState({
    contact_name: lead.contact_name,
    contact_role: lead.contact_role ?? '',
    contact_phone: lead.contact_phone ?? '',
    contact_email: lead.contact_email ?? '',
    interest: lead.interest as Interest,
    programs: lead.programs,
    expected_value: lead.expected_value != null ? String(lead.expected_value) : '',
    expected_month: lead.expected_month ? lead.expected_month.slice(0, 7) : '',
    notes: lead.notes ?? '',
  });
  return (
    <div className="space-y-4">
      <p className="font-bold">Edit details</p>
      <Field label="Interest" group>
        <InterestPicker value={f.interest} onChange={(v) => setF({ ...f, interest: v })} />
      </Field>
      <Field label="Person" required>
        <input className={inputClass} value={f.contact_name} onChange={(e) => setF({ ...f, contact_name: e.target.value })} />
      </Field>
      <Field label="Role">
        <select className={inputClass} value={f.contact_role} onChange={(e) => setF({ ...f, contact_role: e.target.value })}>
          <option value="">Not set</option>
          {CONTACT_ROLES.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Phone">
          <input className={inputClass} type="tel" value={f.contact_phone} onChange={(e) => setF({ ...f, contact_phone: e.target.value })} />
        </Field>
        <Field label="Email">
          <input className={inputClass} type="email" value={f.contact_email} onChange={(e) => setF({ ...f, contact_email: e.target.value })} />
        </Field>
      </div>
      <Field label="Programs" group>
        <ChipPicker options={PROGRAMS} value={f.programs} onChange={(v) => setF({ ...f, programs: v })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Expected value (₹)">
          <input
            className={inputClass}
            inputMode="numeric"
            value={f.expected_value}
            onChange={(e) => setF({ ...f, expected_value: e.target.value.replace(/[^\d]/g, '') })}
          />
        </Field>
        <Field label="Decision month">
          <input className={inputClass} type="month" value={f.expected_month} onChange={(e) => setF({ ...f, expected_month: e.target.value })} />
        </Field>
      </div>
      <Field label="Notes">
        <textarea className={inputClass} rows={3} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      </Field>
      <Button
        busy={busy}
        disabled={!f.contact_name.trim()}
        full
        onClick={() =>
          void onSave(
            {
              contact_name: f.contact_name.trim(),
              contact_role: f.contact_role || null,
              contact_phone: f.contact_phone.trim() || null,
              contact_email: f.contact_email.trim() || null,
              interest: f.interest,
              programs: f.programs,
              expected_value: f.expected_value ? Number(f.expected_value) : null,
              expected_month: f.expected_month ? `${f.expected_month}-01` : null,
              notes: f.notes.trim() || null,
            },
            'Details saved',
          )
        }
      >
        Save details
      </Button>
    </div>
  );
}

function OwnerPanel({
  lead,
  busy,
  onSave,
  people,
}: {
  lead: LeadWithRefs;
  busy: boolean;
  onSave: Save;
  people: { id: string; name: string }[];
}) {
  const [owner, setOwner] = useState(lead.owner_id);
  return (
    <>
      <Field label="Give this lead (and its school) to">
        <select className={inputClass} value={owner} onChange={(e) => setOwner(e.target.value)}>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <Button busy={busy} disabled={owner === lead.owner_id} full onClick={() => void onSave({ owner_id: owner }, 'Lead reassigned')}>
        Reassign
      </Button>
    </>
  );
}
