create sequence public.revenuecat_snapshot_order_seq
  as bigint
  minvalue 1
  maxvalue 9007199254740991
  start with 1
  increment by 1
  cache 1
  no cycle;

alter table public.user_entitlements
  add column snapshot_order bigint not null default 0
  check (snapshot_order between 0 and 9007199254740991);

revoke all on sequence public.revenuecat_snapshot_order_seq from public, anon, authenticated, service_role;
grant usage on sequence public.revenuecat_snapshot_order_seq to service_role;

create function public.reserve_revenuecat_snapshot_order()
returns bigint
language sql
security invoker
set search_path = ''
as $$
  select pg_catalog.nextval('public.revenuecat_snapshot_order_seq'::regclass);
$$;

revoke all on function public.reserve_revenuecat_snapshot_order() from public, anon, authenticated, service_role;
grant execute on function public.reserve_revenuecat_snapshot_order() to service_role;

-- Keep the legacy writer usable only until a row has received its first ordered snapshot.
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
  where public.user_entitlements.snapshot_order = 0
    and excluded.event_timestamp_ms > public.user_entitlements.event_timestamp_ms;

  get diagnostics affected = row_count;
  return affected = 1;
end;
$$;

revoke all on function public.record_revenuecat_entitlement(uuid, boolean, timestamptz, bigint, text) from public, anon, authenticated, service_role;
grant execute on function public.record_revenuecat_entitlement(uuid, boolean, timestamptz, bigint, text) to service_role;

create function public.record_revenuecat_entitlement_snapshot(
  p_user_id uuid,
  p_is_active boolean,
  p_expires_at timestamptz,
  p_event_timestamp_ms bigint,
  p_event_id text,
  p_snapshot_order bigint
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
  if p_snapshot_order is null or p_snapshot_order not between 1 and 9007199254740991 then
    raise exception 'invalid snapshot order' using errcode = '22023';
  end if;

  insert into public.user_entitlements (
    user_id,
    entitlement_id,
    is_active,
    expires_at,
    event_timestamp_ms,
    snapshot_order,
    last_event_id,
    updated_at
  ) values (
    p_user_id,
    'tempo_premium',
    p_is_active and p_expires_at > statement_timestamp(),
    p_expires_at,
    p_event_timestamp_ms,
    p_snapshot_order,
    p_event_id,
    statement_timestamp()
  )
  on conflict (user_id, entitlement_id) do update set
    is_active = excluded.is_active,
    expires_at = excluded.expires_at,
    event_timestamp_ms = excluded.event_timestamp_ms,
    snapshot_order = excluded.snapshot_order,
    last_event_id = excluded.last_event_id,
    updated_at = excluded.updated_at
  where excluded.snapshot_order > public.user_entitlements.snapshot_order;

  get diagnostics affected = row_count;
  return affected = 1;
end;
$$;

revoke all on function public.record_revenuecat_entitlement_snapshot(uuid, boolean, timestamptz, bigint, text, bigint) from public, anon, authenticated, service_role;
grant execute on function public.record_revenuecat_entitlement_snapshot(uuid, boolean, timestamptz, bigint, text, bigint) to service_role;
