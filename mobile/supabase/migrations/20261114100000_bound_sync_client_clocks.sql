-- Bound client-supplied LWW clocks (TEM release audit follow-up).
--
-- The sync RPCs trusted any nonnegative client_updated_at and only applied
-- `excluded > stored`. A device with a clock far in the future could therefore
-- write a row that every correct clock fails to beat until real time caught up.
--
-- Each writer accepts clocks up to now() + 5 minutes. A larger clock is stored
-- as the server's now() instead, so it cannot outrank a correct client even
-- briefly. The five-minute allowance keeps ordinary device/server skew working
-- unchanged. Clamping (rather than raising) keeps the rest of a sync batch
-- writable when one device clock is wrong. Stored rows are untouched, and a
-- normal clock never changes.
--
-- The current definitions are copied from:
--   20261027100030_planned_reps_and_occurrence_refs.sql (sessions, planned reps)
--   20261017120000_refuse_cross_account_sync_rows.sql (categories, tombstones)

create or replace function public.upsert_sessions_lww(p_sessions jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  affected integer := 0;
  caller_id uuid := auth.uid();
  clock_now bigint :=
    (pg_catalog.floor(extract(epoch from pg_catalog.now()) * 1000))::bigint;
  clock_ceiling constant bigint := clock_now + 300000;
begin
  if caller_id is null then
    raise exception 'authentication required';
  end if;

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
    scheduled_rep_id,
    plan_reference,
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
    incoming.scheduled_rep_id,
    incoming.plan_reference,
    incoming.goal,
    incoming.start_time,
    incoming.end_time,
    case
      when coalesce(incoming.client_updated_at, incoming.end_time, incoming.start_time, 0)
        > clock_ceiling
        then clock_now
      else coalesce(incoming.client_updated_at, incoming.end_time, incoming.start_time, 0)
    end,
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
    scheduled_rep_id text,
    plan_reference jsonb,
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
    -- A missing key means an older client did not know this field; JSON null
    -- is an intentional clear. Inspect the original row, not the recordset,
    -- which maps both cases to SQL NULL.
    scheduled_rep_id = case when exists (
      select 1 from jsonb_array_elements(coalesce(p_sessions, '[]'::jsonb)) as original_row
      where original_row ->> 'id' = excluded.id and original_row ? 'scheduled_rep_id'
    ) then excluded.scheduled_rep_id else public.sessions.scheduled_rep_id end,
    plan_reference = case when exists (
      select 1 from jsonb_array_elements(coalesce(p_sessions, '[]'::jsonb)) as original_row
      where original_row ->> 'id' = excluded.id and original_row ? 'plan_reference'
    ) then excluded.plan_reference else public.sessions.plan_reference end,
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

create or replace function public.upsert_planned_reps_lww(p_planned_reps jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  affected integer := 0;
  caller_id uuid := auth.uid();
  clock_now bigint :=
    (pg_catalog.floor(extract(epoch from pg_catalog.now()) * 1000))::bigint;
  clock_ceiling constant bigint := clock_now + 300000;
begin
  if caller_id is null then
    raise exception 'authentication required';
  end if;

  -- Refuse cross-account snapshots before any write; never re-own a record.
  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_planned_reps, '[]'::jsonb)) as incoming_row
    where incoming_row ->> 'user_id' is not null
      and incoming_row ->> 'user_id' <> caller_id::text
  ) then
    raise exception 'sync rows belong to another account' using errcode = '42501';
  end if;

  perform pg_catalog.set_config('tempo.planned_reps_lww', 'on', true);

  insert into public.planned_reps (
    id,
    user_id,
    day_key,
    local_time,
    goal,
    duration_minutes,
    mode,
    depth,
    category,
    predicted_escape_route,
    reminder_enabled,
    created_at_ms,
    client_updated_at,
    deleted_at
  )
  select
    incoming.id,
    caller_id,
    incoming.day_key,
    incoming.local_time,
    incoming.goal,
    incoming.duration_minutes,
    incoming.mode,
    incoming.depth,
    incoming.category,
    incoming.predicted_escape_route,
    incoming.reminder_enabled,
    -- Values beyond the JavaScript safe integer range keep hitting the
    -- existing planned_reps_clock_check instead of being silently clamped.
    case
      when incoming.created_at_ms is null then null
      when incoming.created_at_ms > 9007199254740991 then incoming.created_at_ms
      when incoming.created_at_ms > clock_ceiling then clock_now
      else incoming.created_at_ms
    end,
    case
      when incoming.client_updated_at is null then null
      when incoming.client_updated_at > 9007199254740991 then incoming.client_updated_at
      when incoming.client_updated_at > clock_ceiling then clock_now
      else incoming.client_updated_at
    end,
    case
      when incoming.deleted_at is null then null
      when incoming.deleted_at > 9007199254740991 then incoming.deleted_at
      when incoming.deleted_at > clock_ceiling then clock_now
      else incoming.deleted_at
    end
  from jsonb_to_recordset(coalesce(p_planned_reps, '[]'::jsonb)) as incoming(
    id text,
    day_key date,
    local_time text,
    goal text,
    duration_minutes integer,
    mode text,
    depth text,
    category text,
    predicted_escape_route text,
    reminder_enabled boolean,
    created_at_ms bigint,
    client_updated_at bigint,
    deleted_at bigint
  )
  order by incoming.id
  on conflict (user_id, id) do update set
    day_key = excluded.day_key,
    local_time = excluded.local_time,
    goal = excluded.goal,
    duration_minutes = excluded.duration_minutes,
    mode = excluded.mode,
    depth = excluded.depth,
    category = excluded.category,
    predicted_escape_route = excluded.predicted_escape_route,
    reminder_enabled = excluded.reminder_enabled,
    created_at_ms = excluded.created_at_ms,
    client_updated_at = excluded.client_updated_at,
    deleted_at = excluded.deleted_at
  where excluded.client_updated_at > public.planned_reps.client_updated_at
     or (
       excluded.client_updated_at = public.planned_reps.client_updated_at
       and excluded.deleted_at is not null
       and public.planned_reps.deleted_at is null
     )
     or (
       excluded.client_updated_at = public.planned_reps.client_updated_at
       and excluded.deleted_at is not null
       and public.planned_reps.deleted_at is not null
       and excluded.deleted_at > public.planned_reps.deleted_at
     )
     or (
       excluded.client_updated_at = public.planned_reps.client_updated_at
       and (excluded.deleted_at is null) = (public.planned_reps.deleted_at is null)
       and coalesce(excluded.deleted_at, 0) = coalesce(public.planned_reps.deleted_at, 0)
       and (jsonb_build_array(
         excluded.day_key,
         excluded.local_time,
         excluded.goal,
         excluded.duration_minutes,
         excluded.mode,
         excluded.depth,
         excluded.category,
         excluded.predicted_escape_route,
         excluded.reminder_enabled,
         excluded.created_at_ms,
         excluded.deleted_at
       )::text COLLATE "C") > (jsonb_build_array(
         public.planned_reps.day_key,
         public.planned_reps.local_time,
         public.planned_reps.goal,
         public.planned_reps.duration_minutes,
         public.planned_reps.mode,
         public.planned_reps.depth,
         public.planned_reps.category,
         public.planned_reps.predicted_escape_route,
         public.planned_reps.reminder_enabled,
         public.planned_reps.created_at_ms,
         public.planned_reps.deleted_at
       )::text COLLATE "C")
     );

  get diagnostics affected = row_count;
  perform pg_catalog.set_config('tempo.planned_reps_lww', 'off', true);
  return affected;
