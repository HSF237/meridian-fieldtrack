import type { Interest, InviteStatus, MeetingStatus, MeetingType, Role, Stage } from './types';

// ---------- Labels ----------
export const STAGES: { value: Stage; label: string }[] = [
  { value: 'new', label: 'New lead' },
  { value: 'met', label: 'Meeting or demo done' },
  { value: 'proposal', label: 'Proposal sent' },
  { value: 'negotiation', label: 'Negotiation' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];

export function stageLabel(stage: Stage): string {
  return STAGES.find((s) => s.value === stage)?.label ?? stage;
}

export const INTEREST_LABEL: Record<Interest, string> = { hot: 'Hot', warm: 'Warm', cold: 'Cold' };

export const MEETING_TYPES: { value: MeetingType; label: string }[] = [
  { value: 'demo', label: 'Demo' },
  { value: 'principal', label: 'Principal meeting' },
  { value: 'management', label: 'Management meeting' },
  { value: 'follow_up_call', label: 'Follow-up call' },
  { value: 'signing', label: 'Agreement signing' },
  { value: 'other', label: 'Other' },
];

export function meetingTypeLabel(type: MeetingType): string {
  return MEETING_TYPES.find((t) => t.value === type)?.label ?? type;
}

export const MEETING_STATUS_LABEL: Record<MeetingStatus, string> = {
  scheduled: 'Scheduled',
  done: 'Done',
  no_show: 'Did not happen',
  cancelled: 'Cancelled',
};

export const INVITE_LABEL: Record<InviteStatus, string> = { invited: 'Invited', accepted: 'Going', declined: 'Declined' };

export const ROLE_LABEL: Record<Role, string> = { staff: 'Field staff', head: 'Head', ceo: 'CEO', admin: 'Admin' };

export const isManagerRole = (role: Role) => role === 'head' || role === 'ceo' || role === 'admin';
export const isAdminRole = (role: Role) => role === 'ceo' || role === 'admin';

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || fullName;
}

// ---------- Dates ----------
export function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfToday(): Date {
  const d = startOfToday();
  d.setDate(d.getDate() + 1);
  return d;
}

export function startOfMonth(): Date {
  const d = startOfToday();
  d.setDate(1);
  return d;
}

export function tomorrowAt(hour: number): Date {
  const d = startOfToday();
  d.setDate(d.getDate() + 1);
  d.setHours(hour, 0, 0, 0);
  return d;
}

/** Value for <input type="datetime-local">, in the phone's own time zone. */
export function toInputValue(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromInputValue(value: string): string {
  return new Date(value).toISOString();
}

const dateTimeFmt = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});
const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });
const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' });

export const formatDateTime = (iso: string) => dateTimeFmt.format(new Date(iso));
export const formatTime = (iso: string) => timeFmt.format(new Date(iso));
export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
export const formatMonth = (iso: string) => monthFmt.format(new Date(iso));

export function isOverdue(iso: string): boolean {
  return new Date(iso).getTime() < Date.now();
}

export function isToday(iso: string): boolean {
  const t = new Date(iso).getTime();
  return t >= startOfToday().getTime() && t < endOfToday().getTime();
}

export function dueLabel(iso: string): string {
  if (isOverdue(iso)) return `Overdue · ${formatDateTime(iso)}`;
  if (isToday(iso)) return `Today, ${formatTime(iso)}`;
  return formatDateTime(iso);
}

/** "in 1 h 35 min", "in 20 min", "now" or "started 10 min ago". */
export function untilLabel(iso: string): string {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  if (minutes > 0) {
    if (minutes < 60) return `in ${minutes} min`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m ? `in ${h} h ${m} min` : `in ${h} h`;
  }
  if (minutes > -5) return 'now';
  return `started ${-minutes} min ago`;
}

/** "Today", "Tomorrow" or "Tue 4 Nov". */
export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const t0 = startOfToday();
  const diff = Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - t0.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }).format(d);
}

export function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function longDate(): string {
  return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
}

export function timeAgo(iso: string): string {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return formatDate(iso);
}

// ---------- Money and contacts ----------
const moneyFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export function formatMoney(n: number | null | undefined): string {
  return n == null ? '' : moneyFmt.format(n);
}

const moneyShortFmt = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** "₹12.5L" style, for tight spaces like the CEO dashboard's top figures. */
export function formatMoneyShort(n: number): string {
  return moneyShortFmt.format(n);
}

export function digits(phone: string): string {
  return phone.replace(/\D/g, '');
}

/** Opens WhatsApp with an optional message typed in; the person taps send. Free, no API. */
export function whatsappLink(phone: string, text?: string): string {
  let d = digits(phone);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
