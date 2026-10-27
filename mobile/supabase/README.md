# Supabase

Backend for Tempo (project ref `spzhyejksfcwwzhxldjr`). The app is **local-first**:
AsyncStorage is the source of truth; `src/supabase/` syncs in the background
(push-on-save + push-on-foreground, pull-and-merge on boot) **once the user has
a real account**. There is no anonymous-auth-on-boot path — `getSyncUserId()`
returns `null` for an anonymous session, so a purely local install never
touches Supabase until sign-up/sign-in.

## Schema

- `sessions` — one queryable row per rep/urge (RLS: owner only).
- `profiles` — identity + the rest of `UserState` as JSONB; auto-created by the
  `handle_new_user` trigger.

Migrations live in `migrations/`. The current schema is
`migrations/20260620051312_tempo_persistence_init.sql`.

## Changing the schema

Requires the [Supabase CLI](https://supabase.com/docs/guides/local-development)
(`npm i -g supabase`, then `supabase login` and `supabase link --project-ref spzhyejksfcwwzhxldjr`).

1. Write SQL and apply it (via the CLI or the dashboard SQL editor).
2. Save it as a new file in `migrations/` (`supabase migration new <name>`).
3. Run `npm run db:types` to regenerate `src/supabase/types.gen.ts`.
4. Run `supabase db advisors --linked` (or MCP `get_advisors`) and fix any
   security/perf lints.

## Config

Client reads `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
Local dev: `mobile/.env` (gitignored; see `.env.example`). Builds: `eas.json` `env`
per profile. The publishable key is safe to ship — RLS enforces per-user access.

## Before public launch

- Enable **CAPTCHA** on anonymous sign-in (Auth → Attack Protection) to prevent
  abuse / MAU bloat.
- Consider **Pro tier** for point-in-time recovery once real user data exists.
- Account linking (anon → Sign in with Apple / email) is **deferred** — and when
  built, its entry point is the **Profile screen, not onboarding**.

## RevenueCat entitlement webhook (local preparation)

The `revenuecat-webhook` Edge Function and migrations
`20261027012115_revenuecat_entitlements.sql` and
`20261027071829_revenuecat_snapshot_order.sql` form a server-only path. The app
still reads the RevenueCat SDK; this work does not change client entitlement
behavior or deploy anything. Apply both migrations before deploying the updated
function; until then its new RPC calls will fail closed with retryable 503s.

Configure these exact runtime variable names as Edge Function secrets/server
configuration; do not put them in app or `EXPO_PUBLIC_*` files:

- `REVENUECAT_WEBHOOK_AUTHORIZATION` — private shared authorization value; configure
  it as the RevenueCat webhook's `Authorization` header and as an Edge Function secret.
- `REVENUECAT_SECRET_API_KEY` — RevenueCat API v2 secret key with
  `customer_information:subscriptions:read` permission.
- `REVENUECAT_PROJECT_ID` — RevenueCat project ID used to form the fixed v2 endpoint.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` — used only by the server function
  to reserve a snapshot order and call the atomic entitlement RPC. Never expose
  the service-role key to the app.

The reconciliation reader uses RevenueCat API v2's read-only
`GET /v2/projects/{project_id}/customers/{customer_id}/subscriptions` with
`environment=production` and `limit=100`. It URL-encodes IDs, pins requests to
`https://api.revenuecat.com`, follows only validated same-endpoint pagination,
and keeps the production filter on every page. API v2 subscription entries carry
an `environment`, `customer_id`, `store`, `gives_access`, period end fields, and
attached entitlement objects with both internal `id` and `lookup_key`. Every
subscription row must match the requested `customer_id`, and `store` must be a
non-empty string. Tempo matches the exact `lookup_key` `tempo_premium`, not the
internal entitlement ID; only an `active` matching entitlement grants access.
RevenueCat's documented `inactive` state is non-granting. Promotional
subscriptions are excluded. The effective row expiry is the latest
`current_period_ends_at`/`ends_at` among active, non-promotional production
subscriptions that grant that lookup key. `gives_access` is authoritative,
including during grace, but reconciliation writes active access only when
RevenueCat returns a future finite period end. The provider schema does not
establish that every grace-period response has such an expiry; if `gives_access`
is true while both period ends are null or past, the snapshot returns retryable
503 and does not write. This is a specific unresolved live-provider
response-shape gate, not demonstrated full grace support; no expiry is
synthesized. A valid empty subscription list is inactive; malformed,
inconsistent, unsupported, truncated, timed-out, rate-limited, or failed API
data returns retryable 503 and does not write that user's row. The response
reader caps each body at 256 KiB, each request at 5 seconds, subscription
pagination at three pages, and total provider requests at six per user across
subscription and embedded entitlement pages.

`TRANSFER` validates both `transferred_from` and `transferred_to` string arrays,
then reconciles each distinct UUID in both lists against that user's production
subscription snapshot. Non-UUID IDs (including anonymous RevenueCat IDs) are
skipped; no aliases or `original_app_user_id` fallback is used, and writes always
stay with the requested Supabase UUID. Each side is bounded to 100 entries and a
transfer to 20 unique UUIDs; at most 10 users are reconciled concurrently. A
failed lookup/write does not stop attempts for other users, but the event returns
503 and no guessed state is written for the failed user. An explicit `SANDBOX`
transfer is acknowledged without a lookup or write. Missing or unknown transfer
environments are accepted only because the request itself is explicitly filtered
to production.

Every supported ordinary lifecycle event (`INITIAL_PURCHASE`, `RENEWAL`,
`UNCANCELLATION`, `SUBSCRIPTION_EXTENDED`, `REFUND_REVERSED`, `CANCELLATION`,
`EXPIRATION`, and `BILLING_ISSUE`) reconciles the customer's current production
snapshot; event expiry/grace fields and `entitlement_ids` do not determine access.
This prevents an older event, one product's expiry, or a billing issue from
revoking access still granted by another production subscription. Ordinary
events require `environment: PRODUCTION`; missing or unknown environments are
rejected. Explicit `SANDBOX` events are acknowledged without reserving an order,
looking up RevenueCat, or writing entitlement state. A `BILLING_ERROR`
cancellation remains an ignored acknowledgment. Unsupported event types remain
acknowledged without a lookup or write.

No lifetime, non-renewing purchase, promotional grant, beta grant event, or new
product mapping is derived from RevenueCat webhook events. Other events,
including `SUBSCRIPTION_PAUSED` and `TEMPORARY_ENTITLEMENT_GRANT`, remain ignored.

API v2 does not document a response-level subscription snapshot timestamp. For
each customer, the function reserves a value from `revenuecat_snapshot_order_seq`
before the provider lookup. The sequence is cache-one, non-cycling, and capped at
`Number.MAX_SAFE_INTEGER`; its token is an ordering revision, never a timestamp.
The atomic snapshot writer updates only when that revision is greater than the
stored `snapshot_order`, so a delayed result from an earlier request cannot
overwrite a later snapshot across independent Edge isolates. A provider failure
may consume a sequence value but never writes entitlement state; allocation
failure returns retryable 503 before contacting RevenueCat. The allocator and
writer are `SECURITY INVOKER`; only `service_role` can execute them or use the
sequence. App roles have no sequence privileges; `snapshot_order` is non-secret
ordering metadata and remains subject to the table's existing owner-read policy.

`event_timestamp_ms` always stores RevenueCat's original event timestamp. The
legacy five-argument `record_revenuecat_entitlement` RPC remains available for
unversioned rows only; it cannot overwrite a row after its first ordered snapshot.
For an inactive snapshot with no provider expiry, the required `expires_at` field
uses the event timestamp as an inert fallback; the snapshot order is never
converted into a time value. Active provider access still requires a finite,
future expiry.

The migrations store only `tempo_premium`. `app_user_id` must be a UUID; aliases
and `original_app_user_id` are not fallbacks. The owner-only SELECT policy hides
active rows after `expires_at`, and `current_user_entitlements` is an invoker-safe
view. The snapshot writer compares `snapshot_order`; the legacy writer retains
its event-time comparison only while the row is still unversioned.

RevenueCat retries a webhook that does not get a 200 five times, after 5, 10, 20,
40 and 80 minutes (155 minutes in all), then stops. An outage longer than that
drops events unless someone uses the Retry button on the RevenueCat webhook page
after the function recovers.

Run Node handler/source/schema checks with `npm test` from `mobile/`. The webhook
tests use a fake fetch transport and do not call RevenueCat or Supabase. The pgTAP
RLS/RPC suites are `supabase/tests/revenuecat_entitlements.test.sql` and
`supabase/tests/revenuecat_snapshot_order.test.sql`; run them against a disposable
local PostgreSQL/Supabase database. Both migrations remain local and undeployed in
this preparation.

## Beta grant extension (local preparation)

The local-only migration `20261027090655_server_premium_beta_grants.sql` adds a
separate account-bound `tempo_premium` grant relation. The effective
`current_user_entitlements` view combines an active RevenueCat snapshot **or** a
valid, unrevoked grant; neither source overwrites the other. A grant (finite or
permanent) remains inactive until its `granted_at` timestamp. RLS permits only a
non-anonymous authenticated owner to read their row. Only `service_role` can
issue or update/revoke grants; clients cannot write grants, and no grant endpoint
or beta cohort is configured. No grant rows have been assigned.

This migration is not deployed. The app retains its current client Premium
authority (RevenueCat SDK plus the existing beta preference/build path), and the
new reader is deliberately not wired into `AppRoot`. Do not cut over client
authority or publish a beta build until all of these are resolved:

- Provision and verify the required server-side RevenueCat credentials; none were
  configured by this local preparation.
- Reconcile/seed current production subscribers server-side, or prove there are
  none, before making the server view authoritative.
- Approve the beta cohort as permanent Supabase Auth UUIDs, the grant duration
  and revocation rule, and how any local-only testers will bind an account.
- Verify the live RevenueCat grace response shape; access without a finite future
  expiry remains unverified and no expiry is synthesized.
- Separately authorize and verify hosted migration/function deployment and the
  client rollout. This task made no remote reads or writes.
