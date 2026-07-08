create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Polls send-live-activity-push every minute (see that function's own
-- ponytail note on why 1-minute granularity is fine here). apikey is the
-- publishable key (safe to embed -- see mobile/supabase/README.md), used only
-- to satisfy the function gateway's verify_jwt check; the function itself
-- uses its auto-injected service role key for actual DB access, not this
-- caller's identity.
select cron.schedule(
  'send-live-activity-push',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://spzhyejksfcwwzhxldjr.supabase.co/functions/v1/send-live-activity-push',
    headers := '{"apikey": "sb_publishable_vuNBvfKRt-2Pjg2s88I9cA_RQ6x6Lqo", "Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  ) as request_id;
  $$
);