end;
$$;

revoke execute on function public.upsert_planned_reps_lww(jsonb) from public, anon;
grant execute on function public.upsert_planned_reps_lww(jsonb) to authenticated;

create or replace function public.upsert_rep_categories_lww(p_categories jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  affected integer := 0;
  caller_id uuid := auth.uid();
  clock_now bigint :=
    (pg_catalog.floor(extract(epoch from pg_catalog.now()) * 1000))::bigint;
  clock_ceiling constant bigint := clock_now + 300000;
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
    case
      when coalesce(incoming.client_updated_at, 0) > clock_ceiling then clock_now
      else coalesce(incoming.client_updated_at, 0)
    end,
    case
      when incoming.deleted_at is null then null
      when incoming.deleted_at > clock_ceiling then clock_now
      else incoming.deleted_at
    end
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

create or replace function public.upsert_session_tombstones(p_tombstones jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  affected integer := 0;
  caller_id uuid := auth.uid();
  clock_now bigint :=
    (pg_catalog.floor(extract(epoch from pg_catalog.now()) * 1000))::bigint;
  clock_ceiling constant bigint := clock_now + 300000;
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
  select
    incoming.id,
    caller_id,
    case
      when incoming.deleted_at is null then null
      when incoming.deleted_at > clock_ceiling then clock_now
      else incoming.deleted_at
    end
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
