import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { invalidateProfiles } from '../lib/useProfiles';
import { ROLE_LABEL, isAdminRole, isManagerRole } from '../lib/format';
import type { Profile, Role } from '../lib/types';
import Avatar from '../components/Avatar';
import { Chip } from '../components/Badges';
import { Button, Card, Empty, ErrorBox, Field, Loading, Notice, PageHeader, Section, inputClass } from '../components/ui';

const ROLES: Role[] = ['staff', 'head', 'ceo', 'admin'];

function generatePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const values = new Uint32Array(12);
  crypto.getRandomValues(values);
  return Array.from(values, (n) => chars[n % chars.length]).join('');
}

export default function Team() {
  const me = useMe();
  const admin = isAdminRole(me.role);
  const [people, setPeople] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from('profiles').select('*').order('full_name');
    if (err) setError(err.message);
    setPeople(rows<Profile>(data));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const reload = () => {
    invalidateProfiles();
    void load();
  };

  if (!isManagerRole(me.role)) {
    return (
      <div>
        <PageHeader title="Team" back="/me" />
        <Empty title="Only heads and the CEO can see the team page." />
      </div>
    );
  }
  if (loading) return <Loading />;

  const leaders = people.filter((p) => p.active && p.role !== 'staff');
  const visible = admin ? people : people.filter((p) => p.id === me.id || p.head_id === me.id);

  return (
    <div>
      <PageHeader title="Team" back="/me" />
      <ErrorBox message={error} />

      {admin && <AddMember leaders={leaders} onAdded={reload} />}

      <Section title={`${visible.filter((p) => p.active).length} active`}>
        <div className="space-y-2">
          {visible.map((p) => (
            <MemberRow key={p.id} person={p} leaders={leaders} editable={admin} isSelf={p.id === me.id} onSaved={reload} />
          ))}
        </div>
      </Section>
    </div>
  );
}

function MemberRow({
  person,
  leaders,
  editable,
  isSelf,
  onSaved,
}: {
  person: Profile;
  leaders: Profile[];
  editable: boolean;
  isSelf: boolean;
  onSaved: () => void;
}) {
  const [role, setRole] = useState<Role>(person.role);
  const [headId, setHeadId] = useState(person.head_id ?? '');
  const [active, setActive] = useState(person.active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headName = leaders.find((l) => l.id === person.head_id)?.full_name;
  const dirty = role !== person.role || (headId || null) !== person.head_id || active !== person.active;

  async function save() {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase
      .from('profiles')
      .update({ role, head_id: headId || null, active })
      .eq('id', person.id);
    setBusy(false);
    if (err) setError(err.message);
    else onSaved();
  }

  return (
    <Card className={person.active ? '' : 'opacity-60'}>
      <div className="flex items-center gap-3">
        <Avatar name={person.full_name} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">
            {person.full_name}
            {isSelf && <span className="muted font-normal"> (you)</span>}
          </p>
          <p className="small muted truncate">{[person.email, person.phone].filter(Boolean).join(' · ')}</p>
        </div>
        {person.active ? (
          <Chip tone={person.role === 'staff' ? 'plain' : 'brand'}>{ROLE_LABEL[person.role]}</Chip>
        ) : (
          <Chip tone="warn">No access</Chip>
        )}
      </div>
      {!editable && headName && <p className="small muted mt-2">Reports to {headName}</p>}

      {editable && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label="Role">
            <select className={inputClass} value={role} disabled={isSelf} onChange={(e) => setRole(e.target.value as Role)}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Reports to">
            <select className={inputClass} value={headId} onChange={(e) => setHeadId(e.target.value)}>
              <option value="">Nobody (CEO sees all)</option>
              {leaders
                .filter((l) => l.id !== person.id)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.full_name} · {ROLE_LABEL[l.role]}
                  </option>
                ))}
            </select>
          </Field>
          <label className="check-row col-span-2">
            <input type="checkbox" checked={active} disabled={isSelf} onChange={(e) => setActive(e.target.checked)} />
            Can sign in
          </label>
          {error && (
            <div className="col-span-2">
              <ErrorBox message={error} />
            </div>
          )}
          {dirty && (
            <Button busy={busy} className="col-span-2" onClick={() => void save()}>
              Save changes
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

function AddMember({ leaders, onAdded }: { leaders: Profile[]; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', role: 'staff' as Role, head_id: '', password: generatePassword() });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ name: string; email: string; password: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.functions.invoke('create-user', {
      body: { ...form, head_id: form.head_id || null },
    });
    if (err) {
      let message = err.message;
      try {
        const ctx = (err as { context?: Response }).context;
        const body = ctx ? ((await ctx.json()) as { error?: string }) : null;
        if (body?.error) message = body.error;
      } catch {
        // keep the generic message
      }
      setError(message);
      setBusy(false);
      return;
    }
    setCreated({ name: form.full_name.trim(), email: form.email.trim().toLowerCase(), password: form.password });
    setForm({ full_name: '', email: '', phone: '', role: 'staff', head_id: '', password: generatePassword() });
    setBusy(false);
    onAdded();
  }

  if (!open && !created) {
    return (
      <Button className="mb-2 w-full" onClick={() => setOpen(true)}>
        Add a team member
      </Button>
    );
  }

  return (
    <Card className="mb-2 space-y-4">
      {created && (
        <Notice tone="success">
          <p className="font-semibold">{created.name} can now sign in.</p>
          <p className="mt-1">
            Email: <span className="font-mono">{created.email}</span>
            <br />
            Temporary password: <span className="font-mono">{created.password}</span>
          </p>
          <p className="mt-1">Give these to them in person or by phone. They can change the password on their Me page.</p>
          <button
            type="button"
            className="mt-2 font-semibold underline"
            onClick={() => void navigator.clipboard?.writeText(`FieldTrack sign-in\nEmail: ${created.email}\nPassword: ${created.password}`)}
          >
            Copy details
          </button>
        </Notice>
      )}

      {open ? (
        <form onSubmit={submit} className="space-y-4">
          <p className="font-semibold">Add a team member</p>
          <Field label="Full name" required>
            <input className={inputClass} required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </Field>
          <Field label="Email" required hint="They sign in with this email (or Google, if it is a Gmail).">
            <input
              className={inputClass}
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </Field>
          <Field label="Phone">
            <input className={inputClass} type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Role">
              <select className={inputClass} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Reports to">
              <select className={inputClass} value={form.head_id} onChange={(e) => setForm({ ...form, head_id: e.target.value })}>
                <option value="">Nobody</option>
                {leaders.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.full_name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Temporary password" hint="At least 8 characters.">
            <div className="flex gap-2">
              <input
                className={`${inputClass} font-mono`}
                value={form.password}
                minLength={8}
                required
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <Button variant="secondary" onClick={() => setForm({ ...form, password: generatePassword() })}>
                New
              </Button>
            </div>
          </Field>
          <ErrorBox message={error} />
          <div className="flex gap-2">
            <Button type="submit" busy={busy} className="flex-1">
              Add member
            </Button>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>
          Add another
        </Button>
      )}
    </Card>
  );
}
