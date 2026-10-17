-- Persist a per-account reset cutoff so stale devices cannot restore reps that
-- were cleared before their next sync. Session writes take the same profile-row
-- lock, making the cutoff and its delete/tombstone work atomic with uploads.

alter table public.profiles
  add column session_history_reset_at bigint,
  add constraint profiles_session_history_reset_at_check
    check (session_history_reset_at is null or session_history_reset_at >= 0);

grant insert (session_history_reset_at) on public.profiles to authenticated;
grant update (session_history_reset_at) on public.profiles to authenticated;

create or replace function public.keep_session_history_reset_monotonic()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.session_history_reset_at is not null then
    new.session_history_reset_at := greatest(
      old.session_history_reset_at,
      new.session_history_reset_at
    );
  end if;
  return new;
end;
$$;

revoke all on function public.keep_session_history_reset_monotonic() from public, anon, authenticated;

create trigger profiles_keep_session_history_reset_monotonic
before update of session_history_reset_at on public.profiles
for each row execute function public.keep_session_history_reset_monotonic();

create or replace function public.apply_session_history_reset()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  previous_reset_at bigint;
begin
  if tg_op = 'UPDATE' then
    previous_reset_at := old.session_history_reset_at;
  end if;

  if new.session_history_reset_at is null
     or (previous_reset_at is not null and new.session_history_reset_at <= previous_reset_at) then
    return new;
  end if;

  insert into public.session_tombstones (id, user_id, deleted_at)
  select session.id, new.id, new.session_history_reset_at
  from public.sessions as session
  where session.user_id = new.id
    and (session.start_time is null or session.start_time <= new.session_history_reset_at)
  order by session.id
  on conflict (user_id, id) do update set
    deleted_at = excluded.deleted_at
  where excluded.deleted_at > public.session_tombstones.deleted_at;

  delete from public.sessions as session
  where session.user_id = new.id
    and (session.start_time is null or session.start_time <= new.session_history_reset_at);

  return new;
end;
$$;

revoke all on function public.apply_session_history_reset() from public, anon, authenticated;

create trigger profiles_apply_session_history_reset
 after insert or update on public.profiles
 for each row execute function public.apply_session_history_reset();

create or replace function public.reject_pre_reset_session_rows()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  reset_at bigint;
begin
  if new.user_id is null then
    return new;
  end if;

  -- Every session upsert reaches this BEFORE INSERT trigger before it can
  -- lock or update a conflicting session row. If the upload wins first, the
  -- reset trigger removes it; if reset wins, this sees the new cutoff.
  select profile.session_history_reset_at
  into reset_at
  from public.profiles as profile
  where profile.id = new.user_id
  for update;

  if reset_at is not null
     and (new.start_time is null or new.start_time <= reset_at) then
    return null;
  end if;

  return new;
end;
$$;

revoke all on function public.reject_pre_reset_session_rows() from public, anon, authenticated;

create trigger sessions_reject_pre_reset_rows
before insert on public.sessions
for each row execute function public.reject_pre_reset_session_rows();
