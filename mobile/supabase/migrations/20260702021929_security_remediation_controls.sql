-- Tighten live security controls found by the 2026-07 Codex Security scan.

-- rls_auto_enable() is provided by the hosted platform, not by this repo's
-- migrations, so a fresh local database does not have it. Revoke only when it
-- exists; on a hosted database this is the same revoke as before.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end
$$;

revoke insert, update on public.profiles from anon, authenticated;
grant insert (
  id,
  onboarding_complete,
  preferences,
  shutdown_notes,
  tomorrows_task,
  active_challenges,
  completed_challenges,
  last_shutdown_date
) on public.profiles to authenticated;
grant update (
  onboarding_complete,
  preferences,
  shutdown_notes,
  tomorrows_task,
  active_challenges,
  completed_challenges,
  last_shutdown_date
) on public.profiles to authenticated;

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
  using ((select auth.uid()) = id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false)
  with check ((select auth.uid()) = id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

create policy "profiles_delete_own" on public.profiles
  for delete to authenticated
  using ((select auth.uid()) = id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

create policy "sessions_select_own" on public.sessions
  for select to authenticated
  using ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

create policy "sessions_insert_own" on public.sessions
  for insert to authenticated
  with check ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

create policy "sessions_update_own" on public.sessions
  for update to authenticated
  using ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false)
  with check ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

create policy "sessions_delete_own" on public.sessions
  for delete to authenticated
  using ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

alter table public.profiles
  add constraint profiles_paywall_choice_allowed
  check (paywall_choice is null or paywall_choice in ('annual', 'monthly', 'weekly', 'free')) not valid,
  add constraint profiles_json_shapes
  check (
    jsonb_typeof(preferences) = 'object'
    and jsonb_typeof(shutdown_notes) = 'array'
    and jsonb_typeof(active_challenges) = 'array'
    and jsonb_typeof(completed_challenges) = 'array'
    and (tomorrows_task is null or jsonb_typeof(tomorrows_task) = 'object')
  ) not valid,
  add constraint profiles_last_shutdown_date_shape
  check (last_shutdown_date is null or last_shutdown_date ~ '^\d{4}-\d{2}-\d{2}$') not valid;

alter table public.sessions
  add constraint sessions_id_length
  check (char_length(id) between 1 and 128) not valid,
  add constraint sessions_mode_allowed
  check (mode is null or mode in ('Intense', 'Moderate', 'Light', 'Recovery')) not valid,
  add constraint sessions_depth_allowed
  check (depth is null or depth in ('Deep', 'Shallow')) not valid,
  add constraint sessions_outcome_allowed
  check (outcome is null or outcome in ('completed', 'returned', 'failed')) not valid,
  add constraint sessions_early_end_reason_allowed
  check (early_end_reason is null or early_end_reason in ('Task unclear', 'Energy low', 'Distracted', 'Overestimated duration', 'Finished early', 'Other')) not valid,
  add constraint sessions_time_bounds
  check (
    (start_time is null or start_time >= 0)
    and (end_time is null or end_time >= 0)
    and (duration_seconds is null or duration_seconds >= 0)
    and (target_duration_minutes is null or target_duration_minutes between 1 and 1440)
    and (training_signal_dismissed_at is null or training_signal_dismissed_at >= 0)
  ) not valid,
  add constraint sessions_text_lengths
  check (
    (type is null or char_length(type) <= 64)
    and (goal is null or char_length(goal) <= 512)
    and (reflection_note is null or char_length(reflection_note) <= 4000)
    and (unlogged_escape is null or char_length(unlogged_escape) <= 128)
    and (predicted_escape_route is null or char_length(predicted_escape_route) <= 128)
    and (actual_escape_route is null or char_length(actual_escape_route) <= 128)
  ) not valid,
  add constraint sessions_json_shapes
  check (
    (rating is null or jsonb_typeof(rating) = 'object')
    and (ritual is null or jsonb_typeof(ritual) = 'object')
    and (reflection_tags is null or jsonb_typeof(reflection_tags) = 'array')
    and (actual_escape_routes is null or jsonb_typeof(actual_escape_routes) = 'array')
    and jsonb_typeof(pauses) = 'array'
    and jsonb_typeof(parked_thoughts) = 'array'
  ) not valid;
