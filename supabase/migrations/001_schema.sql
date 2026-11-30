-- FieldTrack (Meridian) · database schema
-- Run once on a fresh Supabase project: SQL Editor → New query → paste → Run.
-- Reminder and daily-job times use public.app_tz() (Asia/Kolkata).

-- =========================================================
-- Types
-- =========================================================
create type public.user_role as enum ('staff', 'head', 'ceo', 'admin');
create type public.interest_level as enum ('hot', 'warm', 'cold');
create type public.lead_stage as enum ('new', 'met', 'proposal', 'negotiation', 'won', 'lost');
create type public.meeting_type as enum ('demo', 'principal', 'management', 'follow_up_call', 'signing', 'other');
create type public.meeting_status as enum ('scheduled', 'done', 'no_show', 'cancelled');
create type public.invite_status as enum ('invited', 'accepted', 'declined');

-- =========================================================
-- Tables
-- =========================================================
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text,
  phone text,
  role public.user_role not null default 'staff',
  head_id uuid references public.profiles (id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 1),
  board text,
  students integer check (students is null or students >= 0),
  address text,
  district text,
  phone text,
  lat double precision,
  lng double precision,
  owner_id uuid references public.profiles (id) on delete set null,
  status text not null default 'prospect' check (status in ('prospect', 'lead', 'client')),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id),
  contact_name text not null check (length(trim(contact_name)) > 0),
  contact_role text,
  contact_phone text,
  contact_email text,
  interest public.interest_level not null default 'warm',
  programs text[] not null default '{}',
  expected_value numeric(12, 2) check (expected_value is null or expected_value >= 0),
  expected_month date,
  stage public.lead_stage not null default 'new',
  lost_reason text,
  source text not null default 'cold_visit',
  next_step text not null check (length(trim(next_step)) > 0),
  next_step_at timestamptz not null,
  notes text,
  won_at timestamptz,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lost_needs_reason check (stage <> 'lost' or length(trim(coalesce(lost_reason, ''))) > 0)
);

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null default auth.uid() references public.profiles (id),
  school_id uuid not null references public.schools (id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  accuracy_m double precision,
  distance_m double precision,
  verified boolean,
  photo_path text,
  note text,
  created_at timestamptz not null default now()
);

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id),
  lead_id uuid references public.leads (id) on delete set null,
  school_id uuid references public.schools (id) on delete set null,
  type public.meeting_type not null default 'demo',
  title text not null check (length(trim(title)) > 0),
  starts_at timestamptz not null,
  duration_min integer not null default 60 check (duration_min between 5 and 600),
  location text,
  notes text,
  status public.meeting_status not null default 'scheduled',
  outcome text,
  created_at timestamptz not null default now()
);

create table public.meeting_attendees (
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status public.invite_status not null default 'invited',
  responded_at timestamptz,
  primary key (meeting_id, user_id)
);

-- The live feed
create table public.activity (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  kind text not null,
  school_id uuid references public.schools (id) on delete cascade,
  lead_id uuid references public.leads (id) on delete cascade,
  meeting_id uuid references public.meetings (id) on delete cascade,
  summary text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null default '',
  url text not null default '/',
  push boolean not null default true,
  pushed_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create table public.reminders (
  id bigint generated always as identity primary key,
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('evening_before', 'hour_before', 'quarter_before', 'outcome', 'outcome_missing')),
  remind_at timestamptz not null,
  sent_at timestamptz,
  unique (meeting_id, user_id, kind)
);

create index schools_owner_idx on public.schools (owner_id);
create index leads_owner_idx on public.leads (owner_id);
create index leads_school_idx on public.leads (school_id);
create index leads_next_step_idx on public.leads (next_step_at) where stage not in ('won', 'lost');
create index visits_staff_idx on public.visits (staff_id, created_at desc);
create index visits_school_idx on public.visits (school_id);
create index meetings_owner_idx on public.meetings (owner_id);
create index meetings_starts_idx on public.meetings (starts_at);
create index meetings_lead_idx on public.meetings (lead_id);
create index attendees_user_idx on public.meeting_attendees (user_id);
create index activity_created_idx on public.activity (created_at desc);
create index activity_lead_idx on public.activity (lead_id);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index reminders_due_idx on public.reminders (remind_at) where sent_at is null;

-- =========================================================
-- Helpers (used by access rules and triggers)
-- =========================================================
create or replace function public.app_tz() returns text
language sql immutable as $$ select 'Asia/Kolkata'::text $$;

create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and active)
$$;

create or replace function public.my_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and active
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('ceo', 'admin'), false)
$$;

create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('head', 'ceo', 'admin'), false)
$$;

