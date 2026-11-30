import { useDuty } from '../lib/duty';
import { formatTime, timeAgo } from '../lib/format';
import Icon from './Icon';
import { Button, ErrorBox } from './ui';

/** Start / end the working day. While on duty, the live map shows this phone's location. */
export default function DutyCard({ style }: { style?: React.CSSProperties }) {
  const { onDuty, since, lastSent, busy, error, start, stop } = useDuty();
  if (onDuty === null) return null;

  return (
    <div className={`card duty ${onDuty ? 'on' : ''}`} style={style}>
      <div className="flex items-center gap-3">
        <span className={`duty-dot ${onDuty ? 'on' : ''}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{onDuty ? 'On duty' : 'Off duty'}</p>
          <p className="small muted">
            {onDuty
              ? `Since ${since ? formatTime(since) : 'today'} · location sent ${lastSent ? timeAgo(lastSent.toISOString()) : 'soon'}`
              : 'Start duty when you leave for the first site.'}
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
      {onDuty && (
        <p className="small muted mt-2.5">
          Keep FieldTrack open while you travel. Your location stops updating when the phone is locked or the app is
          closed.
        </p>
      )}
      {error && (
        <div className="mt-2.5">
          <ErrorBox message={error} />
        </div>
      )}
    </div>
  );
}
