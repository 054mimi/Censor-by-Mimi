/* Censor by Mimi source guide: Supabase schema, shared authorization/decision logic, and Edge Function source */
-- Run after enabling the pg_cron extension in the Supabase project.
-- Keeps domain-level activity events for 90 days and removes expired rows daily at 02:00 UTC.
-- The scheduler executes this deletion inside Postgres; no service-role key or purge token is needed.
do $$
declare existing_job record;
begin
  for existing_job in
    select jobid from cron.job where jobname = 'censor-bymimi-activity-retention'
  loop
    perform cron.unschedule(existing_job.jobid);
  end loop;
  perform cron.schedule(
    'censor-bymimi-activity-retention',
    '0 2 * * *',
    $job$delete from public.activity_logs where created_at < now() - interval '90 days'$job$
  );
end $$;