-- Can the signed-in person see (and work on) records owned by `target`?
-- Yourself; CEO/admin see everyone; a head sees their own team.
create or replace function public.can_see_user(target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select target is not null and public.is_active_user() and (
    target = auth.uid()
    or public.is_admin()
    or (public.my_role() = 'head'
        and exists (select 1 from profiles p where p.id = target and p.head_id = auth.uid()))
  )
$$;

create or replace function public.can_edit_meeting(m uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from meetings where id = m and public.can_see_user(owner_id))
$$;

create or replace function public.is_meeting_attendee(m uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from meeting_attendees where meeting_id = m and user_id = auth.uid())
$$;

create or replace function public.can_see_meeting(m uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_edit_meeting(m) or public.is_meeting_attendee(m)
$$;

create or replace function public.person_name(p uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(full_name, '') from profiles where id = p), 'Someone')
$$;

create or replace function public.head_of(p_user uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select h.id from profiles u join profiles h on h.id = u.head_id where u.id = p_user and h.active
$$;

create or replace function public.admins() returns table (id uuid)
language sql stable security definer set search_path = public as $$
  select p.id from profiles p where p.active and p.role in ('ceo', 'admin')
$$;

-- Everyone a leader can see: CEO/admin → all; head → self + team; staff → self.
create or replace function public.team_of(p_leader uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select t.id from profiles t join profiles l on l.id = p_leader
  where l.active and t.active and (l.role in ('ceo', 'admin') or t.id = l.id or t.head_id = l.id)
$$;

create or replace function public.distance_m(lat1 double precision, lng1 double precision,
                                             lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 2 * 6371000 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  )))
$$;

-- "Green Valley Public School" and "Green Valley School" both become "greenvalley".
create or replace function public.norm_name(x text) returns text
language sql immutable as $$
  select regexp_replace(
    regexp_replace(lower(coalesce(x, '')),
      '\m(the|school|schools|public|english|medium|higher|secondary|senior|hss|hs|cbse|icse|international|academy|vidyalaya)\M',
      '', 'g'),
    '[^a-z0-9]+', '', 'g')
$$;

create or replace function public.norm_phone(x text) returns text
language sql immutable as $$ select right(regexp_replace(coalesce(x, ''), '\D', '', 'g'), 10) $$;

create or replace function public.stage_label(s public.lead_stage) returns text
language sql immutable as $$
  select case s
    when 'new' then 'New lead' when 'met' then 'Meeting or demo done' when 'proposal' then 'Proposal sent'
    when 'negotiation' then 'Negotiation' when 'won' then 'Won' when 'lost' then 'Lost' end
$$;

create or replace function public.when_label(ts timestamptz) returns text
language sql stable as $$ select to_char(ts at time zone public.app_tz(), 'Dy FMDD Mon, FMHH12:MI AM') $$;

-- Queue an in-app notification (and a push, if the person has turned alerts on).
create or replace function public.notify(p_user uuid, p_title text, p_body text default '',
                                         p_url text default '/', p_push boolean default true)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  insert into notifications (user_id, title, body, url, push)
  select p_user, p_title, coalesce(p_body, ''), coalesce(p_url, '/'), p_push
  where exists (select 1 from profiles where id = p_user and active);
end $$;

-- Alert someone's head; staff with no head fall back to the CEO and admins.
create or replace function public.notify_head(p_user uuid, p_title text, p_body text,
                                              p_url text, p_push boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare v_head uuid := public.head_of(p_user);
begin
  if v_head is not null then
    perform public.notify(v_head, p_title, p_body, p_url, p_push);
  else
    perform public.notify(a.id, p_title, p_body, p_url, p_push)
    from public.admins() a where a.id is distinct from p_user;
  end if;
end $$;

-- =========================================================
-- Guards
-- =========================================================
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email,
          coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''),
                   nullif(new.raw_user_meta_data ->> 'name', ''),
                   split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Only the CEO/admin may change roles, heads or access. Server-side code (no signed-in user) may.
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin()
     and (new.role is distinct from old.role or new.head_id is distinct from old.head_id
          or new.active is distinct from old.active or new.email is distinct from old.email) then
    raise exception 'Only the CEO or an admin can change roles, heads or access';
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
for each row execute function public.guard_profile();

-- Reassigning a school, lead or meeting needs a head (for their team) or the CEO/admin.
-- Claiming an unowned school for yourself is allowed.
create or replace function public.guard_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.owner_id is distinct from old.owner_id
     and not (old.owner_id is null and new.owner_id = auth.uid())
     and not (public.is_admin() or (public.my_role() = 'head' and public.can_see_user(new.owner_id))) then
    raise exception 'Only a head or the CEO can reassign this';
  end if;
  return new;
end $$;

create trigger schools_guard_owner before update on public.schools
for each row execute function public.guard_owner();
create trigger leads_guard_owner before update on public.leads
for each row execute function public.guard_owner();
create trigger meetings_guard_owner before update on public.meetings
for each row execute function public.guard_owner();

-- =========================================================
-- Leads: ownership, stage tracking, alerts
-- =========================================================
create or replace function public.leads_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
begin
  if tg_op = 'INSERT' and auth.uid() is not null and not public.is_manager() then
    select owner_id into v_owner from schools where id = new.school_id;
    if v_owner is not null and v_owner <> new.owner_id then
      raise exception 'This school is already with %. Ask your head to reassign it.', public.person_name(v_owner);
    end if;
  end if;
  new.updated_at := now();
  new.last_activity_at := now();
  if new.stage = 'won' then
    if tg_op = 'INSERT' then
      new.won_at := now();
    elsif old.stage is distinct from 'won' then
      new.won_at := now();
    end if;
  else
    new.won_at := null;
  end if;
  if new.stage <> 'lost' then new.lost_reason := null; end if;
  return new;
end $$;

create trigger leads_before before insert or update on public.leads
for each row execute function public.leads_before();

create or replace function public.leads_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := coalesce(auth.uid(), new.owner_id);
  v_school text;
  v_head uuid := public.head_of(new.owner_id);
  v_title text;
  v_body text;
  v_url text := '/leads/' || new.id;
begin
  select name into v_school from schools where id = new.school_id;
  update schools
     set owner_id = coalesce(owner_id, new.owner_id),
         status = case when status = 'client' then status else 'lead' end
   where id = new.school_id;

  insert into activity (actor_id, kind, school_id, lead_id, summary, data)
  values (v_actor, 'lead_created', new.school_id, new.id,
          public.person_name(v_actor) || ' marked a ' || initcap(new.interest::text) || ' lead at ' || v_school,
          jsonb_build_object('interest', new.interest, 'owner_id', new.owner_id));

  v_title := case when new.interest = 'hot' then 'Hot lead: ' else 'New lead: ' end || v_school;
  v_body := public.person_name(new.owner_id) || ' · next: ' || new.next_step;

  -- Every new lead → the staff member's head. Hot leads (or staff with no head) → CEO and admins too.
  if v_head is not null and v_head <> v_actor then
    perform public.notify(v_head, v_title, v_body, v_url);
  end if;
  if new.interest = 'hot' or v_head is null then
    perform public.notify(a.id, v_title, v_body, v_url)
    from public.admins() a where a.id is distinct from v_actor and a.id is distinct from v_head;
  end if;
  return null;
end $$;

create trigger leads_after_insert after insert on public.leads
for each row execute function public.leads_after_insert();

create or replace function public.leads_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := coalesce(auth.uid(), new.owner_id);
  v_school text;
  v_head uuid := public.head_of(new.owner_id);
  v_url text := '/leads/' || new.id;
begin
  select name into v_school from schools where id = new.school_id;

  if new.stage is distinct from old.stage then
    if new.stage = 'won' then
      update schools set status = 'client' where id = new.school_id;
      insert into activity (actor_id, kind, school_id, lead_id, summary)
      values (v_actor, 'deal_won', new.school_id, new.id,
              public.person_name(new.owner_id) || ' won the deal at ' || v_school);
      -- The whole team hears about a win.
      perform public.notify(p.id, 'Deal won: ' || v_school,
                            public.person_name(new.owner_id) || ' closed it. Well done!', v_url)
      from profiles p where p.active and p.id <> v_actor;
    else
      insert into activity (actor_id, kind, school_id, lead_id, summary, data)
      values (v_actor, 'stage_changed', new.school_id, new.id,
              public.person_name(v_actor) || ' moved ' || v_school || ' to ' || public.stage_label(new.stage)
              || case when new.stage = 'lost' then ' (' || coalesce(new.lost_reason, '') || ')' else '' end,
              jsonb_build_object('from', old.stage, 'to', new.stage));
    end if;
  end if;

  if new.interest = 'hot' and old.interest <> 'hot' and new.stage not in ('won', 'lost') then
    insert into activity (actor_id, kind, school_id, lead_id, summary)
    values (v_actor, 'interest_changed', new.school_id, new.id,
            public.person_name(v_actor) || ' marked ' || v_school || ' as a Hot lead');
    if v_head is not null and v_head <> v_actor then
      perform public.notify(v_head, 'Now a hot lead: ' || v_school, public.person_name(new.owner_id), v_url);
    end if;
    perform public.notify(a.id, 'Now a hot lead: ' || v_school, public.person_name(new.owner_id), v_url)
    from public.admins() a where a.id is distinct from v_actor and a.id is distinct from v_head;
  end if;

  if new.owner_id is distinct from old.owner_id then
    update schools set owner_id = new.owner_id where id = new.school_id;
    insert into activity (actor_id, kind, school_id, lead_id, summary)
    values (v_actor, 'reassigned', new.school_id, new.id,
            public.person_name(v_actor) || ' gave ' || v_school || ' to ' || public.person_name(new.owner_id));
    perform public.notify(new.owner_id, 'Lead assigned to you: ' || v_school,
                          'From ' || public.person_name(v_actor), v_url);
  end if;
  return null;
end $$;

create trigger leads_after_update after update on public.leads
for each row execute function public.leads_after_update();

-- =========================================================
-- Visits: distance check against the school's saved location
-- =========================================================
create or replace function public.visits_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_lat double precision; v_lng double precision;
begin
  select lat, lng into v_lat, v_lng from schools where id = new.school_id;
  if v_lat is not null and v_lng is not null then
    new.distance_m := round(public.distance_m(new.lat, new.lng, v_lat, v_lng));
    new.verified := new.distance_m <= 200;
  else
    -- First visit to a school with no location: this visit sets it.
    update schools set lat = new.lat, lng = new.lng where id = new.school_id;
    new.distance_m := null;
    new.verified := null;
  end if;
  return new;
end $$;

create trigger visits_before_insert before insert on public.visits
for each row execute function public.visits_before_insert();

create or replace function public.visits_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_school text;
begin
  select name into v_school from schools where id = new.school_id;
  insert into activity (actor_id, kind, school_id, summary, data)
  values (new.staff_id, 'check_in', new.school_id,
          public.person_name(new.staff_id) || ' checked in at ' || v_school,
          jsonb_build_object('visit_id', new.id, 'distance_m', new.distance_m, 'verified', new.verified,
                             'has_photo', new.photo_path is not null));
  update leads set last_activity_at = now()
   where school_id = new.school_id and owner_id = new.staff_id and stage not in ('won', 'lost');
  return null;
end $$;

create trigger visits_after_insert after insert on public.visits
for each row execute function public.visits_after_insert();

-- =========================================================
-- Meetings, invitations and reminders
-- =========================================================
create or replace function public.schedule_meeting_reminders(p_meeting uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.meetings%rowtype;
  tz text := public.app_tz();
  v_evening timestamptz;
  v_head uuid;
begin
  select * into m from meetings where id = p_meeting;
  if not found then return; end if;
  delete from reminders where meeting_id = p_meeting and sent_at is null;
  if m.status <> 'scheduled' then return; end if;

  v_evening := (((m.starts_at at time zone tz)::date - 1) + time '19:00') at time zone tz;

  insert into reminders (meeting_id, user_id, kind, remind_at)
  select m.id, a.user_id, k.kind, k.at
  from meeting_attendees a
  join profiles p on p.id = a.user_id and p.active
  cross join lateral (values
    ('evening_before', v_evening),
    ('hour_before', m.starts_at - interval '1 hour'),
    ('quarter_before', case when p.role = 'staff' or a.user_id = m.owner_id
                            then m.starts_at - interval '15 minutes' end),
    ('outcome', case when a.user_id = m.owner_id
                     then m.starts_at + make_interval(mins => m.duration_min) end)
  ) as k(kind, at)
  where a.meeting_id = m.id and a.status = 'accepted' and k.at is not null and k.at > now()
  on conflict (meeting_id, user_id, kind) do update set remind_at = excluded.remind_at, sent_at = null;

  -- The owner's head hears if the outcome is still missing a day later.
  v_head := public.head_of(m.owner_id);
  if v_head is not null and m.starts_at + interval '1 day' > now() then
    insert into reminders (meeting_id, user_id, kind, remind_at)
    values (m.id, v_head, 'outcome_missing', m.starts_at + interval '1 day')
    on conflict (meeting_id, user_id, kind) do update set remind_at = excluded.remind_at, sent_at = null;
  end if;
end $$;

create or replace function public.meetings_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_actor uuid := coalesce(auth.uid(), new.owner_id);
begin
  insert into meeting_attendees (meeting_id, user_id, status, responded_at)
  values (new.id, new.owner_id, 'accepted', now())
  on conflict (meeting_id, user_id) do update set status = 'accepted';

  insert into activity (actor_id, kind, school_id, lead_id, meeting_id, summary)
  values (v_actor, 'meeting_scheduled', new.school_id, new.lead_id, new.id,
          public.person_name(v_actor) || ' scheduled ' || new.title || ' · ' || public.when_label(new.starts_at));

  if new.owner_id <> v_actor then
    perform public.notify(new.owner_id, 'Meeting assigned to you: ' || new.title,
                          public.when_label(new.starts_at) || coalesce(' · ' || new.location, ''),
                          '/meetings/' || new.id);
  end if;
  return null;
end $$;

create trigger meetings_after_insert after insert on public.meetings
for each row execute function public.meetings_after_insert();

create or replace function public.meetings_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_actor uuid := coalesce(auth.uid(), new.owner_id);
begin
  if new.status = 'scheduled' and old.status = 'scheduled'
     and (new.starts_at is distinct from old.starts_at or new.duration_min is distinct from old.duration_min) then
    perform public.schedule_meeting_reminders(new.id);
    if new.starts_at is distinct from old.starts_at then
      perform public.notify(a.user_id, 'Meeting moved: ' || new.title, 'Now ' || public.when_label(new.starts_at),
                            '/meetings/' || new.id)
      from meeting_attendees a
      where a.meeting_id = new.id and a.status <> 'declined' and a.user_id <> v_actor;
    end if;
  end if;

  if new.status is distinct from old.status then
    delete from reminders where meeting_id = new.id and sent_at is null;
    if new.status = 'cancelled' then
      perform public.notify(a.user_id, 'Meeting cancelled: ' || new.title, public.when_label(new.starts_at),
                            '/meetings/' || new.id)
      from meeting_attendees a
      where a.meeting_id = new.id and a.status <> 'declined' and a.user_id <> v_actor;
    elsif new.status in ('done', 'no_show') then
      insert into activity (actor_id, kind, school_id, lead_id, meeting_id, summary)
      values (v_actor, 'meeting_outcome', new.school_id, new.lead_id, new.id,
              public.person_name(v_actor) || ' logged ' || new.title || ': '
              || case when new.status = 'no_show' then 'did not happen'
                      else left(coalesce(nullif(trim(new.outcome), ''), 'done'), 140) end);
    elsif new.status = 'scheduled' then
      perform public.schedule_meeting_reminders(new.id);
    end if;
  end if;
  return null;
end $$;

create trigger meetings_after_update after update on public.meetings
for each row execute function public.meetings_after_update();

create or replace function public.attendees_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare m public.meetings%rowtype;
begin
  select * into m from meetings where id = new.meeting_id;
  if new.user_id <> m.owner_id and new.status = 'invited' then
    perform public.notify(new.user_id, 'Meeting request: ' || m.title,
                          public.when_label(m.starts_at) || coalesce(' · ' || m.location, '')
                          || ' · from ' || public.person_name(m.owner_id),
                          '/meetings/' || m.id);
  end if;
  perform public.schedule_meeting_reminders(new.meeting_id);
  return null;
end $$;

create trigger attendees_after_insert after insert on public.meeting_attendees
for each row execute function public.attendees_after_insert();

create or replace function public.attendees_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare m public.meetings%rowtype;
begin
  if new.status is not distinct from old.status then return null; end if;
  select * into m from meetings where id = new.meeting_id;
  if new.user_id <> m.owner_id and new.status in ('accepted', 'declined') then
    perform public.notify(m.owner_id, public.person_name(new.user_id) || ' ' || new.status::text || ': ' || m.title,
                          public.when_label(m.starts_at), '/meetings/' || m.id);
  end if;
  perform public.schedule_meeting_reminders(new.meeting_id);
  return null;
end $$;

create trigger attendees_after_update after update on public.meeting_attendees
for each row execute function public.attendees_after_update();

create or replace function public.attendees_after_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from reminders where meeting_id = old.meeting_id and user_id = old.user_id and sent_at is null;
  return null;
end $$;

create trigger attendees_after_delete after delete on public.meeting_attendees
for each row execute function public.attendees_after_delete();

-- =========================================================
-- Scheduled jobs (003_jobs.sql runs these on a timer)
-- =========================================================
create or replace function public.process_due_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n integer := 0;
  v_when text;
  v_url text;
begin
  for r in
    select rm.id, rm.kind, rm.user_id, m.id as meeting_id, m.title, m.starts_at, m.location,
           m.owner_id, m.status
    from reminders rm join meetings m on m.id = rm.meeting_id
    where rm.sent_at is null and rm.remind_at <= now()
    order by rm.remind_at
    limit 200
    for update of rm skip locked
  loop
    v_when := to_char(r.starts_at at time zone public.app_tz(), 'FMHH12:MI AM');
    v_url := '/meetings/' || r.meeting_id;
    if r.status = 'scheduled' then
      if r.kind = 'evening_before' and r.starts_at > now() then
        perform public.notify(r.user_id, 'Tomorrow ' || v_when || ': ' || r.title, coalesce(r.location, ''), v_url);
      elsif r.kind = 'hour_before' and r.starts_at > now() then
        perform public.notify(r.user_id, 'In 1 hour: ' || r.title, v_when || coalesce(' · ' || r.location, ''), v_url);
      elsif r.kind = 'quarter_before' and r.starts_at > now() then
        perform public.notify(r.user_id, 'In 15 minutes: ' || r.title, v_when || coalesce(' · ' || r.location, ''), v_url);
      elsif r.kind = 'outcome' then
        perform public.notify(r.user_id, 'How did it go?', 'Log the outcome and next step for ' || r.title, v_url);
      elsif r.kind = 'outcome_missing' then
        perform public.notify(r.user_id, 'Outcome not logged',
                              public.person_name(r.owner_id) || ' has not logged the outcome of ' || r.title, v_url);
      end if;
    end if;
    update reminders set sent_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- 8:30 am: each person's day, and the team's day for heads and the CEO.
create or replace function public.morning_briefing() returns void
language plpgsql security definer set search_path = public as $$
declare
  tz text := public.app_tz();
  d0 timestamptz := date_trunc('day', now() at time zone tz) at time zone tz;
  d1 timestamptz := d0 + interval '1 day';
  p record;
  v_meet integer; v_due integer; v_over integer;
  v_team_meet integer; v_visits integer; v_leads integer; v_hot integer;
begin
  for p in select id, role from profiles where active loop
    if p.role in ('staff', 'head') then
      select count(*) into v_meet
      from meetings m join meeting_attendees a on a.meeting_id = m.id and a.user_id = p.id and a.status = 'accepted'
      where m.status = 'scheduled' and m.starts_at >= d0 and m.starts_at < d1;
      select count(*) filter (where next_step_at >= d0 and next_step_at < d1),
             count(*) filter (where next_step_at < d0)
        into v_due, v_over
      from leads where owner_id = p.id and stage not in ('won', 'lost');
      if v_meet + v_due + v_over > 0 then
        perform public.notify(p.id, 'Your day',
          v_meet || ' meeting(s), ' || v_due || ' follow-up(s) due'
          || case when v_over > 0 then ', ' || v_over || ' overdue' else '' end, '/');
      end if;
    end if;

    if p.role in ('head', 'ceo', 'admin') then
      select count(*) into v_team_meet from meetings
       where status = 'scheduled' and starts_at >= d0 and starts_at < d1
         and owner_id in (select public.team_of(p.id));
      select count(*) into v_visits from visits
       where created_at >= d0 - interval '1 day' and created_at < d0
         and staff_id in (select public.team_of(p.id));
      select count(*), count(*) filter (where interest = 'hot') into v_leads, v_hot from leads
       where created_at >= d0 - interval '1 day' and created_at < d0
         and owner_id in (select public.team_of(p.id));
      perform public.notify(p.id, 'Team today: ' || v_team_meet || ' meeting(s)',
        'Yesterday: ' || v_visits || ' visits, ' || v_leads || ' new leads (' || v_hot || ' hot)', '/');
    end if;
  end loop;
end $$;

-- 9 am: overdue follow-ups (owner, then head after a day) and hot leads going cold.
create or replace function public.overdue_followups() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select l.owner_id, count(*) as n, (array_agg(s.name order by l.next_step_at))[1] as oldest
    from leads l
    join schools s on s.id = l.school_id
    join profiles p on p.id = l.owner_id and p.active
    where l.stage not in ('won', 'lost') and l.next_step_at < now()
    group by l.owner_id
  loop
    perform public.notify(r.owner_id,
      r.n || case when r.n = 1 then ' follow-up overdue' else ' follow-ups overdue' end,
      'Oldest: ' || r.oldest, '/leads?tab=overdue');
  end loop;

  for r in
    select p.head_id, count(*) as n, string_agg(distinct p.full_name, ', ') as names
    from leads l join profiles p on p.id = l.owner_id and p.active
    where l.stage not in ('won', 'lost') and l.next_step_at < now() - interval '1 day'
      and p.head_id is not null
    group by p.head_id
  loop
    perform public.notify(r.head_id, r.n || ' follow-up(s) overdue by more than a day', r.names, '/leads?tab=overdue');
  end loop;

  -- Fires once, on the 7th day without activity.
  for r in
    select l.id, l.owner_id, s.name as school, p.full_name as owner_name
    from leads l join schools s on s.id = l.school_id join profiles p on p.id = l.owner_id
    where l.interest = 'hot' and l.stage not in ('won', 'lost')
      and l.last_activity_at < now() - interval '7 days'
      and l.last_activity_at >= now() - interval '8 days'
  loop
    perform public.notify_head(r.owner_id, 'Hot lead going cold: ' || r.school,
                               'No activity for 7 days · ' || r.owner_name, '/leads/' || r.id);
  end loop;
end $$;

-- 1 pm, Monday to Saturday: staff with no visit logged yet.
create or replace function public.no_visit_check() returns void
language plpgsql security definer set search_path = public as $$
declare
  tz text := public.app_tz();
  d0 timestamptz := date_trunc('day', now() at time zone tz) at time zone tz;
  r record;
begin
  if extract(isodow from now() at time zone tz) = 7 then return; end if;
  for r in
    select p.head_id, string_agg(p.full_name, ', ' order by p.full_name) as names
    from profiles p
    where p.active and p.role = 'staff'
      and not exists (select 1 from visits v where v.staff_id = p.id and v.created_at >= d0)
    group by p.head_id
  loop
    if r.head_id is not null then
      perform public.notify(r.head_id, 'No visits logged yet today', r.names, '/');
    else
      perform public.notify(a.id, 'No visits logged yet today', r.names, '/') from public.admins() a;
    end if;
  end loop;
end $$;

-- 7 pm: the day's numbers for the CEO and admins.
create or replace function public.daily_summary() returns void
language plpgsql security definer set search_path = public as $$
declare
  tz text := public.app_tz();
  d0 timestamptz := date_trunc('day', now() at time zone tz) at time zone tz;
  v_visits integer; v_leads integer; v_hot integer; v_meet integer; v_won integer;
begin
  select count(*) into v_visits from visits where created_at >= d0;
  select count(*), count(*) filter (where interest = 'hot') into v_leads, v_hot from leads where created_at >= d0;
  select count(*) into v_meet from meetings
   where status <> 'cancelled' and starts_at >= d0 and starts_at < d0 + interval '1 day';
  select count(*) into v_won from leads where stage = 'won' and won_at >= d0;
  perform public.notify(a.id, 'Today at Meridian',
    format('%s visits · %s new leads (%s hot) · %s meetings · %s won', v_visits, v_leads, v_hot, v_meet, v_won), '/')
  from public.admins() a;
end $$;

-- =========================================================
-- Functions the app calls
-- =========================================================
create or replace function public.nearby_schools(p_lat double precision, p_lng double precision, p_limit integer default 15)
returns table (id uuid, name text, district text, owner_id uuid, owner_name text, status text, meters double precision)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.district, s.owner_id, p.full_name, s.status,
         round(public.distance_m(p_lat, p_lng, s.lat, s.lng))
  from schools s left join profiles p on p.id = s.owner_id
  where public.is_active_user() and s.lat is not null and s.lng is not null
  order by public.distance_m(p_lat, p_lng, s.lat, s.lng)
  limit least(greatest(p_limit, 1), 50)
$$;

create or replace function public.find_duplicate_schools(p_name text, p_lat double precision default null,
                                                         p_lng double precision default null, p_phone text default null)
returns table (id uuid, name text, district text, owner_id uuid, owner_name text, meters double precision, reason text)
language sql stable security definer set search_path = public as $$
  with q as (select public.norm_name(p_name) as n, public.norm_phone(p_phone) as ph)
  select s.id, s.name, s.district, s.owner_id, p.full_name,
         round(public.distance_m(p_lat, p_lng, s.lat, s.lng)),
         case
           when public.norm_name(s.name) = q.n then 'Same name'
           when length(q.ph) = 10 and public.norm_phone(s.phone) = q.ph then 'Same phone number'
           when public.distance_m(p_lat, p_lng, s.lat, s.lng) <= 200 then 'Within 200 m of you'
           else 'Similar name'
         end
  from schools s cross join q left join profiles p on p.id = s.owner_id
  where public.is_active_user() and (
    (length(q.n) > 0 and public.norm_name(s.name) = q.n)
    or (length(q.n) >= 5 and (position(q.n in public.norm_name(s.name)) > 0
                              or position(public.norm_name(s.name) in q.n) > 0)
        and length(public.norm_name(s.name)) >= 5)
    or (length(q.ph) = 10 and public.norm_phone(s.phone) = q.ph)
    or (p_lat is not null and s.lat is not null and public.distance_m(p_lat, p_lng, s.lat, s.lng) <= 200)
  )
  order by 6 nulls last
  limit 10
$$;

-- A staff member found a school someone else owns: ask their head to reassign it.
create or replace function public.request_school_access(p_school uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text; v_owner uuid;
begin
  if not public.is_active_user() then raise exception 'Not allowed'; end if;
  select name, owner_id into v_name, v_owner from schools where id = p_school;
  if v_name is null then raise exception 'School not found'; end if;
  perform public.notify_head(auth.uid(), 'Reassign ' || v_name || '?',
    public.person_name(auth.uid()) || ' wants to work this school, now with '
    || case when v_owner is null then 'nobody' else public.person_name(v_owner) end
    || coalesce('. Note: ' || nullif(trim(p_note), ''), ''),
    '/leads?school=' || p_school);
end $$;

create or replace function public.send_test_notification() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_user() then raise exception 'Not allowed'; end if;
  perform public.notify(auth.uid(), 'Test alert', 'Alerts are working on this device.', '/me');
end $$;

-- Numbers for the home dashboard, scoped to whoever is asking.
create or replace function public.dashboard_summary() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  tz text := public.app_tz();
  d0 timestamptz := date_trunc('day', now() at time zone tz) at time zone tz;
  m0 timestamptz := date_trunc('month', now() at time zone tz) at time zone tz;
  v_team uuid[];
begin
  if not public.is_active_user() then raise exception 'Not allowed'; end if;
  select coalesce(array_agg(t), '{}') into v_team from public.team_of(auth.uid()) as t;

  return jsonb_build_object(
    'visits_today', (select count(*) from visits where staff_id = any (v_team) and created_at >= d0),
    'leads_today', (select count(*) from leads where owner_id = any (v_team) and created_at >= d0),
    'hot_today', (select count(*) from leads where owner_id = any (v_team) and created_at >= d0 and interest = 'hot'),
    'meetings_today', (select count(*) from meetings where owner_id = any (v_team) and status <> 'cancelled'
                         and starts_at >= d0 and starts_at < d0 + interval '1 day'),
    'won_month', (select count(*) from leads where owner_id = any (v_team) and stage = 'won' and won_at >= m0),
    'won_value_month', (select coalesce(sum(expected_value), 0) from leads
                          where owner_id = any (v_team) and stage = 'won' and won_at >= m0),
    'pipeline', (
      select coalesce(jsonb_agg(jsonb_build_object('stage', s.stage, 'count', s.n, 'value', s.v) order by s.ord), '[]'::jsonb)
      from (
        select l.stage, array_position(enum_range(null::public.lead_stage), l.stage) as ord,
               count(*) as n, coalesce(sum(l.expected_value), 0) as v
        from leads l where l.owner_id = any (v_team)
        group by l.stage
      ) s
    ),
    'staff', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.full_name, 'role', p.role,
        'visits_today', (select count(*) from visits v where v.staff_id = p.id and v.created_at >= d0),
        'leads_today', (select count(*) from leads l where l.owner_id = p.id and l.created_at >= d0),
        'leads_month', (select count(*) from leads l where l.owner_id = p.id and l.created_at >= m0),
        'won_month', (select count(*) from leads l where l.owner_id = p.id and l.stage = 'won' and l.won_at >= m0),
        'overdue', (select count(*) from leads l where l.owner_id = p.id and l.stage not in ('won', 'lost')
                      and l.next_step_at < now())
      ) order by p.full_name), '[]'::jsonb)
      from profiles p where p.id = any (v_team) and p.role in ('staff', 'head')
    ),
    'checkins', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', v.id, 'lat', v.lat, 'lng', v.lng, 'at', v.created_at, 'verified', v.verified,
        'distance_m', v.distance_m, 'staff', p.full_name, 'school', s.name, 'school_id', s.id
      ) order by v.created_at desc), '[]'::jsonb)
      from visits v join profiles p on p.id = v.staff_id join schools s on s.id = v.school_id
      where v.staff_id = any (v_team) and v.created_at >= d0
    )
  );
