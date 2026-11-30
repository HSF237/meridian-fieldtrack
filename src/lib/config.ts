/** What the client wants built. Stored in a lead's `programs` field. */
export const PROGRAMS = ['Residential house / villa', 'Commercial building', 'Renovation / extension', 'Interior / architecture design'];

/** What kind of place a site is. Stored in the site's `board` field. */
export const SITE_TYPES = ['Empty plot', 'Under construction', 'Existing building', 'Completed project', 'Office / yard'];

export const CONTACT_ROLES = ['Owner', 'Family member', 'Architect', 'Engineer', 'Contractor', 'Agent / broker', 'Other'];

export const LEAD_SOURCES = [
  { value: 'cold_visit', label: 'Site visit' },
  { value: 'referral', label: 'Referral' },
  { value: 'event', label: 'Signboard / ad' },
  { value: 'inbound', label: 'Inbound call' },
  { value: 'other', label: 'Other' },
];

export const LOST_REASONS = ['Budget', 'Chose a competitor', 'Timing', 'Not interested', 'Other'];

/** A check-in counts as "at the site" within this distance (also set in 001_schema.sql). */
export const CHECKIN_RADIUS_M = 200;

/** Ask for a photo on every check-in as proof of visit. */
export const CHECKIN_PHOTO_REQUIRED = true;

/** How the CEO dashboard greets the CEO: "Good evening, Mr. Sadique" and "…today, sir." */
export const CEO_NAME = 'Mr. Sadique';
export const CEO_SALUTATION = 'sir';

/** Construction stages for site progress updates (same order as `site_stage` in 005_construction.sql). */
export const SITE_STAGES: { value: import('./types').SiteStage; label: string; typical: number }[] = [
  { value: 'planning', label: 'Planning', typical: 5 },
  { value: 'foundation', label: 'Foundation', typical: 15 },
  { value: 'structure', label: 'Structure', typical: 40 },
  { value: 'roofing', label: 'Roofing', typical: 55 },
  { value: 'plastering', label: 'Plastering', typical: 70 },
  { value: 'finishing', label: 'Finishing', typical: 85 },
  { value: 'handover', label: 'Handover', typical: 100 },
];

export function siteStageLabel(stage: string): string {
  return SITE_STAGES.find((s) => s.value === stage)?.label ?? stage;
}

/** Photos per site update. Each is shrunk to about 90 KB. */
export const SITE_UPDATE_MAX_PHOTOS = 6;

/** While on duty and the app is open, send the location this often. */
export const LIVE_REPORT_EVERY_MS = 60_000;

/** On the live map, a location older than this shows as "stale". */
export const LIVE_STALE_AFTER_MIN = 10;
