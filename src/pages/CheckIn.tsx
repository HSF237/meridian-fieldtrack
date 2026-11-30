import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { formatDistance, geoErrorMessage, getPosition, type Position } from '../lib/geo';
import { compressImage } from '../lib/image';
import { CHECKIN_PHOTO_REQUIRED, CHECKIN_RADIUS_M, SITE_TYPES } from '../lib/config';
import { isManagerRole } from '../lib/format';
import type { DuplicateSchool, SchoolHit } from '../lib/types';
import { Chip } from '../components/Badges';
import Icon from '../components/Icon';
import { rise } from '../components/Motion';
import SchoolSearch, { SchoolRow } from '../components/SchoolSearch';
import {
  Button,
  Card,
  ErrorBox,
  Field,
  LinkButton,
  Notice,
  PageHeader,
  Section,
  Tile,
  errorMessage,
  inputClass,
} from '../components/ui';

type Step = 'locate' | 'pick' | 'add' | 'confirm' | 'done';

interface NewSchool {
  name: string;
  board: string;
  students: string;
  district: string;
  address: string;
  phone: string;
}

const EMPTY_SCHOOL: NewSchool = { name: '', board: '', students: '', district: '', address: '', phone: '' };

interface Result {
  schoolId: string;
  schoolName: string;
  meters: number | null;
  verified: boolean | null;
  canMarkLead: boolean;
}

function Progress({ step }: { step: 1 | 2 | 3 }) {
  return (
    <div className="progress" aria-label={`Step ${step} of 3`}>
      {[1, 2, 3].map((n) => (
        <span key={n} className={n <= step ? 'on' : ''} />
      ))}
    </div>
  );
}

