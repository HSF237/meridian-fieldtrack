import { useCallback, useEffect, useRef, useState } from 'react';
import { rows, supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import { isManagerRole } from '../lib/format';
import type { Activity } from '../lib/types';
import ActivityRow, { LEAD_KINDS, MEETING_KINDS } from '../components/ActivityRow';
import { Button, Empty, ErrorBox, Loading, PageHeader, Tabs, errorMessage } from '../components/ui';

type Filter = 'all' | 'leads' | 'visits' | 'meetings';

const PAGE_SIZE = 40;

function matches(filter: Filter, kind: string): boolean {
  if (filter === 'all') return true;
  if (filter === 'leads') return LEAD_KINDS.includes(kind);
  if (filter === 'visits') return kind === 'check_in';
  return MEETING_KINDS.includes(kind);
}

export default function Feed() {
  const me = useMe();
  const [filter, setFilter] = useState<Filter>('all');
  const [items, setItems] = useState<Activity[]>([]);
  const [fresh, setFresh] = useState<Set<number>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const filterRef = useRef(filter);
  filterRef.current = filter;

  const fetchPage = useCallback(
    async (before?: string) => {
      let q = supabase.from('activity').select('*');
      if (filter === 'leads') q = q.in('kind', LEAD_KINDS);
      if (filter === 'visits') q = q.eq('kind', 'check_in');
      if (filter === 'meetings') q = q.in('kind', MEETING_KINDS);
      if (before) q = q.lt('created_at', before);
      const { data, error: err } = await q.order('created_at', { ascending: false }).limit(PAGE_SIZE);
      if (err) throw err;
      return rows<Activity>(data);
    },
    [filter],
  );

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchPage()
      .then((list) => {
        if (!alive) return;
        setItems(list);
        setFresh(new Set());
        setHasMore(list.length === PAGE_SIZE);
        setError(null);
      })
      .catch((e) => {
        if (alive) setError(errorMessage(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [fetchPage]);

  // New activity slides in at the top while the page is open.
  useEffect(() => {
    const channel = supabase
      .channel(`feed-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity' }, (payload) => {
        const a = payload.new as Activity;
        if (!matches(filterRef.current, a.kind)) return;
        setItems((list) => (list.some((x) => x.id === a.id) ? list : [a, ...list]));
        setFresh((s) => new Set(s).add(a.id));
      })
      .subscribe((status) => setLive(status === 'SUBSCRIBED'));
    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  async function loadMore() {
    const last = items[items.length - 1];
    if (!last) return;
    setLoadingMore(true);
    try {
      const list = await fetchPage(last.created_at);
      setItems((prev) => [...prev, ...list]);
      setHasMore(list.length === PAGE_SIZE);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Live feed"
        back={isManagerRole(me.role) ? '/' : undefined}
        actions={
          live ? (
            <span className="live-chip light">
              <span className="pulse" />
              Live
            </span>
          ) : (
            <span className="chip">Connecting…</span>
          )
        }
      />
      <Tabs
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'All' },
          { value: 'leads', label: 'Leads' },
          { value: 'visits', label: 'Visits' },
          { value: 'meetings', label: 'Meetings' },
        ]}
      />
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : items.length === 0 ? (
        <Empty title="Nothing yet" icon="activity">
          Check-ins, leads and meetings from your team show up here as they happen.
        </Empty>
      ) : (
        <>
          <div className="list">
            {items.map((a) => (
              <ActivityRow key={a.id} activity={a} fresh={fresh.has(a.id)} />
            ))}
          </div>
          {hasMore && (
            <Button variant="secondary" full className="mt-3" busy={loadingMore} onClick={() => void loadMore()}>
              Show older
            </Button>
          )}
        </>
      )}
    </>
  );
}
