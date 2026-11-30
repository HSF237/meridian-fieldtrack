import { useEffect, useState, type CSSProperties } from 'react';
import { rows, supabase } from '../lib/supabase';
import { distanceM, formatDistance } from '../lib/geo';
import type { SchoolHit } from '../lib/types';
import { Chip } from './Badges';
import { SearchInput, Spinner, Tile } from './ui';

export interface RawSchool {
  id: string;
  name: string;
  district: string | null;
  owner_id: string | null;
  lat: number | null;
  lng: number | null;
  owner: { full_name: string } | null;
}

export function toSchoolHit(s: RawSchool, origin?: { lat: number; lng: number } | null): SchoolHit {
  return {
    id: s.id,
    name: s.name,
    district: s.district,
    owner_id: s.owner_id,
    owner_name: s.owner?.full_name ?? null,
    meters: origin && s.lat != null && s.lng != null ? distanceM(origin, { lat: s.lat, lng: s.lng }) : null,
  };
}

export const SCHOOL_SELECT = 'id, name, district, owner_id, lat, lng, owner:profiles!schools_owner_id_fkey(full_name)';

export function SchoolRow({
  school,
  onPick,
  here,
  asCard,
  style,
}: {
  school: SchoolHit;
  onPick: () => void;
  /** Within check-in range of this school. */
  here?: boolean;
  /** Render as its own card (the nearby list) instead of a row inside a list. */
  asCard?: boolean;
  style?: CSSProperties;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      style={style}
      className={`row ${asCard ? 'card' : ''} ${asCard && here ? 'here' : ''}`}
    >
      <Tile icon="school" tone={here ? 'good' : 'plain'} />
      <span className="row-body">
        <span className="row-title block">{school.name}</span>
        <span className="row-sub block">
          {[school.district, school.owner_name ? `With ${school.owner_name}` : 'No owner yet'].filter(Boolean).join(' · ')}
        </span>
      </span>
      {here ? (
        <Chip tone="good" dot>
          You&apos;re here
        </Chip>
      ) : (
        school.meters != null && <span className="small muted font-bold">{formatDistance(school.meters)}</span>
      )}
    </button>
  );
}

export default function SchoolSearch({
  origin,
  onPick,
  placeholder = 'Search schools by name',
}: {
  origin?: { lat: number; lng: number } | null;
  onPick: (school: SchoolHit) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SchoolHit[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setHits([]);
      setBusy(false);
      return;
    }
    let cancelled = false;
    setBusy(true);
    const timer = setTimeout(async () => {
      const { data } = await supabase.from('schools').select(SCHOOL_SELECT).ilike('name', `%${term}%`).order('name').limit(12);
      if (cancelled) return;
      setHits(rows<RawSchool>(data).map((s) => toSchoolHit(s, origin)));
      setBusy(false);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, origin]);

  return (
    <div>
      <div className="relative">
        <SearchInput value={query} onChange={setQuery} placeholder={placeholder} />
        {busy && (
          <span className="absolute right-4 top-4 text-slate-400">
            <Spinner small />
          </span>
        )}
      </div>
      {query.trim().length >= 2 && !busy && (
        <div className="list mt-2">
          {hits.length === 0 ? (
            <p className="small muted px-4 py-3">No school matches “{query.trim()}”.</p>
          ) : (
            hits.map((s) => <SchoolRow key={s.id} school={s} onPick={() => onPick(s)} />)
          )}
        </div>
      )}
    </div>
  );
}
