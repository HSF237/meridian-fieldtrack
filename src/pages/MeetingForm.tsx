import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { one, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { teamOf, useProfiles } from '../lib/useProfiles';
import {
  MEETING_TYPES,
  ROLE_LABEL,
  fromInputValue,
  isManagerRole,
  meetingTypeLabel,
  toInputValue,
  tomorrowAt,
} from '../lib/format';
import type { MeetingType, Role } from '../lib/types';
import Avatar from '../components/Avatar';
import { rise } from '../components/Motion';
import { useNotifications } from '../components/NotificationBell';
import { Button, ErrorBox, Field, Loading, PageHeader, Tile, inputClass } from '../components/ui';

interface LeadLite {
  id: string;
  school_id: string;
  owner_id: string;
  school: { name: string; address: string | null } | null;
}

const ROLE_ORDER: Record<Role, number> = { ceo: 0, admin: 1, head: 2, staff: 3 };
const DURATIONS = [30, 60, 90, 120];

export default function MeetingForm() {
  const me = useMe();
  const navigate = useNavigate();
  const { toast } = useNotifications();
  const [params] = useSearchParams();
  const leadId = params.get('lead');
  const manager = isManagerRole(me.role);
  const people = useProfiles();
  const team = teamOf(me, people);

  const [lead, setLead] = useState<LeadLite | null>(null);
  const [loadingLead, setLoadingLead] = useState(Boolean(leadId));
  const [type, setType] = useState<MeetingType>('demo');
  const [title, setTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [startsAt, setStartsAt] = useState(toInputValue(tomorrowAt(11)));
  const [duration, setDuration] = useState(60);
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [ownerId, setOwnerId] = useState(me.id);
  const [invitees, setInvitees] = useState<string[]>([]);
  const [setAsNextStep, setSetAsNextStep] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!leadId) return;
    let alive = true;
    void supabase
      .from('leads')
      .select('id, school_id, owner_id, school:schools(name, address)')
      .eq('id', leadId)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        const l = one<LeadLite>(data);
        if (l) {
          setLead(l);
          setOwnerId(l.owner_id);
          setLocation(l.school?.address || l.school?.name || '');
        }
        setLoadingLead(false);
      });
    return () => {
      alive = false;
    };
  }, [leadId]);

  const autoTitle = `${meetingTypeLabel(type)}${lead?.school ? ` at ${lead.school.name}` : ''}`;
  const shownTitle = titleTouched ? title : autoTitle;

  const inviteOptions = people
    .filter((p) => p.active && p.id !== ownerId)
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.full_name.localeCompare(b.full_name));

  function toggleInvitee(id: string) {
    setInvitees((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const finalTitle = shownTitle.trim();
    if (!finalTitle) {
      setError('Give the meeting a title.');
      return;
    }
    if (!startsAt) {
      setError('Pick a date and time.');
      return;
    }
    setBusy(true);
    setError(null);
    const iso = fromInputValue(startsAt);

    const { data, error: err } = await supabase
      .from('meetings')
      .insert({
        owner_id: ownerId,
        lead_id: lead?.id ?? null,
        school_id: lead?.school_id ?? null,
        type,
        title: finalTitle,
        starts_at: iso,
        duration_min: duration,
        location: location.trim() || null,
        notes: notes.trim() || null,
      })
      .select('id')
      .single();
    if (err) {
      setBusy(false);
      setError(err.message);
      return;
    }
    const meetingId = (data as { id: string }).id;

    const others = invitees.filter((u) => u !== ownerId);
    if (others.length) {
      const now = new Date().toISOString();
      const { error: inviteError } = await supabase.from('meeting_attendees').insert(
        others.map((u) => ({
          meeting_id: meetingId,
          user_id: u,
          status: u === me.id ? 'accepted' : 'invited',
          responded_at: u === me.id ? now : null,
        })),
      );
      if (inviteError) {
        setBusy(false);
        setError(`The meeting is saved, but sending invites failed: ${inviteError.message}`);
        return;
      }
    }

    if (lead && setAsNextStep) {
      await supabase.from('leads').update({ next_step: finalTitle, next_step_at: iso }).eq('id', lead.id);
    }
    setBusy(false);
    toast(others.length ? `Scheduled · ${others.length} invite${others.length === 1 ? '' : 's'} sent` : 'Meeting scheduled');
    navigate(`/meetings/${meetingId}`, { replace: true });
  }

  if (loadingLead) return <Loading />;

  return (
    <>
      <PageHeader title="Schedule a meeting" back="/meetings" />
      <form onSubmit={submit} className="rise">
        {lead?.school && (
          <div className="card flex items-center gap-3" style={rise(0)}>
            <Tile icon="school" tone="brand" />
            <p className="min-w-0 flex-1 truncate font-bold">{lead.school.name}</p>
          </div>
        )}

        <div className="card space-y-4" style={rise(1)}>
          <Field label="Type">
            <select className={inputClass} value={type} onChange={(e) => setType(e.target.value as MeetingType)}>
              {MEETING_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Title" required>
            <input
              className={inputClass}
              value={shownTitle}
              onChange={(e) => {
                setTitleTouched(true);
                setTitle(e.target.value);
              }}
            />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <Field label="When" required>
                <input className={inputClass} type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
              </Field>
            </div>
            <Field label="Length">
              <select className={inputClass} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                {DURATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d < 60 ? `${d} min` : `${d / 60} h`}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Place or video link">
            <input className={inputClass} value={location} onChange={(e) => setLocation(e.target.value)} />
          </Field>
          {manager && team.length > 1 && (
            <Field label="Whose meeting is it?">
              <select className={inputClass} value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
                {team.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id === me.id ? `Me (${p.full_name})` : p.full_name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>

        <div className="card" style={rise(2)}>
          <p className="font-bold">Invite</p>
          <p className="small muted mb-2">They get an alert to accept or decline, then reminders before it starts.</p>
          <div className="max-h-80 overflow-y-auto">
            {inviteOptions.map((p) => (
              <label key={p.id} className="row" style={{ padding: '10px 0', cursor: 'pointer' }}>
                <Avatar name={p.full_name} />
                <span className="row-body">
                  <span className="row-title block">{p.id === me.id ? `Me (${p.full_name})` : p.full_name}</span>
                  <span className="row-sub block">{ROLE_LABEL[p.role]}</span>
                </span>
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  style={{ accentColor: 'var(--brand)' }}
                  checked={invitees.includes(p.id)}
                  onChange={() => toggleInvitee(p.id)}
                />
              </label>
            ))}
          </div>
        </div>

        <div className="card space-y-3" style={rise(3)}>
          <Field label="Notes">
            <textarea className={inputClass} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          {lead && (
            <label className="check-row">
              <input type="checkbox" checked={setAsNextStep} onChange={(e) => setSetAsNextStep(e.target.checked)} />
              Make this the lead&apos;s next step
            </label>
          )}
        </div>

        {error && (
          <div className="mt-3">
            <ErrorBox message={error} />
          </div>
        )}
        <div className="sticky-cta">
          <Button type="submit" busy={busy} full>
            Schedule meeting
          </Button>
        </div>
      </form>
    </>
  );
}
