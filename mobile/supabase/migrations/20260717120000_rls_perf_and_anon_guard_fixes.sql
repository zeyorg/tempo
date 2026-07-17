-- Fixes from the 2026-07-17 account-system audit:
-- 1) auth.jwt() was called unwrapped in profiles/sessions RLS policies, re-evaluated
--    per row instead of once per query (auth.uid() was already wrapped correctly).
-- 2) live_activity_push_tokens policy wrapped neither auth.uid() nor auth.jwt(), and
--    was missing the is_anonymous guard every other table has -- a legacy anonymous
--    session (Postgres role `authenticated`) could otherwise pass `auth.uid() = user_id`
--    for its own anon uid. No live code path exercises this today (getSyncUserId nulls
--    anonymous sessions before it reaches here), but it breaks the "anon is fully
--    signed out" model applied everywhere else in this schema.
-- 3) live_activity_push_tokens.user_id had no covering index for its FK.

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_delete_own" on public.profiles;
drop policy if exists "sessions_select_own" on public.sessions;
drop policy if exists "sessions_insert_own" on public.sessions;
drop policy if exists "sessions_update_own" on public.sessions;
drop policy if exists "sessions_delete_own" on public.sessions;

create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false)
  with check ((select auth.uid()) = id and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

create policy "profiles_delete_own" on public.profiles
  for delete to authenticated
  using ((select auth.uid()) = id and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

create policy "sessions_select_own" on public.sessions
  for select to authenticated
  using ((select auth.uid()) = user_id and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

create policy "sessions_insert_own" on public.sessions
  for insert to authenticated
  with check ((select auth.uid()) = user_id and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

create policy "sessions_update_own" on public.sessions
  for update to authenticated
  using ((select auth.uid()) = user_id and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false)
  with check ((select auth.uid()) = user_id and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

create policy "sessions_delete_own" on public.sessions
  for delete to authenticated
  using ((select auth.uid()) = user_id and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

drop policy if exists "Users manage their own live activity push tokens" on public.live_activity_push_tokens;

create policy "Users manage their own live activity push tokens"
  on public.live_activity_push_tokens
  for all
  to authenticated
  using ((select auth.uid()) = user_id and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false)
  with check ((select auth.uid()) = user_id and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

create index if not exists live_activity_push_tokens_user_id_idx
  on public.live_activity_push_tokens (user_id);
