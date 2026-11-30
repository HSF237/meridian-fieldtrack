import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth, useMe } from '../auth/AuthProvider';
import { useProfiles } from '../lib/useProfiles';
import { ROLE_LABEL, isManagerRole } from '../lib/format';
import { currentSubscription, disablePush, enablePush, isInstalled, isIos, pushSupported } from '../lib/push';
import Avatar from '../components/Avatar';
import { Chip } from '../components/Badges';
import Icon from '../components/Icon';
import { rise } from '../components/Motion';
import { useNotifications } from '../components/NotificationBell';
import DutyCard from '../components/DutyCard';
import { Button, ErrorBox, Field, Notice, PageHeader, Spinner, Tile, errorMessage, inputClass } from '../components/ui';

type PushState = 'checking' | 'unsupported' | 'blocked' | 'off' | 'on';
type Open = 'none' | 'details' | 'password';

export default function Me() {
  const me = useMe();
  const { signOut, refreshProfile } = useAuth();
  const { toast } = useNotifications();
  const people = useProfiles();
  const head = people.find((p) => p.id === me.head_id);

  const [open, setOpen] = useState<Open>('none');
  const [name, setName] = useState(me.full_name);
  const [phone, setPhone] = useState(me.phone ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [pushState, setPushState] = useState<PushState>('checking');
  const [pushBusy, setPushBusy] = useState(false);

  const [password, setPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      if (!pushSupported()) return setPushState('unsupported');
      if (Notification.permission === 'denied') return setPushState('blocked');
      const sub = await currentSubscription();
      setPushState(sub ? 'on' : 'off');
    })();
  }, []);

  const toggle = (o: Open) => {
    setError(null);
    setOpen(open === o ? 'none' : o);
  };

  async function saveProfile() {
    setSavingProfile(true);
    setError(null);
    const { error: err } = await supabase
      .from('profiles')
      .update({ full_name: name.trim(), phone: phone.trim() || null })
      .eq('id', me.id);
    setSavingProfile(false);
    if (err) {
      setError(err.message);
      return;
    }
    toast('Details saved');
    setOpen('none');
    await refreshProfile();
  }

  async function togglePush() {
    if (pushBusy) return;
    setPushBusy(true);
    setError(null);
    try {
      if (pushState === 'on') {
        await disablePush();
        setPushState('off');
        toast('Alerts off for this phone');
      } else {
        await enablePush(me.id);
        setPushState('on');
        toast('Alerts on for this phone');
      }
    } catch (e) {
      setError(errorMessage(e));
      if (typeof Notification !== 'undefined' && Notification.permission === 'denied') setPushState('blocked');
    } finally {
      setPushBusy(false);
    }
  }

  async function sendTest() {
    setPushBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc('send_test_notification');
    setPushBusy(false);
    if (err) setError(err.message);
    else toast('Test sent · it should arrive within a few seconds');
  }

  async function changePassword() {
    if (password.length < 8) {
      setError('Use at least 8 characters.');
      return;
    }
    setSavingPassword(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password });
    setSavingPassword(false);
    if (err) {
      setError(err.message);
      return;
    }
    setPassword('');
    setOpen('none');
    toast('Password changed');
  }

  const pushSubtitle: Record<PushState, string> = {
    checking: 'Checking…',
    unsupported: 'Not available in this browser',
    blocked: 'Blocked in browser settings',
    off: 'Off · turn on to get alerts when the app is closed',
    on: 'New leads, requests and reminders',
  };
  const canToggle = pushState === 'on' || pushState === 'off';

  return (
    <>
      <PageHeader title="Me" />
      <div className="rise">
        <div className="card flex items-center gap-3.5" style={rise(0)}>
          <Avatar name={me.full_name} size="lg" />
          <div className="min-w-0 flex-1">
            <h3 className="truncate" style={{ fontFamily: 'var(--display)', fontSize: 22 }}>
              {me.full_name}
            </h3>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <Chip tone="brand">{ROLE_LABEL[me.role]}</Chip>
              {head && <Chip>Reports to {head.full_name}</Chip>}
            </div>
            <p className="small muted mt-1.5 truncate">{me.email}</p>
          </div>
        </div>

        {me.role !== 'ceo' && (
          <div className="mt-3">
            <DutyCard style={rise(1)} />
          </div>
        )}

        <div className="list mt-3" style={rise(1)}>
          <button type="button" className="row" onClick={() => void togglePush()} disabled={!canToggle}>
            <Tile icon="smartphone" />
            <span className="row-body">
              <span className="row-title block">Alerts on this phone</span>
              <span className="row-sub block">{pushSubtitle[pushState]}</span>
            </span>
            {pushBusy ? (
              <Spinner small />
            ) : canToggle ? (
              <span className="switch" role="switch" aria-checked={pushState === 'on'} aria-label="Alerts on this phone" />
            ) : null}
          </button>
          {pushState === 'on' && (
            <button type="button" className="row" onClick={() => void sendTest()}>
              <Tile icon="bell" />
              <span className="row-body">
                <span className="row-title block">Send a test alert</span>
                <span className="row-sub block">Check this phone gets alerts</span>
              </span>
              <Icon name="chevron-right" className="h-[18px] w-[18px] text-slate-400" />
            </button>
          )}
          {isManagerRole(me.role) && (
            <Link to="/team" className="row">
              <Tile icon="users" />
              <span className="row-body">
                <span className="row-title block">Team</span>
                <span className="row-sub block">Add people, roles and who reports to whom</span>
              </span>
              <Icon name="chevron-right" className="h-[18px] w-[18px] text-slate-400" />
            </Link>
          )}
          {isManagerRole(me.role) && (
            <Link to="/feed" className="row">
              <Tile icon="activity" />
              <span className="row-body">
                <span className="row-title block">Live feed</span>
                <span className="row-sub block">Everything your team does, as it happens</span>
              </span>
              <Icon name="chevron-right" className="h-[18px] w-[18px] text-slate-400" />
            </Link>
          )}
          <button type="button" className="row" onClick={() => toggle('details')} aria-expanded={open === 'details'}>
            <Tile icon="edit" />
            <span className="row-body">
              <span className="row-title block">My details</span>
              <span className="row-sub block">Name and phone</span>
            </span>
            <Icon name="chevron-right" className="h-[18px] w-[18px] text-slate-400" />
          </button>
          <button type="button" className="row" onClick={() => toggle('password')} aria-expanded={open === 'password'}>
            <Tile icon="lock" />
            <span className="row-body">
              <span className="row-title block">Change password</span>
            </span>
            <Icon name="chevron-right" className="h-[18px] w-[18px] text-slate-400" />
          </button>
        </div>

        {pushState === 'unsupported' && (
          <div className="mt-3" style={rise(2)}>
            <Notice tone="warning">
              {isIos() && !isInstalled()
                ? 'On iPhone, alerts work only from the installed app: tap Share, then Add to Home Screen, then open FieldTrack from your Home Screen.'
                : 'This browser cannot show alerts. Use Chrome on Android, or the installed app on iPhone.'}
            </Notice>
          </div>
        )}
        {pushState === 'blocked' && (
          <div className="mt-3" style={rise(2)}>
            <Notice tone="warning">Alerts are blocked for this site. Allow notifications in the browser&apos;s site settings, then reload.</Notice>
          </div>
        )}

        {open === 'details' && (
          <div className="card mt-3 space-y-4" style={rise(2)}>
            <Field label="Name">
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Phone">
              <input className={inputClass} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <Button
              full
              busy={savingProfile}
              disabled={!name.trim() || (name === me.full_name && phone === (me.phone ?? ''))}
              onClick={() => void saveProfile()}
            >
              Save details
            </Button>
          </div>
        )}

        {open === 'password' && (
          <div className="card mt-3 space-y-4" style={rise(2)}>
            <Field label="New password" hint="At least 8 characters.">
              <input
                className={inputClass}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <Button full busy={savingPassword} disabled={!password} onClick={() => void changePassword()}>
              Change password
            </Button>
          </div>
        )}

        {error && (
          <div className="mt-3">
            <ErrorBox message={error} />
          </div>
        )}

        <Button variant="danger" full className="mt-4" style={rise(3)} onClick={() => void signOut()}>
          <Icon name="logout" className="h-[18px] w-[18px]" />
          Sign out
        </Button>
      </div>
    </>
  );
}
