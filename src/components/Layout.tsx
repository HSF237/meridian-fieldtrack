import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useMe } from '../auth/AuthProvider';
import { ROLE_LABEL, isManagerRole } from '../lib/format';
import Avatar from './Avatar';
import Icon, { type IconName } from './Icon';
import { NotificationsProvider, useNotifications } from './NotificationBell';
import { DutyProvider, useDuty } from '../lib/duty';

interface TabItem {
  to: string;
  label: string;
  icon: IconName;
  /** Column in the five-slot bar; slot 2 is the quick-action button. */
  slot: number;
}

function slotFor(path: string): number {
  if (path.startsWith('/leads')) return 1;
  if (path.startsWith('/sites') || path.startsWith('/updates')) return 3;
  if (path.startsWith('/meetings')) return -1;
  if (path.startsWith('/me') || path.startsWith('/team')) return 4;
  return 0;
}

/** How wide a screen gets on a desktop. Lists and the dashboard use the room; forms stay readable. */
function widthFor(path: string): string {
  if (path === '/' || path === '/leads' || path === '/meetings' || path === '/sites' || path === '/live') return 'w-wide';
  if (/^\/sites\/[^/]+$/.test(path)) return 'w-mid';
  if (/^\/(leads|meetings)\/[^/]+$/.test(path) && !path.endsWith('/new')) return 'w-wide';
  if (path === '/feed' || path === '/notifications' || path === '/team' || path === '/nearby') return 'w-mid';
  return 'w-narrow';
}

function QuickSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const tab = open ? 0 : -1;
  return (
    <>
      <div className={`backdrop ${open ? 'open' : ''}`} onClick={onClose} aria-hidden="true" />
      <div className={`sheet ${open ? 'open' : ''}`} role="dialog" aria-modal="true" aria-label="Quick actions" aria-hidden={!open}>
        <div className="grab" />
        <h2>What do you want to do?</h2>
        <p className="small muted">One tap, from anywhere in the app.</p>
        <div className="big-actions">
          <Link to="/check-in" className="big-action primary" tabIndex={tab} onClick={onClose}>
            <span className="tile">
              <Icon name="pin" className="h-[22px] w-[22px]" />
            </span>
            <span>
              <b>Check in at a site</b>
              <small>GPS and a photo, about 20 seconds</small>
            </span>
          </Link>
          <Link to="/leads/new" className="big-action" tabIndex={tab} onClick={onClose}>
            <span className="tile hot">
              <Icon name="plus" className="h-[22px] w-[22px]" />
            </span>
            <span>
              <b>Mark a new lead</b>
              <small>Your head is alerted straight away</small>
            </span>
          </Link>
          <Link to="/nearby" className="big-action" tabIndex={tab} onClick={onClose}>
            <span className="tile brand">
              <Icon name="map" className="h-[22px] w-[22px]" />
            </span>
            <span>
              <b>Sites near me</b>
              <small>Map of nearby sites with directions</small>
            </span>
          </Link>
          <Link to="/updates/new" className="big-action" tabIndex={tab} onClick={onClose}>
            <span className="tile good">
              <Icon name="camera" className="h-[22px] w-[22px]" />
            </span>
            <span>
              <b>Post a site update</b>
              <small>Stage, % done, photos and any issue</small>
            </span>
          </Link>
          <Link to="/meetings/new" className="big-action" tabIndex={tab} onClick={onClose}>
            <span className="tile cold">
              <Icon name="calendar" className="h-[22px] w-[22px]" />
            </span>
            <span>
              <b>Schedule a meeting</b>
              <small>Invite the CEO or your head</small>
            </span>
          </Link>
        </div>
      </div>
    </>
  );
}

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  match: (path: string) => boolean;
  badge?: number;
}