export default function CheckIn() {
  const me = useMe();
  const navigate = useNavigate();
  const manager = isManagerRole(me.role);

  const [step, setStep] = useState<Step>('locate');
  const [pos, setPos] = useState<Position | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [nearby, setNearby] = useState<SchoolHit[]>([]);
  const [school, setSchool] = useState<SchoolHit | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [draft, setDraft] = useState<NewSchool>(EMPTY_SCHOOL);
  const [dupes, setDupes] = useState<DuplicateSchool[] | null>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const origin = useMemo(() => (pos ? { lat: pos.lat, lng: pos.lng } : null), [pos]);

  const locate = useCallback(async () => {
    setGeoError(null);
    setStep('locate');
    try {
      const p = await getPosition();
      setPos(p);
      const { data, error: err } = await supabase.rpc('nearby_schools', { p_lat: p.lat, p_lng: p.lng, p_limit: 15 });
      if (err) throw err;
      setNearby(rows<SchoolHit>(data));
      setStep('pick');
    } catch (e) {
      setGeoError(typeof (e as { code?: unknown } | null)?.code === 'number' ? geoErrorMessage(e) : errorMessage(e));
    }
  }, []);

  useEffect(() => {
    void locate();
  }, [locate]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function pickSchool(s: SchoolHit) {
    setSchool(s);
    setIsNew(false);
    setDupes(null);
    setError(null);
    setStep('confirm');
  }

  function acceptNewSchool() {
    setDupes(null);
    setSchool({
      id: '',
      name: draft.name.trim(),
      district: draft.district.trim() || null,
      owner_id: me.id,
      owner_name: me.full_name,
      meters: 0,
    });
    setIsNew(true);
    setStep('confirm');
  }

  async function continueNewSchool() {
    if (draft.name.trim().length < 2) {
      setError('Enter the site name.');
      return;
    }
    setBusy(true);
    setError(null);
    const { data, error: err } = await supabase.rpc('find_duplicate_schools', {
      p_name: draft.name.trim(),
      p_lat: pos?.lat ?? null,
      p_lng: pos?.lng ?? null,
      p_phone: draft.phone.trim() || null,
    });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    const found = rows<DuplicateSchool>(data);
    if (found.length) setDupes(found);
    else acceptNewSchool();
  }

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const blob = await compressImage(file);
      setPhoto(blob);
      setPreview(URL.createObjectURL(blob));
      setError(null);
    } catch {
      setError('Could not read that photo. Try taking it again.');
    }
  }

  async function submit() {
    if (!pos || !school) return;
    if (CHECKIN_PHOTO_REQUIRED && !photo) {
      setError('Take a photo of the site or the visiting card first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let schoolId = school.id;
      if (isNew) {
        const { data, error: err } = await supabase
          .from('schools')
          .insert({
            name: draft.name.trim(),
            board: draft.board || null,
            students: draft.students ? Number(draft.students) : null,
            district: draft.district.trim() || null,
            address: draft.address.trim() || null,
            phone: draft.phone.trim() || null,
            lat: pos.lat,
            lng: pos.lng,
            owner_id: me.id,
          })
          .select('id')
          .single();
        if (err) throw err;
        schoolId = (data as { id: string }).id;
      }

      let photoPath: string | null = null;
      if (photo) {
        photoPath = `${me.id}/${crypto.randomUUID()}.jpg`;
        const { error: err } = await supabase.storage
          .from('visit-photos')
          .upload(photoPath, photo, { contentType: 'image/jpeg', upsert: false });
        if (err) throw err;
      }

      const { data: visit, error: err } = await supabase
        .from('visits')
        .insert({
          staff_id: me.id,
          school_id: schoolId,
          lat: pos.lat,
          lng: pos.lng,
          accuracy_m: Math.round(pos.accuracy),
          photo_path: photoPath,
          note: note.trim() || null,
        })
        .select('distance_m, verified')
        .single();
      if (err) throw err;
      const v = visit as { distance_m: number | null; verified: boolean | null };
      setResult({
        schoolId,
        schoolName: school.name,
        meters: v.distance_m,
        verified: v.verified,
        canMarkLead: isNew || !school.owner_id || school.owner_id === me.id || manager,
      });
      setStep('done');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  // ---------- Screens ----------
  if (step === 'locate') {
    return (
      <>
        <PageHeader title="Check in" back="/" />
        <Progress step={1} />
        <Card className="flex items-center gap-3.5">
          {geoError ? (
            <>
              <Tile icon="alert" tone="warn" className="lg" />
              <div className="min-w-0 flex-1">
                <p className="font-bold">Can&apos;t find your location</p>
                <p className="small muted mt-0.5">{geoError}</p>
              </div>
            </>
          ) : (
            <>
              <span className="radar">
                <Icon name="target" className="h-[22px] w-[22px]" />
              </span>
              <div>
                <p className="font-bold">Finding your location…</p>
                <p className="small muted mt-0.5">Stepping outside gives the best GPS fix.</p>
              </div>
            </>
          )}
        </Card>
        {geoError && (
          <Button full className="mt-3" onClick={() => void locate()}>
            Try again
          </Button>
        )}
      </>
    );
  }

  if (step === 'done' && result) {
    return (
      <>
        <PageHeader title="Checked in" />
        <Progress step={3} />
        <Card className="text-center" style={{ padding: '28px 20px' }}>
          <div className="tick-wrap">
            <svg className="tick" viewBox="0 0 96 96" aria-hidden="true">
              <circle cx="48" cy="48" r="44" />
              <path d="M30 50l12 12 24-26" />
            </svg>
          </div>
          <h3 className="mt-3.5" style={{ fontFamily: 'var(--display)', fontSize: 24 }}>
            You&apos;re checked in
          </h3>
          <p className="muted mt-1.5">{result.schoolName}</p>
          <div className="mt-3">
            {result.verified === true && (
              <Chip tone="good" dot>
                {formatDistance(result.meters)} from the site · Verified
              </Chip>
            )}
            {result.verified === false && (
              <Chip tone="warn" dot>
                {formatDistance(result.meters)} away · Far from the site
              </Chip>
            )}
            {result.verified === null && (
              <Chip tone="brand" dot>
                Site location saved
              </Chip>
            )}
          </div>
          <p className="small muted mt-3.5">Your head sees this in the live feed now.</p>
          <div className="mt-6 grid gap-2.5">
            <Button full onClick={() => navigate(`/updates/new?site=${result.schoolId}`)}>
              <Icon name="camera" />
              Post a site update
            </Button>
            {result.canMarkLead && (
              <Button full variant="secondary" onClick={() => navigate(`/leads/new?school=${result.schoolId}`)}>
                <Icon name="plus" />
                Mark a lead
              </Button>
            )}
            <LinkButton to="/" variant="secondary" full>
              Back to home
            </LinkButton>
          </div>
        </Card>
      </>
    );
  }

  const accuracyLabel = pos ? `±${Math.round(pos.accuracy)} m` : '';

  if (step === 'add') {
    return (
      <>
        <PageHeader
          title="Add a site"
          actions={
            <Button variant="ghost" size="sm" onClick={() => setStep('pick')}>
              Cancel
            </Button>
          }
        />
        <Progress step={1} />
        <Card className="space-y-4">
          <Field label="Site name" required hint="Client name + place, e.g. Rahman villa, Payyanur">
            <input className={inputClass} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Site type">
              <select className={inputClass} value={draft.board} onChange={(e) => setDraft({ ...draft, board: e.target.value })}>
                <option value="">Not sure</option>
                {SITE_TYPES.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Plot / built area (sq ft)">
              <input
                className={inputClass}
                inputMode="numeric"
                value={draft.students}
                onChange={(e) => setDraft({ ...draft, students: e.target.value.replace(/\D/g, '') })}
              />
            </Field>
          </div>
          <Field label="District or town">
            <input className={inputClass} value={draft.district} onChange={(e) => setDraft({ ...draft, district: e.target.value })} />
          </Field>
          <Field label="Address">
            <input className={inputClass} value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
          </Field>
          <Field label="Client phone">
            <input className={inputClass} type="tel" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
          </Field>
          <p className="small muted">The site&apos;s location is set to where you are standing ({accuracyLabel}).</p>

          {dupes && (
            <div className="space-y-2.5">
              <Notice tone="warning">This site may already be in FieldTrack. Is it one of these?</Notice>
              <div className="list">
                {dupes.map((d) => {
                  const hit: SchoolHit = {
                    id: d.id,
                    name: d.name,
                    district: d.district,
                    owner_id: d.owner_id,
                    owner_name: d.owner_name,
                    meters: d.meters,
                  };
                  return (
                    <div key={d.id}>
                      <SchoolRow school={hit} onPick={() => pickSchool(hit)} />
                      <p className="small px-4 pb-2.5 font-bold" style={{ color: 'var(--warn)' }}>
                        {d.reason}
                      </p>
                    </div>
                  );
                })}
              </div>
              <Button variant="secondary" full onClick={acceptNewSchool}>
                No, it is a different site
              </Button>
            </div>
          )}

          <ErrorBox message={error} />
          {!dupes && (
            <Button full busy={busy} onClick={() => void continueNewSchool()}>
              Continue
            </Button>
          )}
        </Card>
      </>
    );
  }

  if (step === 'confirm' && school) {
    const far = school.meters != null && school.meters > CHECKIN_RADIUS_M;
    const ownedByOther = !isNew && Boolean(school.owner_id) && school.owner_id !== me.id;
    return (
      <>
        <PageHeader
          title="Check in"
          actions={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setStep(isNew ? 'add' : 'pick');
                setError(null);
              }}
            >
              {isNew ? 'Edit site' : 'Change'}
            </Button>
          }
        />
        <Progress step={2} />
        <div className="rise">
          <div className="card flex items-center gap-3" style={rise(0)}>
            <Tile icon="school" tone="brand" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{school.name}</p>
              <p className="small muted">
                {isNew ? 'New site' : school.district || ''}
                {!isNew && school.meters != null ? ` · ${formatDistance(school.meters)} away` : ''}
              </p>
            </div>
            {!isNew &&
              (far ? (
                <Chip tone="warn" dot>
                  Far
                </Chip>
              ) : (
                <Chip tone="good" dot>
                  At the site
                </Chip>
              ))}
          </div>

          {far && (
            <div className="mt-3" style={rise(1)}>
              <Notice tone="warning">
                You are {formatDistance(school.meters)} from this school&apos;s saved location. You can still check in; it
                will show as far from the school.
              </Notice>
            </div>
          )}
          {ownedByOther && (
            <div className="mt-3" style={rise(1)}>
              <Notice>
                This site is with {school.owner_name || 'another staff member'}. Your visit is logged; to work it as a
                lead, ask your head to reassign it.
              </Notice>
            </div>
          )}

          <div className="card mt-3 space-y-4" style={rise(2)}>
            <div className="field">
              <span className="field-label">
                {CHECKIN_PHOTO_REQUIRED ? 'Photo of the site or visiting card' : 'Photo (optional)'}
                {CHECKIN_PHOTO_REQUIRED && <span className="req"> *</span>}
              </span>
              <label className="block">
                {preview ? (
                  <span className="photo-taken">
                    <img src={preview} alt="Visit photo" />
                    <span>Tap to retake</span>
                  </span>
                ) : (
                  <span className="photo">
                    <Icon name="camera" className="h-7 w-7" />
                    Take a photo
                    <span className="small font-semibold">Opens the camera</span>
                  </span>
                )}
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void onPhoto(e)} />
              </label>
            </div>
            <Field label="Note" hint="Optional">
              <textarea
                className={inputClass}
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Who you met, what you saw on site"
              />
            </Field>
            <ErrorBox message={error} />
          </div>
        </div>
        <div className="sticky-cta">
          <Button full busy={busy} className={CHECKIN_PHOTO_REQUIRED && !photo ? 'opacity-60' : ''} onClick={() => void submit()}>
            <Icon name="pin" />
            Check in here
          </Button>
        </div>
      </>
    );
  }

  // step === 'pick'
  const roughFix = Boolean(pos && pos.accuracy > 100);
  return (
    <>
      <PageHeader title="Check in" back="/" />
      <Progress step={1} />
      <Card className="flex items-center gap-3.5">
        <span className="radar">
          <Icon name="target" className="h-[22px] w-[22px]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold">{roughFix ? 'GPS is rough right now' : 'Location found'}</p>
          <p className="small muted">
            Accurate to {accuracyLabel}
            {roughFix ? ' · step outside, then refresh' : ''}
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={() => void locate()} aria-label="Refresh location">
          <Icon name="refresh" className="h-[18px] w-[18px]" />
        </button>
      </Card>

      <Section title="Sites near you">
        {nearby.length === 0 ? (
          <p className="card small muted">No saved sites nearby yet. Add this one below.</p>
        ) : (
          <div className="rise grid gap-2.5">
            {nearby.map((s, i) => (
              <SchoolRow
                key={s.id}
                school={s}
                asCard
                here={s.meters != null && s.meters <= CHECKIN_RADIUS_M}
                onPick={() => pickSchool(s)}
                style={{ ...rise(i), margin: 0 }}
              />
            ))}
          </div>
        )}
      </Section>

      <Section title="Or search">
        <SchoolSearch origin={origin} onPick={pickSchool} placeholder="Search all sites" />
      </Section>

      <button
        type="button"
        className="add-dashed"
        onClick={() => {
          setDraft(EMPTY_SCHOOL);
          setDupes(null);
          setError(null);
          setStep('add');
        }}
      >
        <Icon name="plus" />
        Add a new site here
      </button>
    </>
  );
}
