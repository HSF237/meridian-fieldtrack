-- Meridian FieldTrack · work area, work hours and the Android app's device keys
-- Run after 005. Location is only kept inside Kannur + Kasaragod, Monday–Saturday 9 am–6 pm IST.
-- Outside the area nothing is stored (the person shows as "Outside area"); outside the hours
-- nothing is stored at all. The Android app reports with a device key instead of a sign-in.

-- =========================================================
-- Work area (Kannur + Kasaragod; holes = Mahe). Points are [lat, lng].
-- =========================================================
create table public.work_area (
  id integer primary key default 1 check (id = 1),
  name text not null,
  rings jsonb not null
);
alter table public.work_area enable row level security;
create policy "work area: read" on public.work_area for select to authenticated using (true);

insert into public.work_area (id, name, rings) values (1, 'Kannur and Kasaragod', '[[[12.7573,74.8808],[12.7709,74.9069],[12.7873,74.9526],[12.7871,74.9611],[12.7814,74.9722],[12.7833,74.9802],[12.7883,74.9872],[12.793,74.9846],[12.7976,74.986],[12.7986,74.9932],[12.7928,75.0008],[12.7936,75.0062],[12.7906,75.009],[12.7782,75.008],[12.7639,75.0124],[12.7407,74.9952],[12.7292,75.0156],[12.7215,75.0142],[12.7173,75.0088],[12.7166,75.0124],[12.7229,75.0178],[12.7269,75.0388],[12.7221,75.0524],[12.7095,75.0595],[12.7021,75.0568],[12.6891,75.0604],[12.684,75.0549],[12.6885,75.0485],[12.6752,75.0473],[12.6685,75.0497],[12.6699,75.0616],[12.6664,75.0684],[12.6732,75.0734],[12.675,75.0809],[12.6803,75.0837],[12.6984,75.0788],[12.7061,75.0856],[12.6993,75.1072],[12.6837,75.116],[12.6794,75.1333],[12.6844,75.1531],[12.6757,75.1553],[12.6734,75.1643],[12.6681,75.166],[12.6524,75.1563],[12.6443,75.1544],[12.6401,75.1471],[12.6258,75.1607],[12.6253,75.1698],[12.636,75.1829],[12.6326,75.2052],[12.6276,75.2078],[12.6124,75.2039],[12.6038,75.2141],[12.5925,75.2127],[12.5905,75.2155],[12.5804,75.2186],[12.5709,75.2264],[12.5701,75.2354],[12.5796,75.2367],[12.5825,75.2401],[12.5833,75.2473],[12.6005,75.2603],[12.6161,75.2685],[12.6203,75.2773],[12.6124,75.2929],[12.6052,75.2956],[12.6072,75.3052],[12.596,75.3128],[12.5931,75.3321],[12.58,75.3336],[12.5757,75.3299],[12.5747,75.3233],[12.57,75.3198],[12.5757,75.2954],[12.5665,75.2906],[12.5648,75.2802],[12.5579,75.2764],[12.5457,75.2778],[12.5281,75.2853],[12.5294,75.2939],[12.5246,75.3094],[12.5061,75.31],[12.5007,75.3177],[12.5006,75.3303],[12.4975,75.3399],[12.4882,75.3448],[12.4694,75.3464],[12.4652,75.3446],[12.4668,75.3564],[12.4731,75.3625],[12.4765,75.3704],[12.4901,75.3684],[12.4955,75.3784],[12.5012,75.3834],[12.5012,75.3916],[12.5057,75.3947],[12.5067,75.399],[12.5055,75.4023],[12.4994,75.4056],[12.5055,75.4154],[12.504,75.4199],[12.4855,75.4263],[12.4779,75.4267],[12.4721,75.4305],[12.4632,75.4283],[12.4604,75.4219],[12.4513,75.4131],[12.4461,75.3949],[12.4517,75.3863],[12.4522,75.3751],[12.4334,75.3766],[12.4129,75.372],[12.394,75.3844],[12.3919,75.3949],[12.3845,75.4015],[12.3821,75.4074],[12.3832,75.4154],[12.3738,75.4273],[12.3564,75.4256],[12.3446,75.4173],[12.3157,75.4288],[12.3087,75.4362],[12.301,75.435],[12.2978,75.4599],[12.3045,75.4705],[12.2942,75.4883],[12.2885,75.4931],[12.2741,75.4989],[12.2716,75.5092],[12.2667,75.5109],[12.2607,75.5175],[12.2381,75.527],[12.2355,75.5302],[12.2271,75.5323],[12.2179,75.5448],[12.211,75.5451],[12.2046,75.5418],[12.1964,75.555],[12.1856,75.5592],[12.1771,75.5658],[12.1739,75.5763],[12.1599,75.583],[12.1572,75.5924],[12.1538,75.5958],[12.1583,75.6211],[12.1513,75.6349],[12.151,75.6413],[12.1426,75.645],[12.1376,75.6501],[12.1137,75.6558],[12.1004,75.6681],[12.1019,75.68],[12.1116,75.6873],[12.1093,75.7077],[12.1062,75.7097],[12.0926,75.7086],[12.0855,75.7251],[12.072,75.7231],[12.0735,75.731],[12.0813,75.7414],[12.0826,75.7499],[12.0868,75.7549],[12.0882,75.7671],[12.0838,75.8009],[12.0799,75.8069],[12.0737,75.8103],[12.0524,75.8037],[12.0464,75.8071],[12.0396,75.8069],[12.0327,75.8177],[12.0242,75.8207],[12.0135,75.835],[12.0077,75.8363],[11.9993,75.8325],[11.9861,75.8352],[11.9792,75.852],[11.9656,75.8592],[11.955,75.8731],[11.9504,75.8833],[11.9447,75.9096],[11.9455,75.926],[11.9408,75.9341],[11.922,75.929],[11.9113,75.9382],[11.8928,75.941],[11.8856,75.9391],[11.8767,75.9321],[11.8715,75.9207],[11.8615,75.9345],[11.8422,75.9325],[11.8372,75.9299],[11.8357,75.9233],[11.8401,75.9202],[11.8368,75.9018],[11.8378,75.8917],[11.8425,75.8748],[11.843,75.8553],[11.8502,75.843],[11.8455,75.8298],[11.851,75.816],[11.8506,75.8096],[11.8445,75.8058],[11.8398,75.7947],[11.8364,75.7942],[11.8306,75.8002],[11.8243,75.8021],[11.8123,75.8002],[11.8048,75.7855],[11.7946,75.7798],[11.7992,75.7545],[11.7882,75.7598],[11.7817,75.7579],[11.7799,75.7492],[11.7814,75.7428],[11.7775,75.7404],[11.7756,75.7332],[11.7797,75.726],[11.7868,75.7218],[11.791,75.7155],[11.7939,75.6963],[11.7741,75.6894],[11.7648,75.6746],[11.7553,75.6708],[11.7507,75.6605],[11.732,75.6378],[11.732,75.6306],[11.7263,75.6277],[11.7139,75.6125],[11.7105,75.5982],[11.7035,75.5984],[11.6957,75.609],[11.6846,75.6061],[11.6823,75.5989],[11.6835,75.5903],[11.673,75.5802],[11.6702,75.5714],[11.6779,75.5608],[11.6867,75.5601],[11.698,75.5536],[11.6998,75.5426],[11.7055,75.5383],[11.7015,75.5304],[11.7021,75.5267],[11.7107,75.5177],[11.7256,75.5082],[11.7491,75.4783],[11.7642,75.4718],[11.7604,75.4638],[11.763,75.4554],[11.7668,75.4542],[11.7728,75.4575],[11.7776,75.4544],[11.8042,75.4254],[11.8322,75.4069],[11.8389,75.3975],[11.8547,75.3854],[11.8547,75.3757],[11.8487,75.3709],[11.8472,75.3665],[11.8491,75.3582],[11.8564,75.3527],[11.8645,75.3523],[11.8734,75.3455],[11.8908,75.3296],[11.8969,75.3174],[11.9047,75.3159],[11.9088,75.3179],[11.9284,75.3072],[11.939,75.3049],[11.9439,75.3064],[11.9469,75.3141],[11.945,75.3227],[11.9299,75.3464],[11.9427,75.3343],[11.9506,75.3202],[11.9573,75.3167],[11.9684,75.3153],[11.9634,75.311],[11.9654,75.3046],[11.9689,75.3005],[11.984,75.2924],[11.9528,75.3055],[11.9483,75.3006],[11.9492,75.2939],[11.9555,75.2854],[11.9707,75.2726],[12.0134,75.2463],[12.0193,75.2358],[12.0164,75.2296],[12.0096,75.2251],[11.9981,75.2093],[12.002,75.2004],[12.0229,75.1959],[12.1118,75.1558],[12.2447,75.1013],[12.2862,75.0872],[12.3822,75.0415],[12.4082,75.0206],[12.4458,74.9985],[12.4612,74.9918],[12.4764,74.9918],[12.4849,74.9887],[12.4815,74.9823],[12.4885,74.9762],[12.512,74.9687],[12.538,74.9561],[12.5668,74.946],[12.6915,74.893],[12.71,74.8813],[12.7584,74.859],[12.7621,74.8619],[12.7634,74.8751],[12.7573,74.8808]],[[11.7227,75.532],[11.7186,75.5411],[11.722,75.5551],[11.726,75.5528],[11.7315,75.5418],[11.7298,75.5343],[11.7227,75.532]],[[11.749,75.5422],[11.755,75.5416],[11.7545,75.5377],[11.7505,75.5395],[11.749,75.5422]]]'::jsonb);

