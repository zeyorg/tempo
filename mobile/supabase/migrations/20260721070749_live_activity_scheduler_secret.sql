-- Live Activity backend authorization (review finding #1).
--
-- The old cron job sent only the publishable `apikey` header. An API key is not
-- a JWT, so with default settings the function rejected its own scheduler with
-- 401 and lock-screen timers never flipped to overtime; with verification
-- switched off by hand, the sibling registration endpoint became a public
-- service-role write. supabase/config.toml now pins both functions explicitly,
-- and this migration gives the sender a credential the platform gate cannot.
--
-- OPERATOR STEP (required, once, before/with deploying this):
--   1. supabase secrets set LIVE_ACTIVITY_SCHEDULER_SECRET=<random 32+ bytes>
--   2. create the matching Vault secret with the SAME value:
--        select vault.create_secret('<that same value>', 'live_activity_scheduler_secret');
-- The value is deliberately NOT committed here -- writing it into a migration
-- would be checking a live credential into the repo. The function fails closed,
-- so until both sides carry the same secret the sender rejects every call
-- rather than running unauthenticated.

do $$
declare
  secret_value text;
begin
  select decrypted_secret into secret_value
  from vault.decrypted_secrets
  where name = 'live_activity_scheduler_secret';

  if secret_value is null then
    -- Don't silently schedule a job that will 401 forever.
    raise warning 'live_activity_scheduler_secret is not set in Vault; send-live-activity-push will reject the cron job until it is. See the header of this migration.';
  end if;

  -- cron.schedule() upserts by job name, replacing the previous definition.
  -- The secret is read from Vault rather than inlined: cron.job is readable by
  -- anyone who can read the catalog, so a literal there would be a plaintext
  -- credential sitting in the database.
  perform cron.schedule(
    'send-live-activity-push',
    '15 seconds',
    format(
      $job$
      select net.http_post(
        url := 'https://spzhyejksfcwwzhxldjr.supabase.co/functions/v1/send-live-activity-push',
        headers := %L::jsonb,
        body := '{}'::jsonb,
        timeout_milliseconds := 10000
      ) as request_id;
      $job$,
      jsonb_build_object(
        'Content-Type', 'application/json',
        'x-tempo-scheduler-secret', coalesce(secret_value, '')
      )
    )
  );
end
$$;

-- Cleanup: abandoned and already-sent rows accumulate forever otherwise, and an
-- unbounded table is exactly what makes the 50-row batch easy to starve.
-- A rep is at most 8h (REGISTRATION_LIMITS.MAX_TARGET_MINUTES), so anything a
-- day past its target will never be delivered usefully again.
create or replace function public.prune_live_activity_push_tokens()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.live_activity_push_tokens
  where (sent_at is not null and sent_at < now() - interval '1 day')
     or target_at < now() - interval '1 day';
$$;

select cron.schedule(
  'prune-live-activity-push-tokens',
  '0 4 * * *',
  $$ select public.prune_live_activity_push_tokens(); $$
);

-- Serves both the rate-limit lookup (device_id + created_at) and the sender's
-- due-row scan, which now orders signed-in rows ahead of anonymous ones.
create index if not exists live_activity_push_tokens_device_created_idx
  on public.live_activity_push_tokens (device_id, created_at desc);

create index if not exists live_activity_push_tokens_due_idx
  on public.live_activity_push_tokens (target_at)
  where sent_at is null;
