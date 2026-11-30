import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { one, rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { SITE_TYPES } from '../lib/config';
import { isManagerRole } from '../lib/format';
import { formatDistance } from '../lib/geo';
import type { DuplicateSchool, Site } from '../lib/types';
import { teamOf, useProfiles } from '../lib/useProfiles';
import PinPicker, { type LatLng } from '../components/PinPicker';
import { useNotifications } from '../components/NotificationBell';
import { Button, Card, ErrorBox, Field, Loading, Notice, PageHeader, errorMessage, inputClass } from '../components/ui';

interface Draft {
  name: string;
  board: string;
  students: string;
  district: string;
  address: string;
  phone: string;
  owner_id: string;
}

/** Add a site without visiting it (e.g. from the office), or edit a site's details and pin. */
export default function SiteForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const me = useMe();
  const navigate = useNavigate();
  const { toast } = useNotifications();
  const manager = isManagerRole(me.role);
  const people = teamOf(me, useProfiles()).filter((p) => p.role !== 'admin');

  const [draft, setDraft] = useState<Draft>({ name: '', board: '', students: '', district: '', address: '', phone: '', owner_id: me.id });
  const [params] = useSearchParams();
  // "Mark a site" on the home map passes the tapped spot.
  const [pin, setPin] = useState<LatLng | null>(() => {
    const lat = Number(params.get('lat'));
    const lng = Number(params.get('lng'));
    return !editing && params.get('lat') && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  });
  const [loading, setLoading] = useState(editing);
  const [dupes, setDupes] = useState<DuplicateSchool[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    void supabase
      .from('schools')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .then(({ data, error: err }) => {
        const s = one<Site>(data);
        if (err || !s) setError(err?.message ?? 'This site does not exist or you cannot see it.');
        if (s) {
          setDraft({
            name: s.name,
            board: s.board ?? '',
            students: s.students != null ? String(s.students) : '',
            district: s.district ?? '',
            address: s.address ?? '',
            phone: s.phone ?? '',
            owner_id: s.owner_id ?? '',
          });
          if (s.lat != null && s.lng != null) setPin({ lat: s.lat, lng: s.lng });
        }
        setLoading(false);
      });
  }, [id]);

  const set = (k: keyof Draft, v: string) => setDraft((d) => ({ ...d, [k]: v }));

  async function save(skipDupeCheck = false) {
    if (draft.name.trim().length < 2) {
      setError('Enter the site name.');
      return;
    }
    if (!pin) {
      setError('Pin the site on the map first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (!editing && !skipDupeCheck) {
        const { data, error: err } = await supabase.rpc('find_duplicate_schools', {
          p_name: draft.name.trim(),
          p_lat: pin.lat,
          p_lng: pin.lng,
          p_phone: draft.phone.trim() || null,
        });
        if (err) throw err;
        const found = rows<DuplicateSchool>(data);
        if (found.length) {
          setDupes(found);
          return;
        }
      }
      const fields = {
        name: draft.name.trim(),
        board: draft.board || null,
        students: draft.students ? Number(draft.students) : null,
        district: draft.district.trim() || null,
        address: draft.address.trim() || null,
        phone: draft.phone.trim() || null,
        lat: pin.lat,
        lng: pin.lng,
      };
      if (editing) {
        const { error: err, count } = await supabase.from('schools').update(fields, { count: 'exact' }).eq('id', id!);
        if (err) throw err;
        if (count === 0) throw new Error('Only the person this site is with, their head or the CEO can change it.');
        toast('Site saved');
        navigate(`/sites/${id}`, { replace: true });
      } else {
        const { data, error: err } = await supabase
          .from('schools')
          .insert({ ...fields, owner_id: draft.owner_id || null })
          .select('id')
          .single();
        if (err) throw err;
        toast('Site added');
        navigate(`/sites/${(data as { id: string }).id}`, { replace: true });
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading />;

  return (
    <>
      <PageHeader title={editing ? 'Edit site' : 'Add a site'} back={editing ? `/sites/${id}` : params.get('lat') ? '/' : '/sites'} />
      {!editing && pin && params.get('lat') && (
        <p className="small muted -mt-1 mb-3">Pinned where you tapped. Add the name and details, then save.</p>
      )}
      <Card className="space-y-4">
        <Field label="Site name" required hint="Client name + place, e.g. Rahman villa, Payyanur">
          <input className={inputClass} value={draft.name} onChange={(e) => set('name', e.target.value)} autoFocus={!editing} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Site type">
            <select className={inputClass} value={draft.board} onChange={(e) => set('board', e.target.value)}>
              <option value="">Not sure</option>
              {SITE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Area (sq ft)">
            <input
              className={inputClass}
              inputMode="numeric"
              value={draft.students}
              onChange={(e) => set('students', e.target.value.replace(/\D/g, '').slice(0, 9))}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Town / district">
            <input className={inputClass} value={draft.district} onChange={(e) => set('district', e.target.value)} />
          </Field>
          <Field label="Client phone">
            <input className={inputClass} type="tel" value={draft.phone} onChange={(e) => set('phone', e.target.value)} />
          </Field>
        </div>
        <Field label="Address">
          <input className={inputClass} value={draft.address} onChange={(e) => set('address', e.target.value)} />
        </Field>
        {!editing && manager && (
          <Field label="Site is with">
            <select className={inputClass} value={draft.owner_id} onChange={(e) => set('owner_id', e.target.value)}>
              <option value="">Nobody yet</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id === me.id ? `${p.full_name} (me)` : p.full_name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </Card>

      <Card className="mt-3">
        <p className="field-label mb-2.5">
          Location on the map<span className="req"> *</span>
        </p>
        <PinPicker value={pin} onChange={setPin} />
        <p className="small muted mt-2.5">
          Check-ins within 200 m of this pin count as &quot;at the site&quot;.
        </p>
      </Card>

      {dupes && (
        <Card className="mt-3 space-y-2.5">
          <Notice tone="warning">This site may already be in FieldTrack:</Notice>
          <div className="list">
            {dupes.map((d) => (
              <Link key={d.id} to={`/sites/${d.id}`} className="row">
                <span className="row-body">
                  <span className="row-title block">{d.name}</span>
                  <span className="row-sub block">
                    {[d.district, d.owner_name ? `With ${d.owner_name}` : null, d.meters != null ? `${formatDistance(d.meters)} from your pin` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <span className="small font-bold" style={{ color: 'var(--warn)' }}>
                  {d.reason}
                </span>
              </Link>
            ))}
          </div>
          <Button variant="secondary" full busy={busy} onClick={() => void save(true)}>
            No, add it as a new site
          </Button>
        </Card>
      )}

      <div className="mt-3">
        <ErrorBox message={error} />
      </div>
      {!dupes && (
        <div className="sticky-cta">
          <Button full busy={busy} onClick={() => void save()}>
            {editing ? 'Save site' : 'Add site'}
          </Button>
        </div>
      )}
    </>
  );
}
