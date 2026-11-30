import { Capacitor, registerPlugin } from '@capacitor/core';
import { supabase } from './supabase';

export type PermState = 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale';

export interface TrackerStatus {
  registered: boolean;
  location: PermState;
  background: PermState;
  notifications: PermState;
  exactAlarms: boolean;
  batteryUnrestricted: boolean;
  running: boolean;
  inWorkHours: boolean;
  lastResult: string | null;
  lastSentAt: number | null;
}

interface TrackerPlugin {
  register(o: { token: string; url: string; anonKey: string; name: string }): Promise<TrackerStatus>;
  unregister(): Promise<{ token: string | null }>;
  status(): Promise<TrackerStatus>;
  requestLocation(): Promise<TrackerStatus>;
  requestBackground(): Promise<TrackerStatus>;
  requestNotifications(): Promise<TrackerStatus>;
  openExactAlarmSettings(): Promise<void>;
  openBatterySettings(): Promise<void>;
  openAppSettings(): Promise<void>;
}

/** The Android app's background location service (android/app/src/main/java/.../TrackerPlugin.java). */
export const Tracker = registerPlugin<TrackerPlugin>('Tracker');

/** True inside the installed Android app, false in a normal browser. */
export const isNativeApp = (): boolean => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Tracker');

const KEY = 'ft:device-registered';

/**
 * Gives this phone a device key (once per signed-in person) so the background service can
 * report 9–6 Mon–Sat even when the app is closed and the sign-in has expired.
 */
export async function ensureDeviceRegistered(userId: string, name: string): Promise<TrackerStatus | null> {
  if (!isNativeApp()) return null;
  const st = await Tracker.status();
  if (st.registered && localStorage.getItem(KEY) === userId) return st;
  const { data, error } = await supabase.rpc('register_device', { p_label: `Android · ${name}` });
  if (error || typeof data !== 'string') throw error ?? new Error('Could not set up this phone.');
  const url = import.meta.env.VITE_SUPABASE_URL as string;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
  const res = await Tracker.register({ token: data, url, anonKey, name });
  localStorage.setItem(KEY, userId);
  return res;
}

/** On sign-out: stop tracking on this phone and delete its device key. */
export async function forgetDevice(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const { token } = await Tracker.unregister();
    if (token) await supabase.rpc('unregister_device', { p_token: token });
  } catch {
    // Signing out must never fail because of this.
  }
  localStorage.removeItem(KEY);
}

/** Everything the phone needs before 9–6 tracking can run by itself. */
export function trackerReady(s: TrackerStatus): boolean {
  return s.registered && s.location === 'granted' && s.background === 'granted';
}
