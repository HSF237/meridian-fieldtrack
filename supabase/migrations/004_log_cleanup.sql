-- FieldTrack · keep the timed-jobs log small
-- Run after 003. pg_cron writes a line to cron.job_run_details on every run (about 1,700 a day,
-- mostly the every-minute reminder job). Left alone that is roughly 135 MB a year of the free
-- plan's 500 MB, so keep only the last 7 days.

select cron.schedule('fieldtrack-log-cleanup', '0 22 * * *',  -- 3:30 am IST
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
