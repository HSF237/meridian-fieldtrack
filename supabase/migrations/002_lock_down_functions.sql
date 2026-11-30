-- FieldTrack · lock down function permissions (fixes Supabase security advisor warnings)
-- Run after 001_schema.sql. Nothing in public is callable while signed out, and signed-in
-- users can call only the access-rule helpers and the functions the app uses.

-- Pure helpers get a fixed search_path.
alter function public.app_tz() set search_path = '';
alter function public.distance_m(double precision, double precision, double precision, double precision) set search_path = '';
alter function public.norm_name(text) set search_path = '';
alter function public.norm_phone(text) set search_path = '';
alter function public.stage_label(public.lead_stage) set search_path = '';
alter function public.when_label(timestamptz) set search_path = '';

-- Signed-out visitors can call nothing. (Access rules only apply to signed-in users.)
revoke execute on all functions in schema public from public, anon;

-- Trigger functions and internal lookups are for the database itself.
revoke execute on function
  public.handle_new_user(),
  public.guard_profile(),
  public.guard_owner(),
  public.leads_before(),
  public.leads_after_insert(),
  public.leads_after_update(),
  public.visits_before_insert(),
  public.visits_after_insert(),
  public.meetings_after_insert(),
  public.meetings_after_update(),
  public.attendees_after_insert(),
  public.attendees_after_update(),
  public.attendees_after_delete(),
  public.person_name(uuid),
  public.head_of(uuid)
from authenticated;

-- Still callable by signed-in users, on purpose:
--   access-rule helpers: is_active_user, my_role, is_admin, is_manager, can_see_user,
--                        can_edit_meeting, is_meeting_attendee, can_see_meeting
--   app functions:       nearby_schools, find_duplicate_schools, request_school_access,
--                        send_test_notification, dashboard_summary
--   formatting helpers:  app_tz, distance_m, norm_name, norm_phone, stage_label, when_label
