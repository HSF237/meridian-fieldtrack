import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { formatDateTime, timeAgo } from '../lib/format';
import type { AppNotification } from '../lib/types';
import type { IconName } from '../components/Icon';
import { rise } from '../components/Motion';
import { NOTIFICATIONS_READ_EVENT } from '../components/NotificationBell';
import { Button, Empty, ErrorBox, Loading, PageHeader, Section, Tile, type Tone } from '../components/ui';

/** Picks an icon from the alert's wording (alerts are written by the database, see 001_schema.sql). */
function lookFor(title: string): { icon: IconName; tone: Tone } {
  const t = title.toLowerCase();
  if (/ (accepted|declined): /.test(t)) return { icon: 'calendar', tone: t.includes('accepted') ? 'good' : 'plain' };
  if (t.startsWith('hot lead') || t.startsWith('now a hot lead') || t.includes('going cold')) return { icon: 'zap', tone: 'hot' };
  if (t.startsWith('deal won')) return { icon: 'check', tone: 'good' };
  if (t.startsWith('new lead') || t.startsWith('lead assigned')) return { icon: 'plus', tone: 'brand' };
  if (t.startsWith('meeting')) return { icon: 'calendar', tone: 'cold' };
  if (t.startsWith('in 1 hour') || t.startsWith('in 15 minutes') || t.startsWith('tomorrow')) return { icon: 'clock', tone: 'brand' };
  if (t.includes('overdue') || t.startsWith('no visits') || t.startsWith('outcome not logged')) return { icon: 'alert', tone: 'warn' };
  if (t.startsWith('how did it go')) return { icon: 'check', tone: 'brand' };
  if (t.startsWith('reassign')) return { icon: 'users', tone: 'plain' };
  return { icon: 'bell', tone: 'plain' };
}

export default function Notifications() {
  const me = useMe();
  const navigate = useNavigate();
  const [list, setList] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', me.id)
      .order('created_at', { ascending: false })
      .limit(60);
    if (err) setError(err.message);
    setList(rows<AppNotification>(data));
    setLoading(false);
  }, [me.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function open(n: AppNotification) {
    if (!n.read_at) {
      await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n.id);
      window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT));
    }
    navigate(n.url || '/');
  }

  async function markAllRead() {
    setClearing(true);
    const { error: err } = await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', me.id)
      .is('read_at', null);
    if (err) {
      setClearing(false);
      setError(err.message);
      return;
    }
    window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT));
    // Let the dots shrink away before the list regroups.
    setTimeout(() => {
      setClearing(false);
      void load();
    }, 350);
  }

  const unread = list.filter((n) => !n.read_at);
  const earlier = list.filter((n) => n.read_at);

  const row = (n: AppNotification, i: number) => {
    const look = lookFor(n.title);
    return (
      <button key={n.id} type="button" className="row" style={rise(i)} onClick={() => void open(n)}>
        <Tile icon={look.icon} tone={look.tone} />
        <span className="row-body">
          <span className={`block text-sm ${n.read_at ? 'font-semibold' : 'font-bold'}`}>{n.title}</span>
          {n.body && <span className="small muted block">{n.body}</span>}
        </span>
        <span className="grid shrink-0 justify-items-end gap-1.5">
          <span className="small muted" title={formatDateTime(n.created_at)}>
            {timeAgo(n.created_at)}
          </span>
          {!n.read_at && <span className="unread-dot" />}
        </span>
      </button>
    );
  };

  return (
    <>
      <PageHeader
        title="Alerts"
        back="/"
        actions={
          unread.length > 0 ? (
            <Button variant="soft" size="sm" busy={clearing} onClick={() => void markAllRead()}>
              Mark all read
            </Button>
          ) : undefined
        }
      />
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : list.length === 0 ? (
        <Empty title="No alerts yet" icon="bell">
          New leads, meeting requests and reminders show up here.
        </Empty>
      ) : (
        <>
          {unread.length > 0 && (
            <Section title="New">
              <div className={`list rise ${clearing ? 'is-read' : ''}`}>{unread.map(row)}</div>
            </Section>
          )}
          {earlier.length > 0 && (
            <Section title="Earlier">
              <div className="list rise">{earlier.map((n, i) => row(n, i + unread.length))}</div>
            </Section>
          )}
        </>
      )}
    </>
  );
}
