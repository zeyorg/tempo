-- Lets account-free users get the Live Activity push flip too (TEM-252):
-- user_id becomes optional, device_id is the alternate identity for
-- anonymous installs. Anon rows are only ever written via the
-- register-live-activity-push Edge Function (service role) -- anon still
-- has zero direct grants on this table, unchanged from the original design.
alter table public.live_activity_push_tokens
  alter column user_id drop not null,
  add column device_id text,
  add constraint live_activity_push_tokens_owner_check
    check (user_id is not null or device_id is not null);
