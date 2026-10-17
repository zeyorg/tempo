-- live_activity_push_tokens was missing the is_anonymous guard that profiles/
-- sessions already enforce (bug-hunt audit, confirmed live against production
-- 2026-07-12): the anon-role revoke below only blocks the unauthenticated
-- `anon` Postgres role -- a Supabase Anonymous Auth session (is_anonymous =
-- true) maps to the `authenticated` role instead, and was therefore able to
-- upsert/select/update/delete its own row here directly via PostgREST,
-- bypassing this table's own "real-account-only" design intent (see its
-- creation comment in 20260708060042_live_activity_push_tokens.sql). Blast
-- radius was self-scoped only (auth.uid() = user_id still held throughout --
-- no cross-tenant access), but this closes the gap for consistency with the
-- rest of the schema and defense-in-depth.
drop policy "Users manage their own live activity push tokens" on public.live_activity_push_tokens;

create policy "Users manage their own live activity push tokens"
  on public.live_activity_push_tokens
  for all
  to authenticated
  using (auth.uid() = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false)
  with check (auth.uid() = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

-- No length CHECK previously existed on these text columns, unlike sessions'
-- extensive constraints -- add the same defense-in-depth here.
alter table public.live_activity_push_tokens
  add constraint live_activity_push_tokens_push_token_length check (char_length(push_token) <= 4096),
  add constraint live_activity_push_tokens_activity_id_length check (char_length(activity_id) <= 256),
  add constraint live_activity_push_tokens_device_id_length check (device_id is null or char_length(device_id) <= 256);
