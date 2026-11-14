-- TEM-305 decision 305-A removed the beta grant path from the repo, but the hosted
-- database still has 20261027090655_server_premium_beta_grants applied. That left the
-- beta table and the grant-aware view live with no repo counterpart.
--
-- This forward migration makes the hosted schema match the repo: restore the
-- subscription-only view, then drop the unused grant table. The table was never
-- writable by a client role, and it holds no rows.

create or replace view public.current_user_entitlements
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

-- The creating migration was removed from the repo, so a fresh database may
-- never have had this table. Hosted already applied both, so this is a no-op
-- there.
drop table if exists public.beta_entitlement_grants;
