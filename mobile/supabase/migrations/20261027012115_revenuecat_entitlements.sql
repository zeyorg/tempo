-- RevenueCat's authenticated webhook is the only writer for this server-side entitlement state.
create table public.user_entitlements (
  user_id uuid not null references auth.users (id) on delete cascade,
  entitlement_id text not null check (entitlement_id = 'tempo_premium'),
  is_active boolean not null,
  expires_at timestamptz not null,
  event_timestamp_ms bigint not null check (event_timestamp_ms between 0 and 8640000000000000),
  last_event_id text not null check (char_length(last_event_id) between 1 and 128),
  updated_at timestamptz not null default now(),
  primary key (user_id, entitlement_id)
);

alter table public.user_entitlements enable row level security;
revoke all on table public.user_entitlements from public, anon, authenticated, service_role;
grant select on table public.user_entitlements to authenticated;
grant select, insert, update on table public.user_entitlements to service_role;

create policy "owners can read their own server entitlements"
  on public.user_entitlements
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and ((select auth.jwt()) ->> 'is_anonymous')::boolean is false
    and (not is_active or expires_at > statement_timestamp())
  );

-- The invoker view makes expiry authoritative even if RevenueCat's EXPIRATION webhook is delayed.
create view public.current_user_entitlements
with (security_invoker = true)
as
select
  user_id,
  entitlement_id,
  is_active and expires_at > statement_timestamp() as is_active,
  expires_at,
  event_timestamp_ms,
  last_event_id,
  updated_at
from public.user_entitlements;

revoke all on table public.current_user_entitlements from public, anon, authenticated, service_role;
grant select on table public.current_user_entitlements to authenticated;

create or replace function public.record_revenuecat_entitlement(
  p_user_id uuid,
  p_is_active boolean,
  p_expires_at timestamptz,
  p_event_timestamp_ms bigint,
  p_event_id text
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  affected integer;
begin
  if p_user_id is null or p_is_active is null or p_expires_at is null then
    raise exception 'invalid entitlement state' using errcode = '22023';
  end if;
  if p_event_timestamp_ms is null or p_event_timestamp_ms not between 0 and 8640000000000000 then
    raise exception 'invalid event timestamp' using errcode = '22023';
  end if;
  if p_event_id is null or char_length(p_event_id) not between 1 and 128 then
    raise exception 'invalid event id' using errcode = '22023';
  end if;

  insert into public.user_entitlements (
    user_id,
    entitlement_id,
    is_active,
    expires_at,
    event_timestamp_ms,
    last_event_id,
    updated_at
  ) values (
    p_user_id,
    'tempo_premium',
    p_is_active and p_expires_at > statement_timestamp(),
    p_expires_at,
    p_event_timestamp_ms,
    p_event_id,
    statement_timestamp()
  )
  on conflict (user_id, entitlement_id) do update set
    is_active = excluded.is_active,
    expires_at = excluded.expires_at,
    event_timestamp_ms = excluded.event_timestamp_ms,
    last_event_id = excluded.last_event_id,
    updated_at = excluded.updated_at
  where excluded.event_timestamp_ms > public.user_entitlements.event_timestamp_ms;

  get diagnostics affected = row_count;
  return affected = 1;
end;
$$;

revoke execute on function public.record_revenuecat_entitlement(uuid, boolean, timestamptz, bigint, text) from public, anon, authenticated;
grant execute on function public.record_revenuecat_entitlement(uuid, boolean, timestamptz, bigint, text) to service_role;
