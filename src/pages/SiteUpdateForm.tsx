import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { one, rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { getPosition, type Position } from '../lib/geo';
import { compressImage, uploadPhotos } from '../lib/photos';
import { CHECKIN_RADIUS_M, SITE_STAGES, SITE_UPDATE_MAX_PHOTOS } from '../lib/config';
import type { SchoolHit, SiteStage } from '../lib/types';
import Icon from '../components/Icon';
import SchoolSearch, { SchoolRow } from '../components/SchoolSearch';
import { useNotifications } from '../components/NotificationBell';
import { Button, Card, ErrorBox, Field, Loading, PageHeader, Section, Tile, errorMessage, inputClass } from '../components/ui';

interface PickedSite {
  id: string;
  name: string;
  district: string | null;
}

interface Shot {
  blob: Blob;
  url: string;
}

export default function SiteUpdateForm() {
  const me = useMe();
  const navigate = useNavigate();
  const { toast } = useNotifications();
  const [params] = useSearchParams();
  const siteParam = params.get('site');

  const [site, setSite] = useState<PickedSite | null>(null);
  const [loadingSite, setLoadingSite] = useState(Boolean(siteParam));
  const [pos, setPos] = useState<Position | null>(null);
  const [nearby, setNearby] = useState<SchoolHit[]>([]);

  const [stage, setStage] = useState<SiteStage>('foundation');
  const [progress, setProgress] = useState(15);
  const [lastProgress, setLastProgress] = useState<number | null>(null);
  const [workers, setWorkers] = useState('');
  const [materials, setMaterials] = useState('');
  const [hasIssue, setHasIssue] = useState(false);
  const [issue, setIssue] = useState('');
  const [note, setNote] = useState('');
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const origin = useMemo(() => (pos ? { lat: pos.lat, lng: pos.lng } : null), [pos]);

  // GPS is optional here: it stamps the update and finds nearby sites.
  useEffect(() => {
    let alive = true;
    getPosition()
      .then(async (p) => {
        if (!alive) return;
        setPos(p);
        if (!siteParam) {
          const { data } = await supabase.rpc('nearby_schools', { p_lat: p.lat, p_lng: p.lng, p_limit: 8 });
          if (alive) setNearby(rows<SchoolHit>(data));
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [siteParam]);

  useEffect(() => {
    if (!siteParam) return;
    void supabase
      .from('schools')
      .select('id, name, district')
      .eq('id', siteParam)
      .maybeSingle()
      .then(({ data }) => {
        setSite(one<PickedSite>(data));
        setLoadingSite(false);
      });
  }, [siteParam]);

  // Start from the site's last update, so staff only change what moved.
  useEffect(() => {
    if (!site) return;
    void supabase
      .from('site_updates')
      .select('stage, progress, workers')
      .eq('site_id', site.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        const last = one<{ stage: SiteStage; progress: number; workers: number | null }>(data);
        if (!last) return;
        setStage(last.stage);
        setProgress(last.progress);
        setLastProgress(last.progress);
        if (last.workers != null) setWorkers(String(last.workers));
      });
  }, [site]);

  useEffect(() => () => shots.forEach((s) => URL.revokeObjectURL(s.url)), [shots]);

  async function onPhotos(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const room = SITE_UPDATE_MAX_PHOTOS - shots.length;
    if (!files.length || room <= 0) return;
    try {
      const added: Shot[] = [];
      for (const f of files.slice(0, room)) {
        const blob = await compressImage(f);
        added.push({ blob, url: URL.createObjectURL(blob) });
      }
      setShots((prev) => [...prev, ...added]);
      setError(null);
    } catch {
      setError('Could not read one of the photos. Try taking it again.');
    }
  }

  function removeShot(i: number) {
    setShots((prev) => {
      URL.revokeObjectURL(prev[i].url);
      return prev.filter((_, j) => j !== i);
    });
  }

  function pickStage(s: SiteStage) {
    setStage(s);
    const typical = SITE_STAGES.find((x) => x.value === s)?.typical ?? progress;
    setProgress((p) => Math.max(p, typical));
  }

  async function submit() {
    if (!site) return;
    if (!shots.length) {
      setError('Add at least one photo of the work.');
      return;
    }
    if (hasIssue && issue.trim().length < 3) {
      setError('Describe the issue, or switch it off.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const photos = await uploadPhotos(
        me.id,
        shots.map((s) => s.blob),
      );
      const { error: err } = await supabase.from('site_updates').insert({
        site_id: site.id,
        staff_id: me.id,
        stage,
        progress,
        workers: workers ? Number(workers) : null,
        materials: materials.trim() || null,
        issue: hasIssue ? issue.trim() : null,
        note: note.trim() || null,
        photos,
        lat: pos?.lat ?? null,
        lng: pos?.lng ?? null,
      });
      if (err) throw err;
      toast(hasIssue ? 'Update sent · the issue was flagged to the CEO' : 'Site update sent');
      navigate(`/sites/${site.id}`, { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (loadingSite) return <Loading />;

  if (!site) {
    return (
      <>
        <PageHeader title="Site update" back="/" />
        <Card className="flex items-center gap-3">
          <Tile icon="school" tone="brand" />
          <p className="font-bold">Which site are you updating?</p>
        </Card>
        {nearby.length > 0 && (
          <Section title="Sites near you">
            <div className="rise grid gap-2.5">
              {nearby.map((s) => (
                <SchoolRow
                  key={s.id}
                  school={s}
                  asCard
                  here={s.meters != null && s.meters <= CHECKIN_RADIUS_M}
                  onPick={() => setSite({ id: s.id, name: s.name, district: s.district })}
                  style={{ margin: 0 }}
                />
              ))}
            </div>
          </Section>
        )}
        <Section title="Search">
          <SchoolSearch origin={origin} onPick={(s) => setSite({ id: s.id, name: s.name, district: s.district })} />
        </Section>
        <p className="small muted mt-4">New site? Check in there first; that adds it with its location.</p>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Site update"
        actions={
          !siteParam ? (
            <Button variant="ghost" size="sm" onClick={() => setSite(null)}>
              Change
            </Button>
          ) : undefined
        }
        back={siteParam ? `/sites/${site.id}` : undefined}
      />
      <div className="card flex items-center gap-3">
        <Tile icon="school" tone="brand" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{site.name}</p>
          <p className="small muted">{site.district || 'Construction site'}</p>
        </div>
      </div>

      <div className="card mt-3 space-y-5">
        <Field label="Stage" group required>
          <div className="chips">
            {SITE_STAGES.map((s) => (
              <button key={s.value} type="button" className="pick" aria-pressed={stage === s.value} onClick={() => pickStage(s.value)}>
                {stage === s.value && <Icon name="check" className="h-4 w-4" />}
                {s.label}
              </button>
            ))}
          </div>
        </Field>

        <Field label={`Work done: ${progress}%`} hint={lastProgress != null ? `Last update: ${lastProgress}%` : undefined}>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={progress}
            onChange={(e) => setProgress(Number(e.target.value))}
            className="range"
            aria-label="Percent of the work done"
          />
        </Field>

        <div className="field">
          <span className="field-label">
            Photos of the work<span className="req"> *</span>
            <span className="muted"> · up to {SITE_UPDATE_MAX_PHOTOS}</span>
          </span>
          <div className="photo-grid">
            {shots.map((s, i) => (
              <span key={s.url} className="photo-thumb">
                <img src={s.url} alt={`Site photo ${i + 1}`} />
                <button type="button" onClick={() => removeShot(i)} aria-label={`Remove photo ${i + 1}`}>
                  <Icon name="x" className="h-4 w-4" />
                </button>
              </span>
            ))}
            {shots.length < SITE_UPDATE_MAX_PHOTOS && (
              <label className="photo-add">
                <Icon name="camera" className="h-6 w-6" />
                <span>{shots.length ? 'Add more' : 'Take photos'}</span>
                <input type="file" accept="image/*" capture="environment" multiple className="sr-only" onChange={(e) => void onPhotos(e)} />
              </label>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Workers on site today">
            <input
              className={inputClass}
              inputMode="numeric"
              value={workers}
              onChange={(e) => setWorkers(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </Field>
          <Field label="Materials needed" hint="Optional">
            <input
              className={inputClass}
              value={materials}
              onChange={(e) => setMaterials(e.target.value)}
              placeholder="e.g. 50 bags cement"
            />
          </Field>
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-bold">Any issue or delay?</p>
              <p className="small muted">The CEO is alerted straight away.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={hasIssue}
              className="switch"
              aria-label="There is an issue"
              onClick={() => setHasIssue((v) => !v)}
            />
          </div>
          {hasIssue && (
            <textarea
              className={`${inputClass} mt-3`}
              rows={3}
              value={issue}
              onChange={(e) => setIssue(e.target.value)}
              placeholder="What is wrong, and what is needed to fix it"
              autoFocus
            />
          )}
        </div>

        <Field label="Note" hint="Optional">
          <textarea
            className={inputClass}
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Anything else from today"
          />
        </Field>
        <ErrorBox message={error} />
      </div>

      <div className="sticky-cta">
        <Button full busy={busy} onClick={() => void submit()}>
          <Icon name="check" />
          Send update
        </Button>
      </div>
    </>
  );
}
