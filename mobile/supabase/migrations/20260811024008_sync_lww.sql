-- Semantic client edit clocks for cross-device last-write-wins sync.
-- The server-managed updated_at column remains an audit timestamp only.
alter table public.sessions
  add column if not exists client_updated_at bigint;

update public.sessions
set client_updated_at = coalesce(
  client_updated_at,
  end_time,
  start_time,
  (extract(epoch from updated_at) * 1000)::bigint,
  0
)
where client_updated_at is null;

alter table public.sessions
  alter column client_updated_at set default 0,
  alter column client_updated_at set not null;

comment on column public.sessions.client_updated_at is
  'Client-authored epoch milliseconds for semantic last-write-wins. Do not replace with server updated_at.';

-- Preserve legacy ids and array order while adding the category record clocks
-- required for rename/color/reorder/delete reconciliation.
update public.profiles
set rep_categories = coalesce((
  select jsonb_agg(
    category.value || jsonb_build_object(
      'sortOrder', coalesce((category.value ->> 'sortOrder')::integer, category.ordinality - 1),
      'updatedAt', coalesce((category.value ->> 'updatedAt')::bigint, 0)
    )
    order by category.ordinality
  )
  from jsonb_array_elements(public.profiles.rep_categories) with ordinality as category(value, ordinality)
), '[]'::jsonb)
where jsonb_typeof(rep_categories) = 'array';

create table if not exists public.rep_categories (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null,
  sort_order integer not null,
  client_updated_at bigint not null default 0,
  deleted_at bigint,
  primary key (user_id, id)
);

alter table public.rep_categories enable row level security;

create policy "rep_categories_select_own"
  on public.rep_categories for select to authenticated
  using ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy "rep_categories_insert_own"
  on public.rep_categories for insert to authenticated
  with check ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy "rep_categories_update_own"
  on public.rep_categories for update to authenticated
  using ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false)
  with check ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy "rep_categories_delete_own"
  on public.rep_categories for delete to authenticated
  using ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

grant select, insert, update, delete on public.rep_categories to authenticated;
revoke all on public.rep_categories from anon;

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
  category.value ->> 'id',
  profile.id,
  category.value ->> 'name',
  category.value ->> 'color',
  coalesce((category.value ->> 'sortOrder')::integer, category.ordinality - 1),
  coalesce((category.value ->> 'updatedAt')::bigint, 0),
  (category.value ->> 'deletedAt')::bigint
from public.profiles as profile
cross join lateral jsonb_array_elements(profile.rep_categories) with ordinality as category(value, ordinality)
where category.value ? 'id'
  and category.value ? 'name'
  and category.value ? 'color'
on conflict (user_id, id) do nothing;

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
  where incoming.id ~ '^[A-Za-z0-9_-]{1,128}$'
    and length(incoming.name) between 1 and 80
    and incoming.color ~ '^#[0-9A-Fa-f]{6}$'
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
