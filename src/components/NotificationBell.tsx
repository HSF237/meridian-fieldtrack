import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useMe } from '../auth/AuthProvider';
import type { AppNotification } from '../lib/types';
import Icon from './Icon';

/** Fired by the alerts page after marking items read. */
export const NOTIFICATIONS_READ_EVENT = 'fieldtrack:notifications-read';

interface ToastItem {
  id: number;
  title: string;
  body?: string;
  url?: string;
}

interface NotificationsValue {
  unread: number;
  refresh: () => void;
  /** Shows a short message above the menu; with `url`, tapping it opens that page. */
  toast: (title: string, opts?: { body?: string; url?: string }) => void;
}

const NotificationsContext = createContext<NotificationsValue>({
  unread: 0,
  refresh: () => undefined,
  toast: () => undefined,
});

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const me = useMe();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [item, setItem] = useState<ToastItem | null>(null);
  const [visible, setVisible] = useState(false);
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const { count } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', me.id)
      .is('read_at', null);
    setUnread(count ?? 0);
  }, [me.id]);

  const toast = useCallback((title: string, opts: { body?: string; url?: string } = {}) => {
    seq.current += 1;
    setItem({ id: seq.current, title, body: opts.body, url: opts.url });
    setVisible(true);
  }, []);

  useEffect(() => {
    void refresh();
    const onRefresh = () => void refresh();
    window.addEventListener('focus', onRefresh);
    window.addEventListener(NOTIFICATIONS_READ_EVENT, onRefresh);

    // New alerts appear instantly while the app is open; push covers the app being closed.
    const channel = supabase
      .channel(`notifications-${me.id}-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${me.id}` },
        (payload) => {
          const n = payload.new as AppNotification;
          setUnread((c) => c + 1);
          toast(n.title, { body: n.body || undefined, url: n.url || '/' });
        },
      )
      .subscribe();

    return () => {
      window.removeEventListener('focus', onRefresh);
      window.removeEventListener(NOTIFICATIONS_READ_EVENT, onRefresh);
      void supabase.removeChannel(channel);
    };
  }, [me.id, refresh, toast]);

  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => setVisible(false), 4500);
    return () => clearTimeout(t);
  }, [visible, item]);

  const value: NotificationsValue = { unread, refresh: () => void refresh(), toast };

  return (
    <NotificationsContext.Provider value={value}>
      {children}
      <div className={`toast ${visible ? 'show' : ''}`} role="status" aria-live="polite">
        {item && (
          <button
            type="button"
            className="toast-body"
            onClick={() => {
              setVisible(false);
              if (item.url) navigate(item.url);
            }}
          >
            <Icon name={item.url ? 'bell' : 'check'} className="h-5 w-5 shrink-0" />
            <span className="min-w-0">
              <b>{item.title}</b>
              {item.body && <small>{item.body}</small>}
            </span>
          </button>
        )}
      </div>
    </NotificationsContext.Provider>
  );
}

export function useNotifications(): NotificationsValue {
  return useContext(NotificationsContext);
}

export default function NotificationBell() {
  const { unread } = useNotifications();
  return (
    <Link to="/notifications" className="icon-btn" aria-label={unread ? `Alerts, ${unread} new` : 'Alerts'}>
      <Icon name="bell" className="h-[22px] w-[22px]" />
      {unread > 0 && (
        <span key={unread} className="badge">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  );
}
