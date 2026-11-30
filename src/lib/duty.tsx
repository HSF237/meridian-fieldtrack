import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import { geoErrorMessage, getPosition } from './geo';
import { LIVE_REPORT_EVERY_MS } from './config';
import { inWorkHours, insideWorkArea } from './workArea';
import { isNativeApp } from './native';

export type Zone = 'inside' | 'outside' | 'off_hours' | 'weak_gps';

/** Fixes rougher than this (laptop Wi-Fi, mobile tower) are ignored: they cannot tell inside from outside. */
export const MAX_ACCURACY_M = 500;

interface DutyValue {
  /** null while loading the saved state. */
  onDuty: boolean | null;
  since: string | null;
  lastSent: Date | null;
  busy: boolean;
  error: string | null;
  /** Where the last fix was: inside the work area, outside it, or outside work hours. */
  zone: Zone | null;
  /** Inside the Android app, the background service tracks instead. */
  native: boolean;
  start: () => Promise<void>;
  stop: () => Promise<void>;
}

const DutyContext = createContext<DutyValue>({
  onDuty: null,
  since: null,
  lastSent: null,
  busy: false,
  error: null,
  zone: null,
  native: false,
  start: async () => {},
  stop: async () => {},
});

export const useDuty = () => useContext(DutyContext);

/**
 * Live location while on duty. A web app can only read GPS while it is open on screen,
 * so the location is sent about once a minute while the app is open, and again as soon
 * as it comes back to the screen. The CEO's live map shows "last seen" for the gaps.
 */
export function DutyProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [onDuty, setOnDuty] = useState<boolean | null>(null);
  const [since, setSince] = useState<string | null>(null);
  const [lastSent, setLastSent] = useState<Date | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zone, setZone] = useState<Zone | null>(null);
  const native = isNativeApp();
  const watchId = useRef<number | null>(null);
  const latest = useRef<GeolocationPosition | null>(null);
  const sentAt = useRef(0);

  const send = useCallback(async (force = false) => {
    const p = latest.current;
    if (!p) return;
    if (!force && Date.now() - sentAt.current < LIVE_REPORT_EVERY_MS) return;
    sentAt.current = Date.now();
    if (!inWorkHours()) {
      setZone('off_hours');
      return;
    }
    if (p.coords.accuracy > MAX_ACCURACY_M) {
      setZone('weak_gps');
      return;
    }
    // Outside Kannur + Kasaragod the coordinates never leave the phone.
    const inside = insideWorkArea(p.coords.latitude, p.coords.longitude);
    setZone(inside ? 'inside' : 'outside');
    const { data, error: err } = await supabase.rpc('report_location', {
      p_lat: inside ? p.coords.latitude : null,
      p_lng: inside ? p.coords.longitude : null,
      p_accuracy: inside ? Math.round(p.coords.accuracy) : null,
    });
    if (err) {
      setError(err.message);
      return;
    }
    if (data === false) {
      // Duty was closed elsewhere (another phone, or the 9 pm sign-off).
      setOnDuty(false);
      setSince(null);
      return;
    }
    setError(null);
    setLastSent(new Date());
  }, []);

  const stopWatching = useCallback(() => {
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
  }, []);

  const startWatching = useCallback(() => {
    if (watchId.current != null || !('geolocation' in navigator)) return;
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        latest.current = p;
        void send();
      },
      (err) => setError(geoErrorMessage(err)),
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 30000 },
    );
  }, [send]);

  // Pick up where we left off: if this person is on duty, resume tracking.
  useEffect(() => {
    let alive = true;
    void supabase
      .from('staff_locations')
      .select('on_duty, duty_started_at')
      .eq('staff_id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        const row = data as { on_duty: boolean; duty_started_at: string | null } | null;
        setOnDuty(Boolean(row?.on_duty));
        setSince(row?.on_duty ? row.duty_started_at : null);
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!onDuty || native) {
      stopWatching();
      return;
    }
    startWatching();
    // Heartbeat: some phones only report a position when it changes.
    const timer = setInterval(() => void send(), LIVE_REPORT_EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void send(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      stopWatching();
    };
  }, [onDuty, native, send, startWatching, stopWatching]);

  const start = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const p = await getPosition();
      const usable = p.accuracy <= MAX_ACCURACY_M;
      const inside = usable && insideWorkArea(p.lat, p.lng);
      setZone(!inWorkHours() ? 'off_hours' : !usable ? 'weak_gps' : inside ? 'inside' : 'outside');
      const { error: err } = await supabase.rpc('set_duty', {
        p_on: true,
        p_lat: inside ? p.lat : null,
        p_lng: inside ? p.lng : null,
        p_accuracy: inside ? Math.round(p.accuracy) : null,
      });
      if (err) throw err;
      // A good fix outside the area: mark "outside" without sending where.
      if (usable && !inside && inWorkHours()) await supabase.rpc('report_location', { p_lat: null, p_lng: null, p_accuracy: null });
      sentAt.current = Date.now();
      setLastSent(new Date());
      setSince(new Date().toISOString());
      setOnDuty(true);
    } catch (e) {
      setError(typeof (e as { code?: unknown } | null)?.code === 'number' ? geoErrorMessage(e) : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);

  const stop = useCallback(async () => {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc('set_duty', { p_on: false });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    setOnDuty(false);
    setSince(null);
    latest.current = null;
  }, []);

  return (
    <DutyContext.Provider value={{ onDuty, since, lastSent, busy, error, zone, native, start, stop }}>{children}</DutyContext.Provider>
  );
}
