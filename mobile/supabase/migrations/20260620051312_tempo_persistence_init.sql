-- Tempo persistence: profiles (identity + non-session UserState as JSONB)
-- + sessions (queryable rep/urge rows). Applied to project spzhyejksfcwwzhxldjr.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  onboarding_complete boolean not null default false,
  is_pro boolean not null default false,
  paywall_choice text,
  preferences jsonb not null default '{}'::jsonb,
  shutdown_notes jsonb not null default '[]'::jsonb,
  tomorrows_task jsonb,
  active_challenges jsonb not null default '[]'::jsonb,
  completed_challenges jsonb not null default '[]'::jsonb,
  last_shutdown_date text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text,
  mode text,
  depth text,
  goal text,
  start_time bigint,
  end_time bigint,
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
  pauses jsonb not null default '[]'::jsonb,
  parked_thoughts jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists sessions_user_start_idx on public.sessions (user_id, start_time desc);

-- Row Level Security: each user only ever touches their own rows.
alter table public.profiles enable row level security;
alter table public.sessions enable row level security;

create policy "profiles_select_own" on public.profiles for select to authenticated using ((select auth.uid()) = id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check ((select auth.uid()) = id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy "profiles_update_own" on public.profiles for update to authenticated using ((select auth.uid()) = id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false) with check ((select auth.uid()) = id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy "profiles_delete_own" on public.profiles for delete to authenticated using ((select auth.uid()) = id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

create policy "sessions_select_own" on public.sessions for select to authenticated using ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy "sessions_insert_own" on public.sessions for insert to authenticated with check ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy "sessions_update_own" on public.sessions for update to authenticated using ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false) with check ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy "sessions_delete_own" on public.sessions for delete to authenticated using ((select auth.uid()) = user_id and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);

-- keep updated_at fresh on every row update
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at before update on public.profiles for each row execute function public.touch_updated_at();
create trigger sessions_touch_updated_at before update on public.sessions for each row execute function public.touch_updated_at();

-- auto-create a profile row when a user signs up (anonymous users -- is_anonymous
-- = true on the JWT -- are blocked from this table by the is_anonymous check
-- baked into the RLS policies above, not by the separate 20260702_revoke_anon_
-- table_grants migration, which only revokes privileges from the unauthenticated
-- `anon` Postgres role, a different mechanism entirely)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

-- This SECURITY DEFINER function must only run from the trigger, never via RPC.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
