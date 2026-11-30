import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import Icon from '../components/Icon';
import { rise } from '../components/Motion';
import { Button, ErrorBox, Field } from '../components/ui';

const GOOGLE_LOGIN = import.meta.env.VITE_GOOGLE_LOGIN === 'true';

export default function Login() {
  const { session, loading } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && session) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from !== '/login' ? from : '/'} replace />;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) setError(err.message === 'Invalid login credentials' ? 'Wrong email or password.' : err.message);
  }

  async function signInWithGoogle() {
    setError(null);
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (err) setError(err.message);
  }

  return (
    <div className="login">
      <div className="login-top">
        <svg width="52" height="52" viewBox="0 0 64 64" aria-hidden="true">
          <rect width="64" height="64" rx="16" fill="#2d5bff" />
          <path d="M32 11c-8.6 0-15.5 6.7-15.5 15.1C16.5 37.4 32 53 32 53s15.5-15.6 15.5-26.9C47.5 17.7 40.6 11 32 11z" fill="#fff" />
          <circle cx="32" cy="26.5" r="6.2" fill="#2d5bff" />
        </svg>
        <h1>Every school visit, live.</h1>
        <p>FieldTrack for the Meridian team.</p>
        {/* Desktop only: the wide screen has room to say what the app does. */}
        <ul className="login-points rise">
          <li style={rise(0)}>
            <span className="tile">
              <Icon name="pin" className="h-[18px] w-[18px]" />
            </span>
            Check in at schools with GPS and a photo
          </li>
          <li style={rise(1)}>
            <span className="tile">
              <Icon name="zap" className="h-[18px] w-[18px]" />
            </span>
            Hot leads reach the CEO in seconds
          </li>
          <li style={rise(2)}>
            <span className="tile">
              <Icon name="calendar" className="h-[18px] w-[18px]" />
            </span>
            Meetings with reminders built in
          </li>
        </ul>
      </div>

      <div className="login-main">
        <form onSubmit={onSubmit} className="card login-card rise space-y-4">
          <h2 className="login-title">Sign in</h2>
          <div style={rise(0)}>
            <Field label="Email">
              <span className="with-icon block">
                <Icon name="mail" className="h-[18px] w-[18px]" />
                <input
                  type="email"
                  className="input"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </span>
            </Field>
          </div>
          <div style={rise(1)}>
            <Field label="Password">
              <span className="with-icon block">
                <Icon name="lock" className="h-[18px] w-[18px]" />
                <input
                  type="password"
                  className="input"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </span>
            </Field>
          </div>
          <ErrorBox message={error} />
          <div style={rise(2)} className="space-y-2.5">
            <Button type="submit" busy={busy} full>
              Sign in
            </Button>
            {GOOGLE_LOGIN && (
              <Button variant="secondary" full onClick={() => void signInWithGoogle()}>
                Continue with Google
              </Button>
            )}
          </div>
        </form>

        <p className="small muted mt-5 text-center leading-relaxed">
          No account? Ask the CEO or an admin to add you. Accounts are not open for sign-up.
        </p>
      </div>
    </div>
  );
}
