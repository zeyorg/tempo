-- First-class dated plan records use one row per stable id and an atomic
-- server-side LWW writer. They intentionally do not live in profiles.preferences:
-- a whole JSONB preference overwrite cannot merge independent plan edits.

alter table public.sessions
  add column scheduled_rep_id text,
  add column plan_reference jsonb,
  add constraint sessions_scheduled_rep_id_format_check
    check (scheduled_rep_id is null or scheduled_rep_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  add constraint sessions_plan_reference_shape_check
    check (
      plan_reference is null
      or (
        jsonb_typeof(plan_reference) = 'object'
        and plan_reference ?& array['kind', 'sourceId', 'occurrenceDayKey']
        and plan_reference - array['kind', 'sourceId', 'occurrenceDayKey'] = '{}'::jsonb
        and jsonb_typeof(plan_reference -> 'kind') = 'string'
        and plan_reference ->> 'kind' in ('one-off', 'recurring')
        and jsonb_typeof(plan_reference -> 'sourceId') = 'string'
        and plan_reference ->> 'sourceId' ~ '^[A-Za-z0-9_-]{1,128}$'
        and jsonb_typeof(plan_reference -> 'occurrenceDayKey') = 'string'
        and plan_reference ->> 'occurrenceDayKey' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        and to_char((plan_reference ->> 'occurrenceDayKey')::date, 'YYYY-MM-DD')
          = plan_reference ->> 'occurrenceDayKey'
      )
    );

create table public.planned_reps (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  day_key date not null,
  local_time text,
  goal text not null,
  duration_minutes integer not null,
  mode text not null,
  depth text not null,
  category text,
  predicted_escape_route text,
  reminder_enabled boolean,
  created_at_ms bigint not null,
  client_updated_at bigint not null,
  deleted_at bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  constraint planned_reps_id_format_check
    check (id ~ '^[A-Za-z0-9_-]{1,128}$'),
  constraint planned_reps_local_time_check
    check (local_time is null or local_time ~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$'),
  constraint planned_reps_duration_check
    check (duration_minutes between 1 and 1440),
  constraint planned_reps_mode_check
    check (mode in ('Intense', 'Moderate', 'Light', 'Recovery')),
  constraint planned_reps_depth_check
    check (depth in ('Deep', 'Shallow')),
  constraint planned_reps_escape_route_check
    check (predicted_escape_route is null or predicted_escape_route in (
      'None', 'Phone', 'Short-form content', 'Email', 'Fatigue', 'Anxiety', 'Task switching', 'Other'
    )),
  constraint planned_reps_clock_check
    check (
      created_at_ms between 0 and 9007199254740991
      and client_updated_at between created_at_ms and 9007199254740991
    ),
  constraint planned_reps_deleted_at_check
    check (deleted_at is null or (deleted_at >= created_at_ms and deleted_at <= client_updated_at))
);

create index planned_reps_user_day_idx on public.planned_reps (user_id, day_key);

alter table public.planned_reps enable row level security;

create policy "planned_reps_select_own"
  on public.planned_reps for select to authenticated
  using (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );

create policy "planned_reps_insert_own"
  on public.planned_reps for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
    and (select pg_catalog.current_setting('tempo.planned_reps_lww', true)) = 'on'
  );

create policy "planned_reps_update_own"
  on public.planned_reps for update to authenticated
  using (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
    and (select pg_catalog.current_setting('tempo.planned_reps_lww', true)) = 'on'
  )
  with check (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
    and (select pg_catalog.current_setting('tempo.planned_reps_lww', true)) = 'on'
  );

-- Physical deletion is not part of the client contract; remove writes a row
-- tombstone. The RPC marks its transaction while doing LWW writes, so direct
-- Data API INSERT/UPDATE cannot bypass per-record conflict handling.
revoke all on public.planned_reps from public, anon, authenticated;
grant select, insert, update on public.planned_reps to authenticated;

create trigger planned_reps_touch_updated_at
before update on public.planned_reps
for each row execute function public.touch_updated_at();

create or replace function public.upsert_planned_reps_lww(p_planned_reps jsonb)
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
    incoming.created_at_ms,
    incoming.client_updated_at,
    incoming.deleted_at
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

-- Keep existing session upsert semantics (including account ownership checks,
-- session tombstone suppression, and semantic LWW) while persisting plan links.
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
