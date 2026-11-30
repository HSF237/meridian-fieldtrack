import { Link } from 'react-router-dom';
import { formatDateTime, timeAgo } from '../lib/format';
import { formatDistance } from '../lib/geo';
import type { Activity } from '../lib/types';
import type { IconName } from './Icon';
import { Tile, type Tone } from './ui';

export const LEAD_KINDS = ['lead_created', 'stage_changed', 'deal_won', 'interest_changed', 'reassigned'];
export const MEETING_KINDS = ['meeting_scheduled', 'meeting_outcome'];

const KIND_STYLE: Record<string, { icon: IconName; tone: Tone }> = {
  check_in: { icon: 'pin', tone: 'plain' },
  lead_created: { icon: 'plus', tone: 'brand' },
  interest_changed: { icon: 'zap', tone: 'hot' },
  stage_changed: { icon: 'chart', tone: 'brand' },
  deal_won: { icon: 'check', tone: 'good' },
  reassigned: { icon: 'users', tone: 'plain' },
  meeting_scheduled: { icon: 'calendar', tone: 'cold' },
  meeting_outcome: { icon: 'calendar', tone: 'cold' },
};

function linkFor(a: Activity): string | undefined {
  if (a.meeting_id && MEETING_KINDS.includes(a.kind)) return `/meetings/${a.meeting_id}`;
  if (a.lead_id) return `/leads/${a.lead_id}`;
  if (a.kind === 'check_in' && a.school_id) return `/leads?school=${a.school_id}&tab=all`;
  return undefined;
}

function checkInDetail(a: Activity): { text: string; far: boolean } | null {
  if (a.kind !== 'check_in') return null;
  const d = a.data as { verified?: boolean | null; distance_m?: number | null; has_photo?: boolean };
  const parts = [
    d.verified === true ? `At the school · ${formatDistance(d.distance_m)}` : null,
    d.verified === false ? `Far from the school · ${formatDistance(d.distance_m)}` : null,
    d.verified == null ? 'Saved the school location' : null,
    d.has_photo ? 'photo' : 'no photo',
  ];
  return { text: parts.filter(Boolean).join(' · '), far: d.verified === false };
}

/** One line of the live feed. `fresh` plays the slide-in and highlight for items that just arrived. */
export default function ActivityRow({ activity: a, fresh = false }: { activity: Activity; fresh?: boolean }) {
  const far = a.kind === 'check_in' && (a.data as { verified?: boolean | null }).verified === false;
  const style = KIND_STYLE[a.kind] ?? { icon: 'activity' as IconName, tone: 'plain' as Tone };
  const detail = checkInDetail(a);
  const to = linkFor(a);
  const body = (
    <>
      <Tile icon={style.icon} tone={far ? 'warn' : style.tone} />
      <span className="row-body">
        <span className="block text-sm leading-snug">{a.summary}</span>
        {detail && (
          <span className={`row-sub block ${detail.far ? 'font-bold' : ''}`} style={detail.far ? { color: 'var(--warn)' } : undefined}>
            {detail.text}
          </span>
        )}
      </span>
      <span className="small muted shrink-0" title={formatDateTime(a.created_at)}>
        {timeAgo(a.created_at)}
      </span>
    </>
  );
  const cls = `row ${fresh ? 'feed-new' : ''}`;
  return to ? (
    <Link to={to} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
