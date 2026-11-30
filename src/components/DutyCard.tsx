import { useCallback, useEffect, useState } from 'react';
import { useMe } from '../auth/AuthProvider';
import { useDuty } from '../lib/duty';
import { formatTime, timeAgo } from '../lib/format';
import { Tracker, ensureDeviceRegistered, trackerReady, type TrackerStatus } from '../lib/native';
import { WORK_AREA_NAME, WORK_HOURS_LABEL } from '../lib/workArea';
import Icon from './Icon';
import { Button, ErrorBox } from './ui';

const RULE = `Shared only ${WORK_HOURS_LABEL}, inside ${WORK_AREA_NAME}.`;

/** Android app: tracking runs by itself 9–6 Mon–Sat once these permissions are on. */
function AppTracker({ style }: { style?: React.CSSProperties }) {
  const me = useMe();
  const [st, setSt] = useState<TrackerStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setSt(await ensureDeviceRegistered(me.id, me.full_name));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [me.id, me.full_name]);

  useEffect(() => {
    void refresh();
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVisible);
    const t = setInterval(() => void refresh(), 30000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(t);
    };
  }, [refresh]);

  async function act(fn: () => Promise<unknown>) {
    setError(null);
    try {
      const r = await fn();
      if (r && typeof r === 'object' && 'registered' in r) setSt(r as TrackerStatus);
      else setTimeout(() => void refresh(), 800);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!st) return null;
  const ready = trackerReady(st);
  const steps: { done: boolean; label: string; hint: string; action: () => void; button: string }[] = [
    {
      done: st.location === 'granted',
      label: 'Allow location',
      hint: 'Tap Allow, then choose "While using the app".',
      action: () => void act(() => Tracker.requestLocation()),
      button: 'Allow',
    },
    {
      done: st.background === 'granted',
      label: 'Location "Allow all the time"',
      hint: 'In the screen that opens, pick "Allow all the time".',
      action: () => void act(() => Tracker.requestBackground()),
      button: 'Open',
    },
    {
      done: st.notifications === 'granted',
      label: 'Allow notifications',
      hint: 'Android needs this to show that location is being shared.',
      action: () => void act(() => Tracker.requestNotifications()),
      button: 'Allow',
    },
    {
      done: st.exactAlarms,
      label: 'Start exactly at 9 am',
      hint: 'Turn on "Allow setting alarms and reminders".',
      action: () => void act(() => Tracker.openExactAlarmSettings()),
      button: 'Open',
    },
    {
      done: st.batteryUnrestricted,
      label: 'No battery limits',
      hint: 'Choose "Allow" / "Unrestricted" so Android does not stop it.',
      action: () => void act(() => Tracker.openBatterySettings()),
      button: 'Open',
    },
  ];

  const sending = st.running && st.lastResult === 'ok';
  const headline = !ready
    ? 'Finish setting up location'
    : !st.inWorkHours
      ? 'Location sharing is off now'
      : st.lastResult === 'outside'
        ? `Outside ${WORK_AREA_NAME}`
        : sending
          ? 'Sharing your location'
          : 'Starting location sharing…';
  const sub = !ready
    ? 'A few one-time steps so it can run by itself.'
    : !st.inWorkHours
      ? `Starts by itself at 9 am (${WORK_HOURS_LABEL}).`
      : st.lastResult === 'outside'
        ? 'Paused · nothing is shared until you are back.'
        : st.lastSentAt
          ? `Automatic · sent ${timeAgo(new Date(st.lastSentAt).toISOString())}`
          : 'Automatic until 6 pm.';

  return (
    <div className={`card duty ${ready && st.inWorkHours && sending ? 'on' : ''}`} style={style}>
      <div className="flex items-center gap-3">
        <span className={`duty-dot ${ready && st.inWorkHours && sending ? 'on' : ''}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{headline}</p>
          <p className="small muted">{sub}</p>
        </div>
      </div>
      {!ready || steps.some((s) => !s.done) ? (
        <div className="setup-steps mt-3">
          {steps.map((s, i) => (
            <div key={s.label} className={`setup-step ${s.done ? 'done' : ''}`}>
              <span className="num">{s.done ? <Icon name="check" className="h-4 w-4" /> : i + 1}</span>
              <span className="min-w-0 flex-1">
                <b>{s.label}</b>
                {!s.done && <small>{s.hint}</small>}
              </span>
              {!s.done && (
                <Button size="sm" variant={i === steps.findIndex((x) => !x.done) ? 'primary' : 'secondary'} onClick={s.action}>
                  {s.button}
                </Button>
              )}
            </div>
          ))}
        </div>
      ) : null}
      <p className="small muted mt-2.5">{RULE}</p>
      {error && (
        <div className="mt-2.5">
          <ErrorBox message={error} />
        </div>
      )}
    </div>
  );
}

/** Browser: start / end the working day by hand. While on duty and the app is open, the live map shows this phone. */
export default function DutyCard({ style }: { style?: React.CSSProperties }) {
  const { onDuty, since, lastSent, busy, error, zone, native, start, stop } = useDuty();
  if (native) return <AppTracker style={style} />;
  if (onDuty === null) return null;

  const paused = onDuty && (zone === 'outside' || zone === 'off_hours');
  return (
    <div className={`card duty ${onDuty && !paused ? 'on' : ''}`} style={style}>
      <div className="flex items-center gap-3">
        <span className={`duty-dot ${onDuty && !paused ? 'on' : ''}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">
            {!onDuty
              ? 'Off duty'
              : zone === 'outside'
                ? `On duty · outside ${WORK_AREA_NAME}`
                : zone === 'off_hours'
                  ? 'On duty · outside work hours'
                  : zone === 'weak_gps'
                    ? 'On duty · waiting for GPS'
                    : 'On duty'}
          </p>
          <p className="small muted">
            {!onDuty
              ? 'Start duty when you leave for the first site.'
              : zone === 'weak_gps'
                ? 'Location is too rough to use (turn on GPS / go outside). Laptops can’t share a precise location.'
                : paused
                  ? 'Location is paused; nothing is shared right now.'
                : `Since ${since ? formatTime(since) : 'today'} · location sent ${lastSent ? timeAgo(lastSent.toISOString()) : 'soon'}`}
          </p>
        </div>
        {onDuty ? (
          <Button size="sm" variant="secondary" busy={busy} onClick={() => void stop()}>
            End duty
          </Button>
        ) : (
          <Button size="sm" busy={busy} onClick={() => void start()}>
            <Icon name="nav" className="h-4 w-4" />
            Start duty
          </Button>
        )}
      </div>
      <p className="small muted mt-2.5">
        {RULE}
        {onDuty ? ' Keep FieldTrack open: a browser stops sharing when the phone is locked. The Android app does not.' : ''}
      </p>
      {error && (
        <div className="mt-2.5">
          <ErrorBox message={error} />
        </div>
      )}
    </div>
  );
}
