import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { one, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { teamOf, useProfiles } from '../lib/useProfiles';
import { CONTACT_ROLES, LEAD_SOURCES, PROGRAMS } from '../lib/config';
import { ROLE_LABEL, fromInputValue, isManagerRole, toInputValue, tomorrowAt } from '../lib/format';
import type { Interest, SchoolHit } from '../lib/types';
import { ChipPicker, InterestPicker } from '../components/Badges';
import { rise } from '../components/Motion';
import { useNotifications } from '../components/NotificationBell';
import SchoolSearch, { SCHOOL_SELECT, toSchoolHit, type RawSchool } from '../components/SchoolSearch';
import { Button, Card, ErrorBox, Field, LinkButton, Loading, Notice, PageHeader, Tile, inputClass } from '../components/ui';

interface FormState {
  contact_name: string;
  contact_role: string;
  contact_phone: string;
  contact_email: string;
  interest: Interest;
  programs: string[];
  expected_value: string;
  expected_month: string;
  next_step: string;
  next_step_at: string;
  source: string;
  notes: string;
  owner_id: string;
}

type Errors = Partial<Record<keyof FormState, string>>;

export default function LeadForm() {
  const me = useMe();
  const navigate = useNavigate();
  const { toast } = useNotifications();
  const [params] = useSearchParams();
  const schoolParam = params.get('school');
  const manager = isManagerRole(me.role);
  const team = teamOf(me, useProfiles());

  const [school, setSchool] = useState<SchoolHit | null>(null);
  const [loadingSchool, setLoadingSchool] = useState(Boolean(schoolParam));
  const [form, setForm] = useState<FormState>({
    contact_name: '',
    contact_role: 'Principal',
    contact_phone: '',
    contact_email: '',
    interest: 'warm',
    programs: [],
    expected_value: '',
    expected_month: '',
    next_step: '',
    next_step_at: toInputValue(tomorrowAt(11)),
    source: 'cold_visit',
    notes: '',
    owner_id: me.id,
  });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestNote, setRequestNote] = useState('');
  const [requested, setRequested] = useState(false);

  useEffect(() => {
    if (!schoolParam) return;
    let alive = true;
    void supabase
      .from('schools')
      .select(SCHOOL_SELECT)
      .eq('id', schoolParam)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        const s = one<RawSchool>(data);
        if (s) setSchool(toSchoolHit(s));
        setLoadingSchool(false);
      });
    return () => {
      alive = false;
    };
  }, [schoolParam]);

  const blocked = Boolean(school?.owner_id && school.owner_id !== me.id && !manager);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!school || blocked) return;
    const errs: Errors = {};
    if (!form.contact_name.trim()) errs.contact_name = 'Who did you meet?';
    if (!form.next_step.trim()) errs.next_step = 'What happens next?';
    if (!form.next_step_at) errs.next_step_at = 'Pick a date and time';
    if (form.contact_email.trim() && !/^\S+@\S+\.\S+$/.test(form.contact_email.trim())) {
      errs.contact_email = 'Check this email address';
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setBusy(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('leads')
      .insert({
        school_id: school.id,
        owner_id: form.owner_id,
        contact_name: form.contact_name.trim(),
        contact_role: form.contact_role || null,
        contact_phone: form.contact_phone.trim() || null,
        contact_email: form.contact_email.trim() || null,
        interest: form.interest,
        programs: form.programs,
        expected_value: form.expected_value ? Number(form.expected_value) : null,
        expected_month: form.expected_month ? `${form.expected_month}-01` : null,
        next_step: form.next_step.trim(),
        next_step_at: fromInputValue(form.next_step_at),
        source: form.source,
        notes: form.notes.trim() || null,
      })
      .select('id')
      .single();
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    toast(form.interest === 'hot' ? 'Hot lead saved · the CEO and your head were alerted' : 'Lead saved · your head was alerted');
    navigate(`/leads/${(data as { id: string }).id}`, { replace: true });
  }

  async function requestReassign() {
    if (!school) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc('request_school_access', {
      p_school: school.id,
      p_note: requestNote.trim() || null,
    });
    setBusy(false);
    if (err) setError(err.message);
    else setRequested(true);
  }

  if (loadingSchool) return <Loading />;

  return (
    <>
      <PageHeader title="New lead" back="/" />

      {!school ? (
        <Card className="space-y-3">
          <p className="font-bold">Which school?</p>
          <SchoolSearch onPick={setSchool} />
          <Notice>New school? Check in at the school first; that adds it with its location.</Notice>
          <LinkButton to="/check-in" variant="secondary" full>
            Check in at a school
          </LinkButton>
        </Card>
      ) : (
        <div className="card flex items-center gap-3">
          <Tile icon="school" tone="brand" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{school.name}</p>
            <p className="small muted truncate">
              {[school.district, school.owner_name ? `with ${school.owner_name}` : 'No owner yet'].filter(Boolean).join(' · ')}
            </p>
          </div>
          <Button variant="soft" size="sm" onClick={() => setSchool(null)}>
            Change
          </Button>
        </div>
      )}

      {school && blocked && (
        <Card className="mt-3 space-y-3">
          <Notice tone="warning">
            {school.name} is already with {school.owner_name || 'another staff member'}. Only one person works each school,
            so ask your head to reassign it.
          </Notice>
          {requested ? (
            <Notice tone="success">Your head has been asked. You will get an alert if it is reassigned to you.</Notice>
          ) : (
            <>
              <Field label="Note for your head" hint="Optional">
                <textarea className={inputClass} rows={2} value={requestNote} onChange={(e) => setRequestNote(e.target.value)} />
              </Field>
              <ErrorBox message={error} />
              <Button busy={busy} full onClick={() => void requestReassign()}>
                Ask my head to reassign
              </Button>
            </>
          )}
        </Card>
      )}

      {school && !blocked && (
        <form onSubmit={submit} className="rise mt-3">
          <div className="card space-y-4" style={rise(0)}>
            <Field label="How interested are they?" required group>
              <InterestPicker value={form.interest} onChange={(v) => set('interest', v)} />
            </Field>
            <Field label="Person you met" required error={errors.contact_name}>
              <input className={inputClass} value={form.contact_name} onChange={(e) => set('contact_name', e.target.value)} />
            </Field>
            <Field label="Their role">
              <select className={inputClass} value={form.contact_role} onChange={(e) => set('contact_role', e.target.value)}>
                {CONTACT_ROLES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Phone">
                <input
                  className={inputClass}
                  type="tel"
                  value={form.contact_phone}
                  onChange={(e) => set('contact_phone', e.target.value)}
                />
              </Field>
              <Field label="Email" error={errors.contact_email}>
                <input
                  className={inputClass}
                  type="email"
                  value={form.contact_email}
                  onChange={(e) => set('contact_email', e.target.value)}
                  placeholder="Optional"
                />
              </Field>
            </div>
          </div>

          <div className="card space-y-4" style={rise(1)}>
            <Field label="Next step" required error={errors.next_step} hint="You get a reminder for this.">
              <input
                className={inputClass}
                value={form.next_step}
                onChange={(e) => set('next_step', e.target.value)}
                placeholder="e.g. Demo for the principal"
              />
            </Field>
            <Field label="When" required error={errors.next_step_at}>
              <input
                className={inputClass}
                type="datetime-local"
                value={form.next_step_at}
                onChange={(e) => set('next_step_at', e.target.value)}
              />
            </Field>
          </div>

          <div className="card space-y-4" style={rise(2)}>
            <Field label="Programs they want" group hint="Placeholder list: swap in Meridian's real programs.">
              <ChipPicker options={PROGRAMS} value={form.programs} onChange={(v) => set('programs', v)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Expected value (₹)">
                <input
                  className={inputClass}
                  inputMode="numeric"
                  value={form.expected_value}
                  onChange={(e) => set('expected_value', e.target.value.replace(/[^\d]/g, ''))}
                />
              </Field>
              <Field label="Decision month">
                <input
                  className={inputClass}
                  type="month"
                  value={form.expected_month}
                  onChange={(e) => set('expected_month', e.target.value)}
                />
              </Field>
            </div>
            <Field label="How did this lead come in?">
              <select className={inputClass} value={form.source} onChange={(e) => set('source', e.target.value)}>
                {LEAD_SOURCES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
            {manager && team.length > 1 && (
              <Field label="Owner">
                <select className={inputClass} value={form.owner_id} onChange={(e) => set('owner_id', e.target.value)}>
                  {team.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id === me.id ? `Me (${p.full_name})` : `${p.full_name} · ${ROLE_LABEL[p.role]}`}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Notes">
              <textarea className={inputClass} rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
            </Field>
          </div>

          {error && (
            <div className="mt-3">
              <ErrorBox message={error} />
            </div>
          )}
          <div className="sticky-cta">
            <Button type="submit" busy={busy} full>
              Save lead
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
