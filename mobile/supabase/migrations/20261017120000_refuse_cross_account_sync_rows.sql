-- Refuse, instead of re-owning, any sync row that names another account.
-- A push started for account A can run its RPC after the app has switched to
-- account B. These three RPCs take the owner from auth.uid() and ignore each
-- row's user_id, so A's rows were written under B. Each function below is its
-- previous definition with the guard added after the sign-in check. Rows
-- without a user_id are accepted as before.

create or replace function public.upsert_sessions_lww(p_sessions jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  affected integer := 0;
  caller_id uuid := auth.uid();
begin
  if caller_id is null then
    raise exception 'authentication required';
  end if;

  -- A push that started for one account can run its RPC after the app has
  -- switched to another. Refuse, rather than re-own, any row that names a
  -- different account. Rows without user_id are accepted as before, so older
  -- app builds keep working. This runs before any write.
  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_sessions, '[]'::jsonb)) as incoming_row
    where incoming_row ->> 'user_id' is not null
      and incoming_row ->> 'user_id' <> caller_id::text
  ) then
    raise exception 'sync rows belong to another account' using errcode = '42501';
  end if;

  insert into public.sessions (
    id,
    user_id,
    type,
    mode,
    depth,
    category,
    goal,
    start_time,
    end_time,
    client_updated_at,
    duration_seconds,
    target_duration_minutes,
    is_manual,
    outcome,
    was_auto_ended,
    is_emergency_urge,
    early_end_reason,
    reflection_note,
    unlogged_escape,
    predicted_escape_route,
    actual_escape_route,
    training_signal_dismissed_at,
    rating,
    ritual,
    reflection_tags,
    actual_escape_routes,
    pauses,
    parked_thoughts
  )
  select
    incoming.id,
    caller_id,
    incoming.type,
    incoming.mode,
    incoming.depth,
    incoming.category,
    incoming.goal,
    incoming.start_time,
    incoming.end_time,
    coalesce(incoming.client_updated_at, incoming.end_time, incoming.start_time, 0),
    incoming.duration_seconds,
    incoming.target_duration_minutes,
    incoming.is_manual,
    incoming.outcome,
    incoming.was_auto_ended,
    incoming.is_emergency_urge,
    incoming.early_end_reason,
    incoming.reflection_note,
    incoming.unlogged_escape,
    incoming.predicted_escape_route,
    incoming.actual_escape_route,
    incoming.training_signal_dismissed_at,
    incoming.rating,
    incoming.ritual,
    incoming.reflection_tags,
    incoming.actual_escape_routes,
    coalesce(incoming.pauses, '[]'::jsonb),
    coalesce(incoming.parked_thoughts, '[]'::jsonb)
  from jsonb_to_recordset(coalesce(p_sessions, '[]'::jsonb)) as incoming(
    id text,
    type text,
    mode text,
    depth text,
    category text,
    goal text,
    start_time bigint,
    end_time bigint,
    client_updated_at bigint,
    duration_seconds integer,
    target_duration_minutes integer,
    is_manual boolean,
    outcome text,
    was_auto_ended boolean,
    is_emergency_urge boolean,
    early_end_reason text,
    reflection_note text,
    unlogged_escape text,
    predicted_escape_route text,
    actual_escape_route text,
    training_signal_dismissed_at bigint,
    rating jsonb,
    ritual jsonb,
    reflection_tags jsonb,
    actual_escape_routes jsonb,
    pauses jsonb,
    parked_thoughts jsonb
  )
  where incoming.id ~ '^[A-Za-z0-9_-]{1,128}$'
    and not exists (
      select 1
      from public.session_tombstones as tombstone
      where tombstone.user_id = caller_id
        and tombstone.id = incoming.id
    )
  order by incoming.id
  on conflict (user_id, id) do update set
    type = excluded.type,
    mode = excluded.mode,
    depth = excluded.depth,
    category = excluded.category,
    goal = excluded.goal,
    start_time = excluded.start_time,
    end_time = excluded.end_time,
    client_updated_at = excluded.client_updated_at,
    duration_seconds = excluded.duration_seconds,
    target_duration_minutes = excluded.target_duration_minutes,
    is_manual = excluded.is_manual,
    outcome = excluded.outcome,
    was_auto_ended = excluded.was_auto_ended,
    is_emergency_urge = excluded.is_emergency_urge,
    early_end_reason = excluded.early_end_reason,
    reflection_note = excluded.reflection_note,
    unlogged_escape = excluded.unlogged_escape,
    predicted_escape_route = excluded.predicted_escape_route,
    actual_escape_route = excluded.actual_escape_route,
    training_signal_dismissed_at = excluded.training_signal_dismissed_at,
    rating = excluded.rating,
    ritual = excluded.ritual,
    reflection_tags = excluded.reflection_tags,
    actual_escape_routes = excluded.actual_escape_routes,
    pauses = excluded.pauses,
    parked_thoughts = excluded.parked_thoughts
  where excluded.client_updated_at > public.sessions.client_updated_at;

  get diagnostics affected = row_count;
  return affected;
