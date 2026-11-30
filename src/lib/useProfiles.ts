import { useEffect, useState } from 'react';
import { rows, supabase } from './supabase';
import { isAdminRole } from './format';
import type { Profile } from './types';

let cache: Profile[] | null = null;

async function loadProfiles(): Promise<Profile[]> {
  const { data } = await supabase.from('profiles').select('*').order('full_name');
  cache = rows<Profile>(data);
  return cache;
}

/** Everyone on the team (names and roles are visible to all signed-in staff). */
export function useProfiles(): Profile[] {
  const [list, setList] = useState<Profile[]>(cache ?? []);
  useEffect(() => {
    let alive = true;
    if (!cache) {
      void loadProfiles().then((p) => {
        if (alive) setList(p);
      });
    }
    return () => {
      alive = false;
    };
  }, []);
  return list;
}

export function invalidateProfiles(): void {
  cache = null;
}

/** The people whose work `me` manages: everyone for CEO/admin, own team for a head, self for staff. */
export function teamOf(me: Profile, all: Profile[]): Profile[] {
  if (isAdminRole(me.role)) return all.filter((p) => p.active);
  return all.filter((p) => p.active && (p.id === me.id || p.head_id === me.id));
}
