import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && anonKey);

/**
 * The test page (/devices) shows the app in three frames named "fieldtrack-device-1" and so on.
 * Each keeps its own sign-in, so one browser can be the CEO and two staff at once. "/?device=2"
 * does the same in a normal tab. The frame or tab name survives the app's own navigation, where
 * a query string would not.
 */
function deviceSlot(): string | null {
  const fromUrl = new URLSearchParams(window.location.search).get('device');
  if (fromUrl && /^[1-9]$/.test(fromUrl)) window.name = `fieldtrack-device-${fromUrl}`;
  return /^fieldtrack-device-([1-9])$/.exec(window.name)?.[1] ?? null;
}

const slot = deviceSlot();

export const supabase = createClient(url || 'http://localhost:54321', anonKey || 'missing-key', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    ...(slot ? { storageKey: `fieldtrack-device-${slot}-auth` } : {}),
  },
});

/** Supabase rows come back untyped; these name the shape that was selected. */
export function rows<T>(data: unknown): T[] {
  return (Array.isArray(data) ? data : []) as T[];
}

export function one<T>(data: unknown): T | null {
  return (data ?? null) as T | null;
}