end;
$$;

revoke execute on function public.upsert_sessions_lww(jsonb) from public, anon;
grant execute on function public.upsert_sessions_lww(jsonb) to authenticated;

create or replace function public.upsert_session_tombstones(p_tombstones jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  affected integer := 0;
  caller_id uuid := auth.uid();
begin
  if caller_id is null then
    raise exception 'authentication required';
  end if;

  -- A push that started for one account can run its RPC after the app has
  -- switched to another. Refuse, rather than re-own, any row that names a
  -- different account. Rows without user_id are accepted as before, so older
  -- app builds keep working. This runs before any write.
  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_tombstones, '[]'::jsonb)) as incoming_row
    where incoming_row ->> 'user_id' is not null
      and incoming_row ->> 'user_id' <> caller_id::text
  ) then
    raise exception 'sync rows belong to another account' using errcode = '42501';
  end if;

  insert into public.session_tombstones (id, user_id, deleted_at)
  select incoming.id, caller_id, incoming.deleted_at
  from jsonb_to_recordset(coalesce(p_tombstones, '[]'::jsonb)) as incoming(
    id text,
    deleted_at bigint
  )
  order by incoming.id
  on conflict (user_id, id) do update set
    deleted_at = excluded.deleted_at
  where excluded.deleted_at > public.session_tombstones.deleted_at;

  get diagnostics affected = row_count;

  delete from public.sessions as session
  using public.session_tombstones as tombstone
  where tombstone.user_id = caller_id
    and session.user_id = tombstone.user_id
    and session.id = tombstone.id;

  return affected;
end;
$$;

revoke execute on function public.upsert_session_tombstones(jsonb) from public, anon;
grant execute on function public.upsert_session_tombstones(jsonb) to authenticated;

create or replace function public.upsert_rep_categories_lww(p_categories jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  affected integer := 0;
  caller_id uuid := auth.uid();
begin
  if caller_id is null then
    raise exception 'authentication required';
  end if;

  -- A push that started for one account can run its RPC after the app has
  -- switched to another. Refuse, rather than re-own, any row that names a
  -- different account. Rows without user_id are accepted as before, so older
  -- app builds keep working. This runs before any write.
  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_categories, '[]'::jsonb)) as incoming_row
    where incoming_row ->> 'user_id' is not null
      and incoming_row ->> 'user_id' <> caller_id::text
  ) then
    raise exception 'sync rows belong to another account' using errcode = '42501';
  end if;

  insert into public.rep_categories (
    id,
    user_id,
    name,
    color,
    sort_order,
    client_updated_at,
    deleted_at
  )
  select
    incoming.id,
    caller_id,
    incoming.name,
    incoming.color,
    incoming.sort_order,
    coalesce(incoming.client_updated_at, 0),
    incoming.deleted_at
  from jsonb_to_recordset(coalesce(p_categories, '[]'::jsonb)) as incoming(
    id text,
    name text,
    color text,
    sort_order integer,
    client_updated_at bigint,
    deleted_at bigint
  )
  order by incoming.id
  on conflict (user_id, id) do update set
    name = excluded.name,
    color = excluded.color,
    sort_order = excluded.sort_order,
    client_updated_at = excluded.client_updated_at,
    deleted_at = excluded.deleted_at
  where excluded.client_updated_at > public.rep_categories.client_updated_at
     or (
       excluded.client_updated_at = public.rep_categories.client_updated_at
       and excluded.deleted_at is not null
       and public.rep_categories.deleted_at is null
     )
     or (
       excluded.client_updated_at = public.rep_categories.client_updated_at
       and (excluded.deleted_at is null) = (public.rep_categories.deleted_at is null)
       and jsonb_build_array(
         excluded.name,
         excluded.color,
         excluded.sort_order,
         excluded.deleted_at
       )::text > jsonb_build_array(
         public.rep_categories.name,
         public.rep_categories.color,
         public.rep_categories.sort_order,
         public.rep_categories.deleted_at
       )::text
     );

  get diagnostics affected = row_count;
  return affected;
end;
$$;

revoke execute on function public.upsert_rep_categories_lww(jsonb) from public, anon;
grant execute on function public.upsert_rep_categories_lww(jsonb) to authenticated;