create or replace function public.in_work_area(p_lat double precision, p_lng double precision) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_rings jsonb;
  r jsonb;
  n integer;
  k integer := 0;
  inside boolean;
  yi double precision; xi double precision; yj double precision; xj double precision;
begin
  if p_lat is null or p_lng is null then return false; end if;
  select rings into v_rings from work_area where id = 1;
  if v_rings is null then return true; end if;
  for r in select value from jsonb_array_elements(v_rings) loop
    n := jsonb_array_length(r);
    inside := false;
    for i in 0 .. n - 1 loop
      yi := (r -> i ->> 0)::double precision;  xi := (r -> i ->> 1)::double precision;
      yj := (r -> ((i + n - 1) % n) ->> 0)::double precision;  xj := (r -> ((i + n - 1) % n) ->> 1)::double precision;
      if (yi > p_lat) <> (yj > p_lat) and p_lng < (xj - xi) * (p_lat - yi) / (yj - yi) + xi then
        inside := not inside;
      end if;
    end loop;
    if k = 0 and not inside then return false; end if;   -- outside the outer edge
    if k > 0 and inside then return false; end if;       -- inside a hole
    k := k + 1;
  end loop;
  return true;
end $$;

-- Monday–Saturday, 9:00 to 18:00 India time.
create or replace function public.in_work_hours(p_at timestamptz default now()) returns boolean
language sql stable set search_path = '' as $$
  select extract(isodow from p_at at time zone 'Asia/Kolkata') between 1 and 6
     and (p_at at time zone 'Asia/Kolkata')::time >= time '09:00'
     and (p_at at time zone 'Asia/Kolkata')::time < time '18:00'
