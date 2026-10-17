-- Prevent client clock drift or corrupt local data from setting an account reset
-- cutoff arbitrarily far ahead of database time and blocking future reps.
-- Existing high watermarks remain unchanged unless a client tries to raise them.

create or replace function public.keep_session_history_reset_monotonic()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  latest_allowed_reset_at bigint;
begin
  latest_allowed_reset_at :=
    floor(extract(epoch from statement_timestamp()) * 1000)::bigint + 300000;

  if tg_op = 'INSERT' then
    if new.session_history_reset_at is not null
       and new.session_history_reset_at > latest_allowed_reset_at then
      raise exception 'session history reset cutoff is too far in the future'
        using errcode = '22023';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.session_history_reset_at is not null
       and (old.session_history_reset_at is null
         or new.session_history_reset_at > old.session_history_reset_at)
       and new.session_history_reset_at > latest_allowed_reset_at then
      raise exception 'session history reset cutoff is too far in the future'
        using errcode = '22023';
    end if;

    if old.session_history_reset_at is not null then
      new.session_history_reset_at := greatest(
        old.session_history_reset_at,
        new.session_history_reset_at
      );
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.keep_session_history_reset_monotonic() from public, anon, authenticated;

create trigger profiles_validate_session_history_reset_insert
before insert on public.profiles
for each row execute function public.keep_session_history_reset_monotonic();
