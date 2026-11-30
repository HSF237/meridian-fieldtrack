import { Link } from 'react-router-dom';
import { siteStageLabel } from '../lib/config';
import { formatDateTime, timeAgo } from '../lib/format';
import type { SiteUpdateWithRefs } from '../lib/types';
import Avatar from './Avatar';
import { Chip } from './Badges';
import { GrowBar } from './Motion';

/** One progress update: who, when, stage and %, photos, workers, materials and any issue. */
export default function SiteUpdateCard({
  u,
  urls,
  showSite = false,
  style,
}: {
  u: SiteUpdateWithRefs;
  urls: Record<string, string>;
  showSite?: boolean;
  style?: React.CSSProperties;
}) {
  return (
    <article className={`card site-update ${u.issue ? 'has-issue' : ''}`} style={style}>
      <header className="flex items-center gap-3">
        <Avatar name={u.staff?.full_name ?? 'Staff'} size="sm" />
        <div className="min-w-0 flex-1">
          {showSite && u.site ? (
            <Link to={`/sites/${u.site.id}`} className="block truncate font-bold">
              {u.site.name}
            </Link>
          ) : null}
          <p className={showSite ? 'small muted' : 'font-bold'}>
            {u.staff?.full_name ?? 'Staff'}
            <span className="muted font-normal" title={formatDateTime(u.created_at)}>
              {' '}
              · {timeAgo(u.created_at)}
            </span>
          </p>
        </div>
        {u.issue ? (
          <Chip tone="hot" dot>
            Issue
          </Chip>
        ) : (
          <Chip tone="brand">{siteStageLabel(u.stage)}</Chip>
        )}
      </header>

      <div className="mt-3">
        <div className="bar-label">
          {siteStageLabel(u.stage)}
          <span>{u.progress}% done</span>
        </div>
        <GrowBar percent={u.progress} />
      </div>

      {u.issue && (
        <p className="issue mt-3">
          <b>Issue:</b> {u.issue}
        </p>
      )}

      {(u.workers != null || u.materials) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {u.workers != null && <Chip>{u.workers} workers</Chip>}
          {u.materials && <Chip tone="warn">Needs: {u.materials}</Chip>}
        </div>
      )}

      {u.note && <p className="mt-2.5 whitespace-pre-line text-sm" style={{ color: 'var(--ink-2)' }}>{u.note}</p>}

      {u.photos.length > 0 && (
        <div className="photo-strip mt-3">
          {u.photos.map((p, i) =>
            urls[p] ? (
              <a key={p} href={urls[p]} target="_blank" rel="noreferrer">
                <img src={urls[p]} alt={`Site photo ${i + 1}`} loading="lazy" />
              </a>
            ) : (
              <span key={p} className="ph" />
            ),
          )}
        </div>
      )}
    </article>
  );
}

export const SITE_UPDATE_SELECT =
  '*, site:schools(id, name, district), staff:profiles!site_updates_staff_id_fkey(full_name)';
