// Placeholder list: replace with Meridian's real programs (an open question in the brief).
export const PROGRAMS = ['Coding', 'Robotics', 'Artificial Intelligence', 'STEM lab', 'Teacher training'];

export const BOARDS = ['CBSE', 'ICSE', 'State board', 'IGCSE / IB', 'Other'];

export const CONTACT_ROLES = ['Principal', 'Vice Principal', 'Correspondent', 'Manager', 'Chairman', 'Teacher', 'Other'];

export const LEAD_SOURCES = [
  { value: 'cold_visit', label: 'Cold visit' },
  { value: 'referral', label: 'Referral' },
  { value: 'event', label: 'Event' },
  { value: 'inbound', label: 'Inbound call' },
  { value: 'other', label: 'Other' },
];

export const LOST_REASONS = ['Budget', 'Chose a competitor', 'Timing', 'Not interested', 'Other'];

/** A check-in counts as "at the school" within this distance (also set in 001_schema.sql). */
export const CHECKIN_RADIUS_M = 200;

/** Ask for a photo on every check-in as proof of visit. */
export const CHECKIN_PHOTO_REQUIRED = true;

/** How the CEO dashboard greets the CEO: "Good evening, Mr. Sadique" and "…today, sir." */
export const CEO_NAME = 'Mr. Sadique';
export const CEO_SALUTATION = 'sir';
