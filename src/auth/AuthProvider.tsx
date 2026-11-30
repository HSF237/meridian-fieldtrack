import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { forgetDevice } from '../lib/native';
import type { Profile } from '../lib/types';

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
}

interface AuthContextValue extends AuthState {
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, profile: null, loading: true });
  const sessionRef = useRef<Session | null>(null);

  const load = useCallback(async (session: Session | null) => {
    sessionRef.current = session;
    if (!session) {
      setState({ session: null, profile: null, loading: false });
      return;
    }
    // Keep the screen up while a token refresh reloads the same person's profile.
    setState((prev) => ({ ...prev, session, loading: prev.profile?.id !== session.user.id }));
    const { data } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    if (sessionRef.current?.user.id !== session.user.id) return;
    setState({ session, profile: (data as Profile | null) ?? null, loading: false });
  }, []);

  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (alive) void load(data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      // Calling Supabase inside this callback can deadlock; defer it.
      setTimeout(() => {
        if (alive) void load(session);
      }, 0);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [load]);

  const refreshProfile = useCallback(() => load(sessionRef.current), [load]);
  const signOut = useCallback(async () => {
    await forgetDevice();
    await supabase.auth.signOut();
  }, []);

  return <AuthContext.Provider value={{ ...state, refreshProfile, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** The signed-in person. Only use on screens behind the sign-in check. */
export function useMe(): Profile {
  const { profile } = useAuth();
  if (!profile) throw new Error('No signed-in profile');
  return profile;
}
