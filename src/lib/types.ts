export type Role = 'staff' | 'head' | 'ceo' | 'admin';
export type Interest = 'hot' | 'warm' | 'cold';
export type Stage = 'new' | 'met' | 'proposal' | 'negotiation' | 'won' | 'lost';
export type MeetingType = 'demo' | 'principal' | 'management' | 'follow_up_call' | 'signing' | 'other';
export type MeetingStatus = 'scheduled' | 'done' | 'no_show' | 'cancelled';
export type InviteStatus = 'invited' | 'accepted' | 'declined';

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  head_id: string | null;
  active: boolean;
  created_at: string;
}

export interface PersonRef {
  id: string;
  full_name: string;
}

export interface SchoolRef {
  id: string;
  name: string;
  district: string | null;
}

export interface Lead {
  id: string;
  school_id: string;
  owner_id: string;
  contact_name: string;
  contact_role: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  interest: Interest;
  programs: string[];
  expected_value: number | null;
  expected_month: string | null;
  stage: Stage;
  lost_reason: string | null;
  source: string;
  next_step: string;
  next_step_at: string;
  notes: string | null;
  won_at: string | null;
  last_activity_at: string;
  created_at: string;
  updated_at: string;
}

export interface LeadWithRefs extends Lead {
  school: SchoolRef | null;
  owner: PersonRef | null;
}

export interface Meeting {
  id: string;
  owner_id: string;
  lead_id: string | null;
  school_id: string | null;
  type: MeetingType;
  title: string;
  starts_at: string;
  duration_min: number;
  location: string | null;
  notes: string | null;
  status: MeetingStatus;
  outcome: string | null;
  created_at: string;
}

export interface Attendee {
  meeting_id: string;
  user_id: string;
  status: InviteStatus;
  responded_at: string | null;
  user?: { full_name: string; role: Role } | null;
}

export interface Activity {
  id: number;
  actor_id: string | null;
  kind: string;
  school_id: string | null;
  lead_id: string | null;
  meeting_id: string | null;
  summary: string;
  data: Record<string, unknown>;
  created_at: string;
}

export interface AppNotification {
  id: number;
  user_id: string;
  title: string;
  body: string;
  url: string;
  read_at: string | null;
  created_at: string;
}

/** A school as shown in search results and the nearby list. */
export interface SchoolHit {
  id: string;
  name: string;
  district: string | null;
  owner_id: string | null;
  owner_name: string | null;
  meters: number | null;
}

export interface DuplicateSchool {
  id: string;
  name: string;
  district: string | null;
  owner_id: string | null;
  owner_name: string | null;
  meters: number | null;
  reason: string;
}

export interface DashboardSummary {
  visits_today: number;
  leads_today: number;
  hot_today: number;
  meetings_today: number;
  won_month: number;
  won_value_month: number;
  pipeline: { stage: Stage; count: number; value: number }[];
  staff: {
    id: string;
    name: string;
    role: Role;
    visits_today: number;
    leads_today: number;
    leads_month: number;
    won_month: number;
    overdue: number;
  }[];
  checkins: {
    id: string;
    lat: number;
    lng: number;
    at: string;
    verified: boolean | null;
    distance_m: number | null;
    staff: string;
    school: string;
    school_id: string;
  }[];
}

export type SiteStage = 'planning' | 'foundation' | 'structure' | 'roofing' | 'plastering' | 'finishing' | 'handover';

/** A construction site (stored in the `schools` table: `board` is the site type, `students` the area in sq ft). */
export interface Site {
  id: string;
  name: string;
  board: string | null;
  students: number | null;
  address: string | null;
  district: string | null;
  phone: string | null;
  lat: number | null;
  lng: number | null;
  owner_id: string | null;
  status: 'prospect' | 'lead' | 'client';
  created_at: string;
}

export interface SiteUpdate {
  id: string;
  site_id: string;
  staff_id: string;
  stage: SiteStage;
  progress: number;
  workers: number | null;
  materials: string | null;
  issue: string | null;
  note: string | null;
  photos: string[];
  lat: number | null;
  lng: number | null;
  created_at: string;
}

export interface SiteUpdateWithRefs extends SiteUpdate {
  site: { id: string; name: string; district: string | null } | null;
  staff: { full_name: string } | null;
}

export interface StaffLocation {
  staff_id: string;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  on_duty: boolean;
  duty_started_at: string | null;
  /** On duty but outside the work area: no location is kept. */
  outside_area: boolean;
  updated_at: string;
}
