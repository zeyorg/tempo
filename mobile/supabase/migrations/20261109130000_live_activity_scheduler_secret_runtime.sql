-- Audit fix: 20260721070749 inlined the Vault secret into cron.job.command via
-- format(%L), so the plaintext credential sat in the cron catalog. This
-- reschedules the same job so the command text holds no secret: the header is
-- read from vault.decrypted_secrets each time the job runs.
--
-- The job also skips the HTTP call when no row is due, instead of invoking the
-- function every 15 seconds. The guard mirrors the sender's due-row filter
-- (sent_at is null and target_at <= now()) and uses live_activity_push_tokens_due_idx.
--
-- OPERATOR STEP: the old secret value was exposed in cron.job. Rotate it after
-- applying this migration (new LIVE_ACTIVITY_SCHEDULER_SECRET function secret
-- and vault.update_secret on 'live_activity_scheduler_secret' with the same value).

-- Warn on a fresh replay: the secret is an operator step below, not a migration.
do $$
declare
  secret_value text;
begin
  select decrypted_secret into secret_value
  from vault.decrypted_secrets
  where name = 'live_activity_scheduler_secret';

  if secret_value is null then
    raise warning 'live_activity_scheduler_secret is not set in Vault; send-live-activity-push will reject the cron job until it is. See the header of this migration.';
  end if;
end
$$;

-- cron.schedule() upserts by job name, replacing the previous definition.
select cron.schedule(
  'send-live-activity-push',
  '15 seconds',
  $job$
  select net.http_post(
    url := 'https://spzhyejksfcwwzhxldjr.supabase.co/functions/v1/send-live-activity-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-tempo-scheduler-secret', coalesce(
        (select decrypted_secret
           from vault.decrypted_secrets
          where name = 'live_activity_scheduler_secret'),
        ''
      )
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  ) as request_id
  where exists (
    select 1
      from public.live_activity_push_tokens
     where sent_at is null
       and target_at <= now()
  );
  $job$
);

-- pg_cron records every executed command in cron.job_run_details. Rows from the
-- previous job definition still contain the inlined secret, so remove that history
-- too; rotating the secret is still required.
delete from cron.job_run_details
 where command like '%x-tempo-scheduler-secret%';

-- register-live-activity-push now rate-limits by the verified user_id instead
-- of the client-supplied device_id; this index serves that count.
create index if not exists live_activity_push_tokens_user_created_idx
  on public.live_activity_push_tokens (user_id, created_at desc);
