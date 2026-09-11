-- Durable session deletion for multi-device convergence.
-- Tombstones remain separate from visible session rows, and every stale
-- session upsert checks this table before it may recreate a deleted id.

create table public.session_tombstones (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  deleted_at bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  constraint session_tombstones_id_format_check
    check (id ~ '^[A-Za-z0-9_-]{1,128}$'),
  constraint session_tombstones_deleted_at_check
    check (deleted_at >= 0)
);

alter table public.session_tombstones enable row level security;

create policy "session_tombstones_select_own"
  on public.session_tombstones for select to authenticated
  using (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );

create policy "session_tombstones_insert_own"
  on public.session_tombstones for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );

create policy "session_tombstones_update_own"
  on public.session_tombstones for update to authenticated
  using (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  )
  with check (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );

create policy "session_tombstones_delete_own"
  on public.session_tombstones for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );

grant select, insert, update, delete on public.session_tombstones to authenticated;
revoke all on public.session_tombstones from anon;

create trigger session_tombstones_touch_updated_at
before update on public.session_tombstones
for each row execute function public.touch_updated_at();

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

-- Preserve the existing atomic LWW session upsert while refusing any id that
-- has a durable tombstone. Stale devices may keep retrying, but cannot revive it.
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

  insert into public.sessions (
    id,
    user_id,
    type,
    mode,
    depth,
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
