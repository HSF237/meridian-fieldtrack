import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { one, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { useProfiles } from '../lib/useProfiles';
import { LOST_REASONS } from '../lib/config';
import {
  ROLE_LABEL,
  STAGES,
  dayLabel,
  formatTime,
  fromInputValue,
  isAdminRole,
  meetingTypeLabel,
  toInputValue,
  untilLabel,
} from '../lib/format';
import { mapsSearch } from '../lib/geo';
import type { Attendee, Meeting, Stage } from '../lib/types';
import Avatar from '../components/Avatar';
import { Chip, InviteBadge, MeetingStatusBadge } from '../components/Badges';
import Icon from '../components/Icon';
import { rise } from '../components/Motion';
import { useNotifications } from '../components/NotificationBell';
import { Button, ErrorBox, Field, Loading, PageHeader, Section, Tabs, Tile, inputClass } from '../components/ui';

interface MeetingFull extends Meeting {
  school: { id: string; name: string; address: string | null } | null;
  lead: { id: string; stage: Stage; next_step: string; next_step_at: string } | null;
  owner: { id: string; full_name: string; head_id: string | null } | null;
  attendees: Attendee[];
}

const SELECT = [
  '*',
  'school:schools(id, name, address)',
  'lead:leads(id, stage, next_step, next_step_at)',
  'owner:profiles!meetings_owner_id_fkey(id, full_name, head_id)',
  'attendees:meeting_attendees(meeting_id, user_id, status, responded_at, user:profiles!meeting_attendees_user_id_fkey(full_name, role))',
].join(', ');

type Panel = 'none' | 'outcome' | 'reschedule' | 'invite';

export default function MeetingDetail() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const people = useProfiles();
  const { toast } = useNotifications();
  const [m, setM] = useState<MeetingFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<Panel>('none');

  const load = useCallback(async () => {
    if (!id) return;
    const { data, error: err } = await supabase.from('meetings').select(SELECT).eq('id', id).maybeSingle();
    if (err) setError(err.message);
    setM(one<MeetingFull>(data));
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => PromiseLike<{ error: { message: string } | null }>, message?: string) {
    setBusy(true);
    setError(null);
    const { error: err } = await action();
    setBusy(false);
    if (err) {
      setError(err.message);
      return false;
    }
    setPanel('none');
    if (message) toast(message);
    await load();
    return true;
  }

  if (loading) return <Loading />;
  if (!m) {
    return (
      <>
        <PageHeader title="Meeting" back="/meetings" />
        <ErrorBox message={error ?? 'This meeting does not exist, or you are not part of it.'} />
      </>
    );
  }

  const mine = m.attendees.find((a) => a.user_id === me.id);
  const canEdit = me.id === m.owner_id || isAdminRole(me.role) || (me.role === 'head' && m.owner?.head_id === me.id);
  const scheduled = m.status === 'scheduled';
  const started = new Date(m.starts_at).getTime() <= Date.now();
  const place = m.location || m.school?.address || m.school?.name || '';
  const isLink = /^https?:\/\//.test(place);
  const toggle = (p: Panel) => setPanel(panel === p ? 'none' : p);

  const respond = (status: 'accepted' | 'declined') =>
    run(
      () =>
        supabase
          .from('meeting_attendees')
          .update({ status, responded_at: new Date().toISOString() })
          .eq('meeting_id', m.id)
          .eq('user_id', me.id),
      status === 'accepted' ? 'Accepted · the organiser was told' : 'Declined · the organiser was told',
    );

  const notInvited = people.filter((p) => p.active && !m.attendees.some((a) => a.user_id === p.id));

  return (
    <>
      <PageHeader title="Meeting" back="/meetings" />

      <div className="split">
        <div>
          <div className="rise">
            <div className="card" style={rise(0)}>
              <div className="flex flex-wrap gap-2">
                <MeetingStatusBadge value={m.status} />
                <Chip>{meetingTypeLabel(m.type)}</Chip>
              </div>
              <h3 className="mt-3" style={{ fontFamily: 'var(--display)', fontSize: 22, lineHeight: 1.2 }}>
                {m.title}
              </h3>
              <div className="mt-4 grid gap-3">
                <div className="flex items-center gap-3">
                  <Tile icon="clock" tone="brand" />
                  <div>
                    <p className="font-bold">
                      {dayLabel(m.starts_at)}, {formatTime(m.starts_at)}
                    </p>
                    <p className="small muted">
                      {m.duration_min < 60 ? `${m.duration_min} min` : `${m.duration_min / 60} h`}
                      {scheduled && !started ? ` · ${untilLabel(m.starts_at)}` : ''}
                    </p>
                  </div>
                </div>
                {place && (
                  <div className="flex items-center gap-3">
                    <Tile icon={isLink ? 'smartphone' : 'pin'} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{isLink ? 'Video call' : place}</p>
                      {m.school && !isLink && place !== m.school.name && <p className="small muted truncate">{m.school.name}</p>}
                    </div>
                    <a className="btn soft sm" href={isLink ? place : mapsSearch(place)} target="_blank" rel="noreferrer">
                      <Icon name={isLink ? 'chevron-right' : 'nav'} className="h-4 w-4" />
                      {isLink ? 'Join' : 'Go'}
                    </a>
                  </div>
                )}
                {m.owner && (
                  <div className="flex items-center gap-3">
                    <Avatar name={m.owner.full_name} />
                    <div className="min-w-0">
                      <p className="font-bold">Organised by {m.owner.full_name}</p>
                      {m.lead && m.school && (
                        <Link to={`/leads/${m.lead.id}`} className="small font-bold" style={{ color: 'var(--brand)' }}>
                          Open the {m.school.name} lead
                        </Link>
                      )}
                    </div>
                  </div>
                )}
              </div>
              {m.notes && <p className="mt-4 whitespace-pre-line text-sm" style={{ color: 'var(--ink-2)' }}>{m.notes}</p>}
              {m.outcome && (
                <div className="mt-4 rounded-2xl p-3.5" style={{ background: 'var(--fill)' }}>
                  <p className="label-caps">Outcome</p>
                  <p className="mt-1 whitespace-pre-line text-sm">{m.outcome}</p>
                </div>
              )}
            </div>

            {mine && mine.user_id !== m.owner_id && scheduled && (
              <div className="card" style={rise(1)}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">Your reply</span>
                  {mine.status === 'invited' ? (
                    <Chip tone="warn" dot>
                      Waiting for you
                    </Chip>
                  ) : (
                    <InviteBadge value={mine.status} />
                  )}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <Button size="sm" busy={busy} disabled={mine.status === 'accepted'} onClick={() => void respond('accepted')}>
                    Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy || mine.status === 'declined'}
                    onClick={() => void respond('declined')}
                  >
                    Decline
                  </Button>
                </div>
              </div>
            )}

            {canEdit && scheduled && (
              <div className="card" style={rise(2)}>
                <Button variant={started ? 'primary' : 'secondary'} full onClick={() => toggle('outcome')}>
                  <Icon name="check" />
                  Log outcome
                </Button>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  <Button variant="secondary" size="sm" onClick={() => toggle('reschedule')}>
                    Reschedule
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => toggle('invite')}>
                    Invite more
                  </Button>
                </div>
                <CancelButton
                  busy={busy}
                  onConfirm={() =>
                    void run(() => supabase.from('meetings').update({ status: 'cancelled' }).eq('id', m.id), 'Meeting cancelled · everyone was told')
                  }
                />
                {panel === 'outcome' && (
                  <div className="mt-4 border-t pt-4" style={{ borderColor: 'var(--line)' }}>
                    <OutcomePanel
                      meeting={m}
                      busy={busy}
                      setBusy={setBusy}
                      setError={setError}
                      onDone={() => {
                        setPanel('none');
                        toast('Outcome saved');
                        void load();
                      }}
                    />
                  </div>
                )}
                {panel === 'reschedule' && (
                  <div className="mt-4 border-t pt-4" style={{ borderColor: 'var(--line)' }}>
                    <ReschedulePanel
                      startsAt={m.starts_at}
                      busy={busy}
                      onSave={(iso) =>
                        void run(() => supabase.from('meetings').update({ starts_at: iso }).eq('id', m.id), 'Moved · everyone attending was told')
                      }
                    />
                  </div>
                )}
                {panel === 'invite' && (
                  <div className="mt-4 border-t pt-4" style={{ borderColor: 'var(--line)' }}>
                    <InvitePanel
                      options={notInvited.map((p) => ({ id: p.id, name: p.full_name, role: ROLE_LABEL[p.role] }))}
                      busy={busy}
                      onSave={(ids) =>
                        void run(
                          () =>
                            supabase
                              .from('meeting_attendees')
                              .insert(ids.map((u) => ({ meeting_id: m.id, user_id: u, status: 'invited' }))),
                          ids.length === 1 ? 'Invite sent' : `${ids.length} invites sent`,
                        )
                      }
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {error && (
            <div className="mt-3">
              <ErrorBox message={error} />
            </div>
          )}
        </div>

        <Section title="People">
          <div className="list rise">
            {m.attendees.map((a, i) => (
              <div key={a.user_id} className="row" style={rise(i)}>
                <Avatar name={a.user?.full_name ?? 'Someone'} />
                <span className="row-body">
                  <span className="row-title block">{a.user?.full_name ?? 'Someone'}</span>
                  <span className="row-sub block">
                    {a.user_id === m.owner_id ? 'Organiser' : a.user ? ROLE_LABEL[a.user.role] : ''}
                  </span>
                </span>
                {a.user_id !== m.owner_id && <InviteBadge value={a.status} />}
              </div>
            ))}
          </div>
        </Section>
      </div>
    </>
  );
}

// ---------- Panels ----------

/** Two-step cancel: no browser pop-up, the button asks once more. */
function CancelButton({ busy, onConfirm }: { busy: boolean; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button variant="danger" size="sm" full className="mt-2.5" onClick={() => setAsking(true)}>
        Cancel meeting
      </Button>
    );
  }
  return (
    <div className="mt-2.5 grid grid-cols-2 gap-2.5">
      <Button variant="danger" size="sm" busy={busy} onClick={onConfirm}>
        Yes, cancel it
      </Button>
      <Button variant="secondary" size="sm" onClick={() => setAsking(false)}>
        Keep it
      </Button>
    </div>
  );
}

function OutcomePanel({
  meeting,
  busy,
  setBusy,
  setError,
  onDone,
}: {
  meeting: MeetingFull;
  busy: boolean;
  setBusy: (b: boolean) => void;
  setError: (e: string | null) => void;
  onDone: () => void;
}) {
  const lead = meeting.lead;
  const leadOpen = Boolean(lead && lead.stage !== 'won' && lead.stage !== 'lost');
  const [result, setResult] = useState<'done' | 'no_show'>('done');
  const [outcome, setOutcome] = useState('');
  const [stage, setStage] = useState<Stage>(lead ? (lead.stage === 'new' ? 'met' : lead.stage) : 'met');
  const [lostReason, setLostReason] = useState(LOST_REASONS[0]);
  const [nextStep, setNextStep] = useState('');
  const [nextAt, setNextAt] = useState('');

  const needsNextStep = leadOpen && stage !== 'won' && stage !== 'lost';

  async function save() {
    if (result === 'done' && !outcome.trim()) {
      setError('Write a line about how it went.');
      return;
    }
    if (needsNextStep && (!nextStep.trim() || !nextAt)) {
      setError('Set the next step for this lead, so it does not go cold.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase
      .from('meetings')
      .update({ status: result, outcome: outcome.trim() || null })
      .eq('id', meeting.id);
    if (err) {
      setBusy(false);
      setError(err.message);
      return;
    }
    if (lead && leadOpen) {
      const patch: Record<string, unknown> = {};
      if (stage !== lead.stage) {
        patch.stage = stage;
        if (stage === 'lost') patch.lost_reason = lostReason;
      }
      if (needsNextStep) {
        patch.next_step = nextStep.trim();
        patch.next_step_at = fromInputValue(nextAt);
      }
      if (Object.keys(patch).length) {
        const { error: leadError } = await supabase.from('leads').update(patch).eq('id', lead.id);
        if (leadError) {
          setBusy(false);
          setError(`Outcome saved, but updating the lead failed: ${leadError.message}`);
          return;
        }
      }
    }
    setBusy(false);
    onDone();
  }

  return (
    <div className="space-y-4">
      <Field label="Did it happen?" group>
        <Tabs
          value={result}
          onChange={setResult}
          options={[
            { value: 'done', label: 'Yes, it happened' },
            { value: 'no_show', label: 'No, it did not' },
          ]}
        />
      </Field>
      <Field label={result === 'done' ? 'How did it go?' : 'What happened?'} required={result === 'done'}>
        <textarea className={inputClass} rows={3} value={outcome} onChange={(e) => setOutcome(e.target.value)} />
      </Field>

      {lead && leadOpen && (
        <>
          <Field label="Lead stage now">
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
              <select className={inputClass} value={lostReason} onChange={(e) => setLostReason(e.target.value)}>
                {LOST_REASONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Field>
          )}
          {needsNextStep && (
            <>
              <Field label="Next step" required>
                <input
                  className={inputClass}
                  value={nextStep}
                  onChange={(e) => setNextStep(e.target.value)}
                  placeholder="e.g. Send the proposal"
                />
              </Field>
              <Field label="When" required>
                <input className={inputClass} type="datetime-local" value={nextAt} onChange={(e) => setNextAt(e.target.value)} />
              </Field>
            </>
          )}
        </>
      )}

      <Button busy={busy} full onClick={() => void save()}>
        Save outcome
      </Button>
    </div>
  );
}

function ReschedulePanel({ startsAt, busy, onSave }: { startsAt: string; busy: boolean; onSave: (iso: string) => void }) {
  const [value, setValue] = useState(toInputValue(startsAt));
  return (
    <div className="space-y-3">
      <Field label="New date and time" hint="Everyone attending gets an alert, and reminders move to the new time.">
        <input className={inputClass} type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} />
      </Field>
      <Button busy={busy} disabled={!value} full onClick={() => onSave(fromInputValue(value))}>
        Move meeting
      </Button>
    </div>
  );
}

function InvitePanel({
  options,
  busy,
  onSave,
}: {
  options: { id: string; name: string; role: string }[];
  busy: boolean;
  onSave: (ids: string[]) => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  if (options.length === 0) return <p className="small muted">Everyone is already invited.</p>;
  return (
    <div className="space-y-3">
      <div className="max-h-72 overflow-y-auto">
        {options.map((o) => (
          <label key={o.id} className="row" style={{ padding: '10px 0', cursor: 'pointer' }}>
            <Avatar name={o.name} />
            <span className="row-body">
              <span className="row-title block">{o.name}</span>
              <span className="row-sub block">{o.role}</span>
            </span>
            <input
              type="checkbox"
              className="h-5 w-5"
              style={{ accentColor: 'var(--brand)' }}
              checked={picked.includes(o.id)}
              onChange={() => setPicked((p) => (p.includes(o.id) ? p.filter((x) => x !== o.id) : [...p, o.id]))}
            />
          </label>
        ))}
      </div>
      <Button busy={busy} disabled={picked.length === 0} full onClick={() => onSave(picked)}>
        Send invites
      </Button>
    </div>
  );
}
