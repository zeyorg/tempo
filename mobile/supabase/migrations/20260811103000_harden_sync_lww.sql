-- Harden the LWW sync boundary after the initial rollout.
--
-- The RPCs remain atomic and idempotent: callers may safely retry a batch
-- after PostgreSQL aborts a transaction (for example with SQLSTATE 40P01).
-- Sorting every batch by its conflict key makes concurrent callers acquire
-- row locks consistently and therefore makes that retry path exceptional.

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'rep_categories_id_format_check'
      and conrelid = 'public.rep_categories'::regclass
  ) then
    alter table public.rep_categories
      add constraint rep_categories_id_format_check
      check (id ~ '^[A-Za-z0-9_-]{1,128}$');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'rep_categories_name_length_check'
      and conrelid = 'public.rep_categories'::regclass
  ) then
    alter table public.rep_categories
      add constraint rep_categories_name_length_check
      check (length(name) between 1 and 80);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'rep_categories_color_format_check'
      and conrelid = 'public.rep_categories'::regclass
  ) then
    alter table public.rep_categories
      add constraint rep_categories_color_format_check
      check (color ~ '^#[0-9A-Fa-f]{6}$');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'rep_categories_sort_order_check'
      and conrelid = 'public.rep_categories'::regclass
  ) then
    alter table public.rep_categories
      add constraint rep_categories_sort_order_check
      check (sort_order >= 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'rep_categories_client_updated_at_check'
      and conrelid = 'public.rep_categories'::regclass
  ) then
    alter table public.rep_categories
      add constraint rep_categories_client_updated_at_check
      check (client_updated_at >= 0);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'rep_categories_deleted_at_check'
      and conrelid = 'public.rep_categories'::regclass
  ) then
    alter table public.rep_categories
      add constraint rep_categories_deleted_at_check
      check (
        deleted_at is null
        or (deleted_at >= 0 and deleted_at <= client_updated_at)
      );
  end if;
end
$$;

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

-- This function is invoked by pg_cron as its owner. No mobile or anonymous
-- client needs direct access to this SECURITY DEFINER operation.
create or replace function public.prune_live_activity_push_tokens()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.live_activity_push_tokens
  where (sent_at is not null and sent_at < now() - interval '1 day')
     or target_at < now() - interval '1 day';
$$;

revoke execute on function public.prune_live_activity_push_tokens() from public, anon, authenticated, service_role;
