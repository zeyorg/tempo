-- Rows are never deleted otherwise -- sent_at just gets set and they sit
-- forever, growing the table unboundedly. Runs as a raw SQL cron job (no
-- Edge Function, zero invocation cost) once a day.
select cron.schedule(
  'cleanup-live-activity-push-tokens',
  '0 3 * * *',
  $$
  delete from public.live_activity_push_tokens
  where sent_at is not null and sent_at < now() - interval '1 day';
  $$
);
