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

The `revenuecat-webhook` Edge Function and `20261027012115_revenuecat_entitlements.sql`
form a server-only preparation path. The app still reads the RevenueCat SDK; this
work does not change client entitlement behavior or deploy anything.

The function requires these exact runtime variable names:

- `REVENUECAT_WEBHOOK_AUTHORIZATION` — private shared authorization value; configure
  it as the RevenueCat webhook's `Authorization` header and as an Edge Function secret.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` — used only by the server function
  to call the atomic entitlement RPC. Never expose the service-role key to the app.

The migration stores only `tempo_premium`. `app_user_id` must be a UUID; aliases
and `original_app_user_id` are not fallbacks. The owner-only SELECT policy hides
active rows after `expires_at`, and `current_user_entitlements` is an invoker-safe
view. The RPC accepts only strictly newer `event_timestamp_ms` values, so retries,
out-of-order, and equal-time events cannot replace newer state.

Handled subscription events are `INITIAL_PURCHASE`, `RENEWAL`, `UNCANCELLATION`,
`SUBSCRIPTION_EXTENDED`, `REFUND_REVERSED`, `CANCELLATION`, `EXPIRATION`, and
`BILLING_ISSUE` with a non-null grace-period expiry, plus `TRANSFER`, which is handled by its own path below. Cancellation preserves access
until the recorded expiry, except a `CUSTOMER_SUPPORT` (refund) cancellation, which
revokes at once. A refund can leave access valid, so the status check RevenueCat
recommends is not done. A `BILLING_ERROR` cancellation is ignored so it cannot shorten grace
access, and the paired `BILLING_ISSUE` or `EXPIRATION` controls state. Expiration
revokes immediately. There is one `tempo_premium` row per user and entitlement, not per
product, so an `EXPIRATION` for one product also revokes access that another active
product still grants. A `BILLING_ISSUE` whose `grace_period_expiration_at_ms` is `null` is acknowledged without a
write; an absent key returns 400. A `TRANSFER` revokes `tempo_premium` for each UUID in `transferred_from` at the
event timestamp and grants no destination, because its documented fields carry no
entitlement or expiry; the transfer writes nothing for the destination, so an existing
destination row is unchanged. A `TRANSFER` without an `environment` field is rejected with a 400 without a write.
That is a fail-closed default: the write is skipped, so the source keeps
`tempo_premium` until its recorded expiry. RevenueCat's Transfer fields table lists
`environment` as Sometimes, so whether it always sends the field is an open owner
decision. A `SANDBOX` event is acknowledged without a write. For handled event
types, a missing or unknown `environment` returns 400 and writes nothing; unsupported
event types are acknowledged first. Other event types (including `SUBSCRIPTION_PAUSED`
and `TEMPORARY_ENTITLEMENT_GRANT`) are ignored without a write. `NON_RENEWING_PURCHASE`
(one-time and lifetime purchases that do not auto-renew) is also ignored, so it grants
nothing. For these events on `tempo_premium`, a null or invalid expiration returns 400
and writes nothing: `INITIAL_PURCHASE`, `RENEWAL`, `UNCANCELLATION`,
`SUBSCRIPTION_EXTENDED`, `REFUND_REVERSED`, `EXPIRATION`, and a `CANCELLATION` that is not
`BILLING_ERROR`. Here invalid means not a non-negative safe-integer millisecond timestamp that `Date` can represent; a past date is accepted and stored inactive. A `CANCELLATION` for a non-renewing purchase can have a null `expiration_at_ms`; when that is null and its product maps to `tempo_premium`, it returns 400, and RevenueCat retries it until it stops after 5 retries. Beta grants remain a separate
product decision; this code grants none.

RevenueCat retries a webhook that does not get a 200 five times, after 5, 10, 20, 40 and
80 minutes (155 minutes in all), then stops. An outage longer than that drops events
unless someone uses the Retry button on the RevenueCat webhook page after the function
recovers.

Run the Node handler and source/schema checks with `npm test` from `mobile/`. The
pgTAP RLS and RPC suite is `supabase/tests/revenuecat_entitlements.test.sql` and
requires an appropriate local Supabase database via `supabase test db`; it has not
been run as part of this local-only preparation.
