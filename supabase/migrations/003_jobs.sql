-- FieldTrack · push alerts and timed jobs
-- Run after 001 and 002. Push alerts start once the push-dispatch function has its keys and
-- the two vault secrets exist (docs/SETUP.md, steps 6–7); until then they are skipped quietly.
-- If the extension lines fail, turn on pg_cron and pg_net under Database → Extensions, then
-- run this file again.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;

-- Ask the push-dispatch edge function to deliver one notification (or all pending ones).
-- A failed call never blocks the action that caused it; the 5-minute retry picks it up.
create or replace function public.request_push(p_id bigint default null) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'fieldtrack_project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'fieldtrack_push_secret';
  if v_url is null or v_secret is null then return; end if;
  begin
    perform net.http_post(
      url := rtrim(v_url, '/') || '/functions/v1/push-dispatch',
      body := case when p_id is null then '{}'::jsonb else jsonb_build_object('id', p_id) end,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret)
    );
  exception when others then
    raise warning 'FieldTrack push request failed: %', sqlerrm;
  end;
end $$;

revoke execute on function public.request_push(bigint) from public, anon, authenticated;

create or replace function public.notifications_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.push then perform public.request_push(new.id); end if;
  return null;
end $$;

revoke execute on function public.notifications_after_insert() from public, anon, authenticated;

drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
for each row execute function public.notifications_after_insert();

-- Schedules are in UTC. India (IST) is UTC+5:30, so 8:30 am IST = 03:00 UTC.
select cron.schedule('fieldtrack-reminders',       '* * * * *',    $$select public.process_due_reminders()$$);
select cron.schedule('fieldtrack-push-retry',      '*/5 * * * *',  $$select public.request_push(null)$$);
select cron.schedule('fieldtrack-morning-briefing','0 3 * * *',    $$select public.morning_briefing()$$);   -- 8:30 am IST
select cron.schedule('fieldtrack-followups',       '30 3 * * *',   $$select public.overdue_followups()$$);  -- 9:00 am IST
select cron.schedule('fieldtrack-no-visits',       '30 7 * * 1-6', $$select public.no_visit_check()$$);     -- 1:00 pm IST, Mon–Sat
select cron.schedule('fieldtrack-daily-summary',   '30 13 * * *',  $$select public.daily_summary()$$);      -- 7:00 pm IST
