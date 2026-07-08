-- Tightens the countdown -> overtime flip window from ~60s to ~15s.
-- cron.schedule() upserts by job name, so this replaces the existing
-- '* * * * *' (every minute) job in place with pg_cron's seconds-interval
-- syntax instead of the standard 5-field cron expression.
select cron.schedule(
  'send-live-activity-push',
  '15 seconds',
  $$
  select net.http_post(
    url := 'https://spzhyejksfcwwzhxldjr.supabase.co/functions/v1/send-live-activity-push',
    headers := '{"apikey": "sb_publishable_vuNBvfKRt-2Pjg2s88I9cA_RQ6x6Lqo", "Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  ) as request_id;
  $$
);