$$;

alter table public.staff_locations add column if not exists outside_area boolean not null default false;

-- The one place a location is saved. Callers check duty; this checks hours and area.
create or replace function public.record_location(p_staff uuid, p_lat double precision, p_lng double precision,
                                                  p_accuracy double precision default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_was_outside boolean;
  v_last record;
  v_area text := (select name from work_area where id = 1);
begin
  if not public.in_work_hours() then return 'off_hours'; end if;
  select outside_area into v_was_outside from staff_locations where staff_id = p_staff;

  if not public.in_work_area(p_lat, p_lng) then
    update staff_locations set lat = null, lng = null, accuracy_m = null, outside_area = true, updated_at = now()
     where staff_id = p_staff;
    if not coalesce(v_was_outside, false) then
      insert into activity (actor_id, kind, summary)
      values (p_staff, 'left_area', public.person_name(p_staff) || ' left ' || coalesce(v_area, 'the work area') || ' · location paused');
    end if;
    return 'outside';
  end if;

  update staff_locations set lat = p_lat, lng = p_lng, accuracy_m = p_accuracy, outside_area = false, updated_at = now()
   where staff_id = p_staff;
  if coalesce(v_was_outside, false) then
    insert into activity (actor_id, kind, summary)
    values (p_staff, 'back_in_area', public.person_name(p_staff) || ' is back in ' || coalesce(v_area, 'the work area'));
  end if;

  select lat, lng, created_at into v_last from location_pings where staff_id = p_staff order by created_at desc limit 1;
  if v_last is null or v_last.created_at < now() - interval '5 minutes'
     or public.distance_m(v_last.lat, v_last.lng, p_lat, p_lng) >= 25 then
    insert into location_pings (staff_id, lat, lng, accuracy_m) values (p_staff, p_lat, p_lng, p_accuracy);
  end if;
  return 'ok';
end $$;

-- Web app: start or end duty by hand.
create or replace function public.set_duty(p_on boolean, p_lat double precision default null,
                                           p_lng double precision default null, p_accuracy double precision default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_was boolean;
begin
  if not public.is_active_user() then raise exception 'Not allowed'; end if;
  select on_duty into v_was from staff_locations where staff_id = auth.uid();
  insert into staff_locations (staff_id, on_duty, duty_started_at, updated_at)
  values (auth.uid(), p_on, case when p_on then now() end, now())
  on conflict (staff_id) do update set
    on_duty = excluded.on_duty,
    duty_started_at = case when excluded.on_duty and not staff_locations.on_duty then now()
                           when excluded.on_duty then staff_locations.duty_started_at end,
    outside_area = case when excluded.on_duty then staff_locations.outside_area else false end,
    updated_at = now();
  if p_on then perform public.record_location(auth.uid(), p_lat, p_lng, p_accuracy); end if;
  if coalesce(v_was, false) is distinct from p_on then
    insert into activity (actor_id, kind, summary)
    values (auth.uid(), case when p_on then 'duty_start' else 'duty_end' end,
            public.person_name(auth.uid()) || case when p_on then ' started duty' else ' ended duty' end);
  end if;
end $$;

-- Web app: about once a minute while on duty. Null coordinates mean "outside the area".
create or replace function public.report_location(p_lat double precision, p_lng double precision,
                                                  p_accuracy double precision default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_user() then raise exception 'Not allowed'; end if;
  if not exists (select 1 from staff_locations where staff_id = auth.uid() and on_duty) then return false; end if;
  perform public.record_location(auth.uid(), p_lat, p_lng, p_accuracy);
  return true;
end $$;

-- 6 pm IST: everyone is signed off; trails older than 30 days are removed.
create or replace function public.close_duty_day() returns void
language plpgsql security definer set search_path = public as $$
begin
  update staff_locations set on_duty = false, outside_area = false, updated_at = now() where on_duty;
  delete from location_pings where created_at < now() - interval '30 days';
end $$;

select cron.schedule('fieldtrack-duty-close', '30 12 * * *', $$select public.close_duty_day()$$);  -- 6:00 pm IST

-- =========================================================
-- Android app: a device key per phone, made after sign-in. The phone reports with it,
-- so tracking keeps working when the app is closed and the sign-in has expired.
-- =========================================================
create table public.device_tokens (
  token_hash text primary key,
  staff_id uuid not null references public.profiles (id) on delete cascade,
  label text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);
alter table public.device_tokens enable row level security;  -- no policies: server only

create or replace function public.register_device(p_label text default null) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if not public.is_active_user() then raise exception 'Not allowed'; end if;
  insert into device_tokens (token_hash, staff_id, label)
  values (encode(extensions.digest(v_token, 'sha256'), 'hex'), auth.uid(), left(p_label, 80));
  return v_token;
end $$;

create or replace function public.unregister_device(p_token text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from device_tokens where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
end $$;

-- Called by the phone about once a minute, 9–6 Mon–Sat. Duty starts by itself.
-- Returns ok | outside | off_hours | unknown_device.
create or replace function public.device_report(p_token text, p_lat double precision, p_lng double precision,
                                                p_accuracy double precision default null)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  v_staff uuid;
  v_was boolean;
begin
  select d.staff_id into v_staff
    from device_tokens d join profiles p on p.id = d.staff_id and p.active
   where d.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if v_staff is null then return 'unknown_device'; end if;
  update device_tokens set last_seen_at = now() where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not public.in_work_hours() then return 'off_hours'; end if;

  select on_duty into v_was from staff_locations where staff_id = v_staff;
  insert into staff_locations (staff_id, on_duty, duty_started_at, updated_at)
  values (v_staff, true, now(), now())
  on conflict (staff_id) do update set
    on_duty = true,
    duty_started_at = case when staff_locations.on_duty then staff_locations.duty_started_at else now() end,
    updated_at = now();
  if not coalesce(v_was, false) then
    insert into activity (actor_id, kind, summary)
    values (v_staff, 'duty_start', public.person_name(v_staff) || ' started duty (automatic)');
  end if;
  return public.record_location(v_staff, p_lat, p_lng, p_accuracy);
end $$;

revoke execute on function public.in_work_area(double precision, double precision) from public, anon;
revoke execute on function public.record_location(uuid, double precision, double precision, double precision) from public, anon, authenticated;
revoke execute on function public.register_device(text) from public, anon;
revoke execute on function public.unregister_device(text) from public, anon;
revoke execute on function public.device_report(text, double precision, double precision, double precision) from public;
grant execute on function public.device_report(text, double precision, double precision, double precision) to anon, authenticated;