/** Desktop only (CSS hides it below 1024px): the menu, quick actions and who is signed in. */
function SideNav({ path }: { path: string }) {
  const me = useMe();
  const { unread } = useNotifications();
  const duty = useDuty();
  const manager = isManagerRole(me.role);

  const items: NavItem[] = [
    { to: '/', label: me.role === 'ceo' ? 'CEO dashboard' : manager ? 'Home' : 'Today', icon: 'home', match: (p) => p === '/' },
    { to: '/sites', label: 'Sites', icon: 'school', match: (p) => p.startsWith('/sites') || p.startsWith('/updates') },
    { to: '/nearby', label: 'Sites near me', icon: 'map', match: (p) => p.startsWith('/nearby') },
    { to: '/leads', label: 'Leads', icon: 'list', match: (p) => p.startsWith('/leads') },
    { to: '/meetings', label: 'Meetings', icon: 'calendar', match: (p) => p.startsWith('/meetings') },
    ...(manager
      ? [
          { to: '/live', label: 'Live map', icon: 'map' as IconName, match: (p: string) => p.startsWith('/live') },
          { to: '/feed', label: 'Live feed', icon: 'activity' as IconName, match: (p: string) => p.startsWith('/feed') },
        ]
      : []),
    {
      to: '/notifications',
      label: 'Alerts',
      icon: 'bell',
      match: (p) => p.startsWith('/notifications'),
      badge: unread,
    },
    ...(manager
      ? [{ to: '/team', label: 'Team', icon: 'users' as IconName, match: (p: string) => p.startsWith('/team') }]
      : []),
  ];

  return (
    <aside className="sidenav">
      <Link to="/" className="snav-brand">
        <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
          <rect width="64" height="64" rx="16" fill="#2d5bff" />
          <path d="M32 11c-8.6 0-15.5 6.7-15.5 15.1C16.5 37.4 32 53 32 53s15.5-15.6 15.5-26.9C47.5 17.7 40.6 11 32 11z" fill="#fff" />
          <circle cx="32" cy="26.5" r="6.2" fill="#2d5bff" />
        </svg>
        <span>
          <b>FieldTrack</b>
          <small>Meridian</small>
        </span>
      </Link>

      <div className="snav-quick">
        <Link to="/check-in" className="snav-cta">
          <Icon name="pin" className="h-[18px] w-[18px]" />
          Check in at a site
        </Link>
        <div className="snav-quick-row">
          <Link to="/leads/new" className="snav-mini">
            <Icon name="plus" className="h-4 w-4" />
            New lead
          </Link>
          <Link to="/meetings/new" className="snav-mini">
            <Icon name="calendar" className="h-4 w-4" />
            Meeting
          </Link>
        </div>
      </div>

      <nav className="snav-links" aria-label="Main">
        {items.map((item) => {
          const active = item.match(path);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`snav-link ${active ? 'active' : ''}`}
              aria-current={active ? 'page' : undefined}
            >
              <Icon name={item.icon} className="h-5 w-5" />
              <span className="flex-1">{item.label}</span>
              {item.badge ? <span className="snav-badge">{item.badge > 99 ? '99+' : item.badge}</span> : null}
            </Link>
          );
        })}
      </nav>

      <Link to="/me" className={`snav-me ${path.startsWith('/me') ? 'active' : ''}`}>
        <Avatar name={me.full_name} size="sm" />
        <span className="min-w-0 flex-1">
          <b>{me.full_name || 'Me'}</b>
          <small>
            {ROLE_LABEL[me.role]}
            {duty.onDuty ? ' · On duty' : ''}
          </small>
        </span>
        <Icon name="chevron-right" className="h-4 w-4 shrink-0 opacity-60" />
      </Link>
    </aside>
  );
}

export default function Layout() {
  const me = useMe();
  const location = useLocation();
  const [sheetOpen, setSheetOpen] = useState(false);
  const active = slotFor(location.pathname);

  const tabs: TabItem[] = [
    { to: '/', label: isManagerRole(me.role) ? 'Home' : 'Today', icon: 'home', slot: 0 },
    { to: '/leads', label: 'Leads', icon: 'list', slot: 1 },
    { to: '/sites', label: 'Sites', icon: 'school', slot: 3 },
    { to: '/me', label: 'Me', icon: 'user', slot: 4 },
  ];

  useEffect(() => {
    setSheetOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  const tabLink = (t: TabItem) => (
    <Link
      key={t.to}
      to={t.to}
      className={`tab ${active === t.slot ? 'active' : ''}`}
      aria-current={active === t.slot ? 'page' : undefined}
    >
      <Icon name={t.icon} className="h-6 w-6" />
      {t.label}
    </Link>
  );

  return (
    <NotificationsProvider>
      <DutyProvider userId={me.id}>
      <SideNav path={location.pathname} />

      <main className="app-main">
        {/* Keyed by path so each screen plays its entrance animation. */}
        <div key={location.pathname} className={`screen ${widthFor(location.pathname)}`}>
          <Outlet />
        </div>
      </main>

      <nav className="tabbar" aria-label="Main">
        <div className="tabbar-inner">
          <span className="tab-ind" style={{ transform: `translateX(${Math.max(active, 0) * 100}%)`, opacity: active < 0 ? 0 : 1 }} aria-hidden="true">
            <i />
          </span>
          {tabs.slice(0, 2).map(tabLink)}
          <div className="fab-slot">
            <button
              type="button"
              className={`fab ${sheetOpen ? 'open' : ''}`}
              aria-label="Quick actions"
              aria-expanded={sheetOpen}
              onClick={() => setSheetOpen((o) => !o)}
            >
              <Icon name="plus" className="h-7 w-7" />
            </button>
          </div>
          {tabs.slice(2).map(tabLink)}
        </div>
      </nav>

      <QuickSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
      </DutyProvider>
    </NotificationsProvider>
  );
}
