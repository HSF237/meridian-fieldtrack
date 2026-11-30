-- Meridian FieldTrack · construction sites: progress updates and live staff location
-- Run after 001–004. The `schools` table now holds construction sites (client plots and
-- projects); its `board` column holds the site type and `students` the area in sq ft.

-- =========================================================
-- Wording for construction
-- =========================================================
create or replace function public.stage_label(s public.lead_stage) returns text
language sql immutable set search_path = '' as $$
  select case s
    when 'new' then 'New lead' when 'met' then 'Site visit done' when 'proposal' then 'Quotation sent'
    when 'negotiation' then 'Negotiation' when 'won' then 'Won' when 'lost' then 'Lost' end
$$;

create or replace function public.request_school_access(p_school uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text; v_owner uuid;
begin
  if not public.is_active_user() then raise exception 'Not allowed'; end if;
  select name, owner_id into v_name, v_owner from schools where id = p_school;
  if v_name is null then raise exception 'Site not found'; end if;
  perform public.notify_head(auth.uid(), 'Reassign ' || v_name || '?',
    public.person_name(auth.uid()) || ' wants to work this site, now with '
    || case when v_owner is null then 'nobody' else public.person_name(v_owner) end
    || coalesce('. Note: ' || nullif(trim(p_note), ''), ''),
    '/leads?school=' || p_school);
end $$;

-- =========================================================
-- Site progress updates
-- =========================================================
create type public.site_stage as enum
  ('planning', 'foundation', 'structure', 'roofing', 'plastering', 'finishing', 'handover');

create table public.site_updates (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.schools (id) on delete cascade,
  staff_id uuid not null default auth.uid() references public.profiles (id),
  stage public.site_stage not null,
  progress integer not null check (progress between 0 and 100),
  workers integer check (workers is null or workers between 0 and 2000),
  materials text,
  issue text,
  note text,
  photos text[] not null default '{}',
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now()
);

create index site_updates_site_idx on public.site_updates (site_id, created_at desc);
create index site_updates_staff_idx on public.site_updates (staff_id, created_at desc);
create index site_updates_created_idx on public.site_updates (created_at desc);

alter table public.activity add column if not exists update_id uuid references public.site_updates (id) on delete cascade;

create or replace function public.site_stage_label(s public.site_stage) returns text
language sql immutable set search_path = '' as $$
  select case s
    when 'planning' then 'Planning' when 'foundation' then 'Foundation' when 'structure' then 'Structure'
    when 'roofing' then 'Roofing' when 'plastering' then 'Plastering' when 'finishing' then 'Finishing'
    when 'handover' then 'Handover' end
$$;

create or replace function public.site_updates_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_site text;
  v_issue text := nullif(trim(coalesce(new.issue, '')), '');
  v_url text := '/sites/' || new.site_id;
  v_head uuid := public.head_of(new.staff_id);
  v_line text;
begin
  select name into v_site from schools where id = new.site_id;
  update schools set status = 'client' where id = new.site_id and status <> 'client';

  v_line := public.site_stage_label(new.stage) || ' · ' || new.progress || '% done'
            || case when new.workers is not null then ' · ' || new.workers || ' workers' else '' end;

  insert into activity (actor_id, kind, school_id, update_id, summary, data)
  values (new.staff_id, 'site_update', new.site_id, new.id,
          public.person_name(new.staff_id) || ' updated ' || v_site || ': ' || v_line,
          jsonb_build_object('stage', new.stage, 'progress', new.progress, 'workers', new.workers,
                             'photos', coalesce(array_length(new.photos, 1), 0),
                             'issue', v_issue, 'materials', nullif(trim(coalesce(new.materials, '')), '')));

  if v_issue is not null then
    -- Problems reach the head and the CEO straight away.
    if v_head is not null and v_head <> new.staff_id then
      perform public.notify(v_head, 'Issue at ' || v_site, left(v_issue, 140) || ' · ' || public.person_name(new.staff_id), v_url);
    end if;
    perform public.notify(a.id, 'Issue at ' || v_site, left(v_issue, 140) || ' · ' || public.person_name(new.staff_id), v_url)
    from public.admins() a where a.id is distinct from new.staff_id and a.id is distinct from v_head;
  else
    perform public.notify_head(new.staff_id, 'Site update: ' || v_site,
                               v_line || ' · ' || public.person_name(new.staff_id), v_url, false);
  end if;
  return null;
end $$;

create trigger site_updates_after_insert after insert on public.site_updates
for each row execute function public.site_updates_after_insert();

alter table public.site_updates enable row level security;

create policy "site updates: read" on public.site_updates for select to authenticated
  using (public.can_see_user(staff_id)
         or exists (select 1 from public.schools s where s.id = site_id and public.can_see_user(s.owner_id)));
create policy "site updates: add" on public.site_updates for insert to authenticated
  with check (staff_id = auth.uid() and public.is_active_user());
create policy "site updates: delete" on public.site_updates for delete to authenticated
  using (staff_id = auth.uid() or public.is_admin());

-- =========================================================
-- Live staff location (only while on duty and the app is open)
-- =========================================================
create table public.staff_locations (
  staff_id uuid primary key references public.profiles (id) on delete cascade,
  lat double precision,
  lng double precision,
  accuracy_m double precision,
  on_duty boolean not null default false,
  duty_started_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.location_pings (
  id bigint generated always as identity primary key,
  staff_id uuid not null references public.profiles (id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  accuracy_m double precision,
  created_at timestamptz not null default now()
);

create index location_pings_staff_idx on public.location_pings (staff_id, created_at desc);

alter table public.staff_locations enable row level security;
alter table public.location_pings enable row level security;

-- Written only through set_duty / report_location below.
create policy "locations: read" on public.staff_locations for select to authenticated
  using (public.can_see_user(staff_id));
create policy "pings: read" on public.location_pings for select to authenticated
  using (public.can_see_user(staff_id));

create or replace function public.set_duty(p_on boolean, p_lat double precision default null,
                                           p_lng double precision default null, p_accuracy double precision default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_was boolean;
begin
  if not public.is_active_user() then raise exception 'Not allowed'; end if;
  select on_duty into v_was from staff_locations where staff_id = auth.uid();
  insert into staff_locations (staff_id, lat, lng, accuracy_m, on_duty, duty_started_at, updated_at)
  values (auth.uid(), p_lat, p_lng, p_accuracy, p_on, case when p_on then now() end, now())
  on conflict (staff_id) do update set
    on_duty = excluded.on_duty,
    duty_started_at = case when excluded.on_duty and not staff_locations.on_duty then now()
                           when excluded.on_duty then staff_locations.duty_started_at end,
    lat = coalesce(excluded.lat, staff_locations.lat),
    lng = coalesce(excluded.lng, staff_locations.lng),
    accuracy_m = coalesce(excluded.accuracy_m, staff_locations.accuracy_m),
    updated_at = now();
  if p_on and p_lat is not null then
    insert into location_pings (staff_id, lat, lng, accuracy_m) values (auth.uid(), p_lat, p_lng, p_accuracy);
  end if;
  if coalesce(v_was, false) is distinct from p_on then
    insert into activity (actor_id, kind, summary)
    values (auth.uid(), case when p_on then 'duty_start' else 'duty_end' end,
            public.person_name(auth.uid()) || case when p_on then ' started duty' else ' ended duty' end);
  end if;
end $$;

-- Called about once a minute while on duty. Trail points are kept when the person moved
-- 25 m or more, or every 5 minutes, so a parked phone does not fill the database.
create or replace function public.report_location(p_lat double precision, p_lng double precision,
                                                  p_accuracy double precision default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_last record;
begin
  if not public.is_active_user() then raise exception 'Not allowed'; end if;
  update staff_locations
     set lat = p_lat, lng = p_lng, accuracy_m = p_accuracy, updated_at = now()
   where staff_id = auth.uid() and on_duty;
  if not found then return false; end if;
  select lat, lng, created_at into v_last from location_pings
   where staff_id = auth.uid() order by created_at desc limit 1;
  if v_last is null or v_last.created_at < now() - interval '5 minutes'
     or public.distance_m(v_last.lat, v_last.lng, p_lat, p_lng) >= 25 then
    insert into location_pings (staff_id, lat, lng, accuracy_m) values (auth.uid(), p_lat, p_lng, p_accuracy);
  end if;
  return true;
end $$;

-- 9 pm IST: anyone still on duty is signed off, and trails older than 30 days are removed.
create or replace function public.close_duty_day() returns void
language plpgsql security definer set search_path = public as $$
begin
  update staff_locations set on_duty = false, updated_at = now() where on_duty;
  delete from location_pings where created_at < now() - interval '30 days';
end $$;

revoke execute on function public.site_updates_after_insert() from public, anon, authenticated;
revoke execute on function public.close_duty_day() from public, anon, authenticated;
revoke execute on function public.set_duty(boolean, double precision, double precision, double precision) from public, anon;
revoke execute on function public.report_location(double precision, double precision, double precision) from public, anon;
revoke execute on function public.site_stage_label(public.site_stage) from public, anon;

alter publication supabase_realtime add table public.staff_locations, public.site_updates;

select cron.schedule('fieldtrack-duty-close', '30 15 * * *', $$select public.close_duty_day()$$);  -- 9:00 pm IST
