create table public.beta_entitlement_grants (
  user_id uuid not null references auth.users (id) on delete cascade,
  entitlement_id text not null check (entitlement_id = 'tempo_premium'),
  granted_at timestamptz not null default statement_timestamp(),
  expires_at timestamptz,
  revoked_at timestamptz,
  primary key (user_id, entitlement_id),
  check (expires_at is null or expires_at > granted_at),
  check (revoked_at is null or revoked_at >= granted_at)
);

alter table public.beta_entitlement_grants enable row level security;
revoke all on table public.beta_entitlement_grants from public, anon, authenticated, service_role;
grant select on table public.beta_entitlement_grants to authenticated;
grant select, insert, update on table public.beta_entitlement_grants to service_role;

create policy "owners can read their own beta entitlement grants"
  on public.beta_entitlement_grants
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and ((select auth.jwt()) ->> 'is_anonymous')::boolean is false
  );

create or replace view public.current_user_entitlements
with (security_invoker = true)
as
with grant_state as (
  select
    user_id,
    entitlement_id,
    bool_or(revoked_at is null and granted_at <= statement_timestamp() and (expires_at is null or expires_at > statement_timestamp())) as grant_active,
    bool_or(revoked_at is null and granted_at <= statement_timestamp() and expires_at is null) as permanent_grant_active,
    max(expires_at) filter (where revoked_at is null and granted_at <= statement_timestamp() and expires_at > statement_timestamp()) as finite_grant_expiry,
    max(expires_at) as latest_grant_expiry,
    max(coalesce(revoked_at, granted_at)) as grant_updated_at
  from public.beta_entitlement_grants
  group by user_id, entitlement_id
)
select
  coalesce(subscription.user_id, grant_state.user_id) as user_id,
  coalesce(subscription.entitlement_id, grant_state.entitlement_id) as entitlement_id,
  coalesce(subscription.is_active and subscription.expires_at > statement_timestamp(), false)
    or coalesce(grant_state.grant_active, false) as is_active,
  case
    when coalesce(grant_state.permanent_grant_active, false) then null::timestamptz
    when coalesce(subscription.is_active and subscription.expires_at > statement_timestamp(), false)
      and coalesce(grant_state.grant_active, false)
      then greatest(subscription.expires_at, grant_state.finite_grant_expiry)
    when coalesce(subscription.is_active and subscription.expires_at > statement_timestamp(), false)
      then subscription.expires_at
    when coalesce(grant_state.grant_active, false)
      then grant_state.finite_grant_expiry
    else coalesce(grant_state.latest_grant_expiry, subscription.expires_at)
  end as expires_at,
  subscription.event_timestamp_ms,
  subscription.last_event_id,
  coalesce(
    greatest(subscription.updated_at, grant_state.grant_updated_at),
    subscription.updated_at,
    grant_state.grant_updated_at
  ) as updated_at
from public.user_entitlements as subscription
full outer join grant_state
  on subscription.user_id = grant_state.user_id
  and subscription.entitlement_id = grant_state.entitlement_id;

revoke all on table public.current_user_entitlements from public, anon, authenticated, service_role;
grant select on table public.current_user_entitlements to authenticated;