end $$;

-- Internal functions must not be callable from the app.
revoke execute on function public.notify(uuid, text, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.notify_head(uuid, text, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.schedule_meeting_reminders(uuid) from public, anon, authenticated;
revoke execute on function public.process_due_reminders() from public, anon, authenticated;
revoke execute on function public.morning_briefing() from public, anon, authenticated;
revoke execute on function public.overdue_followups() from public, anon, authenticated;
revoke execute on function public.no_visit_check() from public, anon, authenticated;
revoke execute on function public.daily_summary() from public, anon, authenticated;
revoke execute on function public.team_of(uuid) from public, anon, authenticated;
revoke execute on function public.admins() from public, anon, authenticated;

-- =========================================================
-- Access rules (row-level security)
-- =========================================================
alter table public.profiles enable row level security;
alter table public.schools enable row level security;
alter table public.leads enable row level security;
alter table public.visits enable row level security;
alter table public.meetings enable row level security;
alter table public.meeting_attendees enable row level security;
alter table public.activity enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.reminders enable row level security; -- no policies: server only

-- Everyone on the team can see names and roles; only you (or the CEO/admin) edit a profile.
create policy "profiles: read" on public.profiles for select to authenticated
  using (public.is_active_user());
create policy "profiles: update" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- The school list is shared so duplicates can be spotted; leads and contacts are not.
create policy "schools: read" on public.schools for select to authenticated
  using (public.is_active_user());
create policy "schools: add" on public.schools for insert to authenticated
  with check (public.is_active_user() and (owner_id is null or public.can_see_user(owner_id)));
create policy "schools: edit" on public.schools for update to authenticated
  using (public.can_see_user(owner_id) or (owner_id is null and public.is_active_user()))
  with check (public.is_active_user());

create policy "leads: read" on public.leads for select to authenticated
  using (public.can_see_user(owner_id));
create policy "leads: add" on public.leads for insert to authenticated
  with check (public.can_see_user(owner_id));
create policy "leads: edit" on public.leads for update to authenticated
  using (public.can_see_user(owner_id))
  with check (public.can_see_user(owner_id));
create policy "leads: delete" on public.leads for delete to authenticated
  using (public.is_admin());

create policy "visits: read" on public.visits for select to authenticated
  using (public.can_see_user(staff_id));
create policy "visits: add" on public.visits for insert to authenticated
  with check (staff_id = auth.uid() and public.is_active_user());
create policy "visits: delete" on public.visits for delete to authenticated
  using (public.is_admin());

create policy "meetings: read" on public.meetings for select to authenticated
  using (public.can_see_user(owner_id) or public.is_meeting_attendee(id));
create policy "meetings: add" on public.meetings for insert to authenticated
  with check (public.can_see_user(owner_id));
create policy "meetings: edit" on public.meetings for update to authenticated
  using (public.can_see_user(owner_id))
  with check (public.can_see_user(owner_id));
create policy "meetings: delete" on public.meetings for delete to authenticated
  using (public.can_see_user(owner_id));

create policy "attendees: read" on public.meeting_attendees for select to authenticated
  using (public.can_see_meeting(meeting_id));
create policy "attendees: add" on public.meeting_attendees for insert to authenticated
  with check (public.can_edit_meeting(meeting_id));
create policy "attendees: respond" on public.meeting_attendees for update to authenticated
  using (user_id = auth.uid() or public.can_edit_meeting(meeting_id))
  with check (user_id = auth.uid() or public.can_edit_meeting(meeting_id));
create policy "attendees: remove" on public.meeting_attendees for delete to authenticated
  using (public.can_edit_meeting(meeting_id));

create policy "activity: read" on public.activity for select to authenticated
  using (public.can_see_user(actor_id));

create policy "notifications: read own" on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "notifications: mark own read" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications: delete own" on public.notifications for delete to authenticated
  using (user_id = auth.uid());

create policy "push: own devices" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- =========================================================
-- Live updates and photo storage
-- =========================================================
alter publication supabase_realtime add table public.activity, public.notifications;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visit-photos', 'visit-photos', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Photos live under <staff user id>/<file>.jpg
create policy "visit photos: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'visit-photos'
              and (storage.foldername(name))[1] = auth.uid()::text
              and public.is_active_user());
create policy "visit photos: read" on storage.objects for select to authenticated
  using (bucket_id = 'visit-photos'
         and public.can_see_user(((storage.foldername(name))[1])::uuid));
